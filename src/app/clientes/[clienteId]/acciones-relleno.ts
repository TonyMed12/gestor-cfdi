"use server";

import { revalidatePath } from "next/cache";
import { registrarAccion } from "@/lib/bitacora";
import { leerCfdi } from "@/lib/cfdi";
import { guardarDatosDeXml } from "@/lib/datos-pagos";
import { supabaseServidor } from "@/lib/supabase-servidor";

// No se exporta: un archivo "use server" solo puede exportar funciones asíncronas.
const MAXIMO_POR_VEZ = 300;

type Pendiente = {
  id: string;
  tipo_comprobante: string;
  moneda: string;
  tipo_cambio: string | null;
  archivo: { ruta_original: string } | { ruta_original: string }[] | null;
  pago_documento: { id: string }[];
};

// Completa, desde los XML guardados, los datos que antes no se leían (L7 y C9) en las facturas de un cliente:
//   - el tipo de cambio de las facturas en otra moneda que no lo tienen;
//   - los documentos relacionados de los complementos de pago (para saber qué facturas PPD ya tienen complemento).
// Solo administrador y contador. Todo se hace con la sesión de quien lo pide: RLS limita a su despacho y, en un
// periodo cerrado, el tipo de cambio de una factura aprobada no cambia sin motivo (script 29): esas se informan
// para capturarlas en su revisión. No pisa un tipo de cambio ya guardado. Se puede repetir sin problema.
export async function completarDatosDesdeXml(clienteId: string): Promise<{ ok: boolean; texto: string }> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clienteId)) {
    return { ok: false, texto: "Cliente no válido." };
  }
  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, texto: "La sesión venció. Es necesario iniciar sesión de nuevo." };
  const { data: yo } = await supabase.from("usuario").select("rol").eq("id", user.id).maybeSingle();
  if (!yo || !["administrador", "contador"].includes(yo.rol)) {
    return { ok: false, texto: "Solo el administrador o el contador pueden hacer esto." };
  }

  // Facturas leídas de XML que pueden estar incompletas: complementos de pago, o en otra moneda sin tipo de cambio.
  const { data, error } = await supabase
    .from("factura")
    .select("id, tipo_comprobante, moneda, tipo_cambio, archivo(ruta_original), pago_documento(id)")
    .eq("cliente_id", clienteId)
    .eq("fuente", "xml")
    .or("tipo_comprobante.eq.P,and(moneda.neq.MXN,moneda.neq.XXX,tipo_cambio.is.null)")
    .order("emitido_en");
  if (error) return { ok: false, texto: "No se pudieron leer las facturas del cliente." };
  const todas = (data as unknown as Pendiente[]).filter(
    (f) => (f.tipo_comprobante === "P" && f.pago_documento.length === 0) || (f.tipo_comprobante !== "P" && f.tipo_cambio === null),
  );
  if (todas.length === 0) return { ok: true, texto: "No hay nada que completar: las facturas de este cliente ya tienen estos datos." };
  const pendientes = todas.slice(0, MAXIMO_POR_VEZ);

  let tiposDeCambio = 0;
  let complementos = 0;
  let sinArchivo = 0; // el XML ya no está en el almacenamiento o no se pudo leer
  let sinDato = 0; // el XML no trae tipo de cambio (o el complemento no trae documentos)
  let periodoCerrado = 0;
  let conError = 0;
  for (const f of pendientes) {
    const ruta = (Array.isArray(f.archivo) ? f.archivo[0] : f.archivo)?.ruta_original;
    const { data: descarga } = ruta ? await supabase.storage.from("facturas").download(ruta) : { data: null };
    const xml = descarga ? await descarga.text() : null;
    const leido = xml ? leerCfdi(xml) : null;
    if (!xml || !leido || "error" in leido) {
      sinArchivo++;
      continue;
    }
    const r = await guardarDatosDeXml(supabase, f.id, leido.factura, xml);
    if (r.error === "periodo_cerrado") periodoCerrado++;
    else if (r.error) conError++;
    else if (r.tipoCambio) tiposDeCambio++;
    else if (r.documentos > 0) complementos++;
    else sinDato++;
  }

  try {
    await registrarAccion(supabase, "corrigio", {
      completar_desde_xml: true, cliente_id: clienteId, tipos_de_cambio: tiposDeCambio, complementos_de_pago: complementos,
    });
  } catch {
    // los datos ya quedaron completos; no se revierte
  }
  revalidatePath(`/clientes/${clienteId}`);
  revalidatePath("/resumen");
  revalidatePath("/bandeja");

  const n = (cuantas: number, una: string, varias: string) => (cuantas === 1 ? `1 ${una}` : `${cuantas} ${varias}`);
  const partes = [
    `Se revisaron ${n(pendientes.length, "factura", "facturas")}.`,
    `Tipo de cambio completado en ${tiposDeCambio}.`,
    `Complementos de pago completados: ${complementos}.`,
    sinDato > 0 ? `${n(sinDato, "XML no trae", "XML no traen")} el dato: el tipo de cambio se captura en la revisión de la factura.` : "",
    periodoCerrado > 0 ? `${n(periodoCerrado, "factura es", "facturas son")} de un periodo cerrado: el tipo de cambio se captura en su revisión, con el motivo.` : "",
    sinArchivo > 0 ? `No se pudo abrir el XML de ${sinArchivo}.` : "",
    conError > 0 ? `No se pudieron guardar ${conError}.` : "",
    todas.length > pendientes.length ? `Quedan ${todas.length - pendientes.length} por revisar: es necesario repetir la acción.` : "",
  ];
  return { ok: sinArchivo === 0 && conError === 0, texto: partes.filter(Boolean).join(" ") };
}
