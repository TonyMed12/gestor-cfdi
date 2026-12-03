import type { SupabaseClient } from "@supabase/supabase-js";
import { registrarAccion } from "@/lib/bitacora";
import { clientesEnDetalles } from "@/lib/bitacora-texto";
import { getCliente, getPerfil, getPeriodosCliente, getResumenPeriodo } from "@/lib/datos";
import { csvBitacora, type RegistroBitacora } from "@/lib/exportar-bitacora";
import {
  anioDeEmision,
  convieneComprimir,
  ENCABEZADO_ARCHIVOS,
  ENCABEZADO_CONCEPTOS,
  ENCABEZADO_FACTURAS,
  filaArchivo,
  filaFactura,
  filasACsv,
  filasConceptos,
  inicioCsv,
  leeme,
  libroFacturas,
  nombreZip,
  rutaEnZip,
  type ArchivoExportado,
  type FacturaExportada,
} from "@/lib/exportar-cliente";
import { aCsv, filasCsv, libroResumen, nombreArchivo, type DatosExportacion } from "@/lib/exportar-resumen";
import { nombreMes } from "@/lib/formato";
import { supabaseServidor } from "@/lib/supabase-servidor";
import { crearZip, type EscritorZip } from "@/lib/zip-flujo";

// Exportación de todos los datos de un cliente (D5, RF-50): GET /clientes/<id>/datos/exportar → un ZIP.
// Lleva las facturas y conceptos (CSV y Excel), el resumen de cada periodo, los archivos originales y, si exporta el
// administrador, la bitácora del cliente. El contenido está descrito en src/lib/exportar-cliente.ts.
// - Quién: administrador o contador. RLS limita todo a su despacho, igual que en pantalla.
// - Memoria: la base se lee por lotes y el ZIP sale por partes (src/lib/zip-flujo.ts); cada archivo original se
//   descarga y se manda uno por uno. El Excel se arma por año de emisión, para que ningún libro crezca sin límite.
// - Bitácora (RF-47): un registro al empezar y otro al terminar ("completa"). La eliminación de los datos exige el de
//   "completa" (supabase/39-eliminar-datos-y-retencion.sql). Si la exportación falla a medias, la descarga se corta
//   y no queda el registro de "completa".
export const dynamic = "force-dynamic";
export const maxDuration = 300; // segundos, donde el alojamiento lo respete

const LOTE_FACTURAS = 200; // con sus conceptos e impuestos anidados
const LOTE_FILAS = 1000; // Supabase entrega como máximo 1000 filas por consulta

const SELECCION =
  "uuid_fiscal, archivo_id, tipo_comprobante, relacion, rfc_emisor, nombre_emisor, rfc_receptor, nombre_receptor, uso_cfdi, forma_pago, metodo_pago, fuente, subtotal, total, moneda, estado_sat, fecha_consulta_sat, estado_revision, motivo_exclusion, deducible, emitido_en, timbrado_en, periodo(mes_anio, estado), concepto(clave_prod_serv, descripcion, cantidad, unidad, importe, objeto_impuesto, categoria(nombre), impuesto(tipo, impuesto, tasa, importe))";

type FilaFactura = {
  uuid_fiscal: string; archivo_id: string; tipo_comprobante: string; relacion: "emitida" | "recibida";
  rfc_emisor: string; nombre_emisor: string | null; rfc_receptor: string; nombre_receptor: string | null;
  uso_cfdi: string; forma_pago: string | null; metodo_pago: string | null; fuente: string | null;
  subtotal: string; total: string; moneda: string; estado_sat: string | null; fecha_consulta_sat: string | null;
  estado_revision: string; motivo_exclusion: string | null; deducible: boolean | null;
  emitido_en: string; timbrado_en: string;
  periodo: { mes_anio: string; estado: string } | null;
  concepto: {
    clave_prod_serv: string; descripcion: string; cantidad: string; unidad: string | null; importe: string;
    objeto_impuesto: string | null; categoria: { nombre: string } | null;
    impuesto: { tipo: string; impuesto: string; tasa: string; importe: string }[];
  }[];
};

const aFactura = (f: FilaFactura, rutas: Map<string, string>): FacturaExportada => ({
  uuid: f.uuid_fiscal,
  emitidoEn: f.emitido_en,
  timbradoEn: f.timbrado_en,
  periodo: f.periodo?.mes_anio ?? null,
  estadoPeriodo: f.periodo?.estado ?? null,
  tipoComprobante: f.tipo_comprobante,
  relacion: f.relacion,
  rfcEmisor: f.rfc_emisor,
  nombreEmisor: f.nombre_emisor,
  rfcReceptor: f.rfc_receptor,
  nombreReceptor: f.nombre_receptor,
  usoCfdi: f.uso_cfdi,
  formaPago: f.forma_pago,
  metodoPago: f.metodo_pago,
  moneda: f.moneda,
  subtotal: Number(f.subtotal),
  total: Number(f.total),
  estadoSat: f.estado_sat,
  fechaConsultaSat: f.fecha_consulta_sat,
  estadoRevision: f.estado_revision,
  motivoExclusion: f.motivo_exclusion,
  deducible: f.deducible,
  fuente: f.fuente,
  archivo: rutas.get(f.archivo_id) ?? "",
  conceptos: f.concepto.map((c) => ({
    claveProdServ: c.clave_prod_serv,
    descripcion: c.descripcion,
    cantidad: Number(c.cantidad),
    unidad: c.unidad,
    importe: Number(c.importe),
    objetoImpuesto: c.objeto_impuesto,
    categoria: c.categoria?.nombre ?? null,
    impuestos: c.impuesto.map((i) => ({ tipo: i.tipo, impuesto: i.impuesto, tasa: Number(i.tasa), importe: Number(i.importe) })),
  })),
});

// Las facturas del cliente por lotes, de la más antigua a la más reciente (así salen agrupadas por año).
async function* facturasPorLotes(supabase: SupabaseClient, clienteId: string, rutas: Map<string, string>) {
  for (let desde = 0; ; desde += LOTE_FACTURAS) {
    const { data, error } = await supabase
      .from("factura").select(SELECCION)
      .eq("cliente_id", clienteId)
      .order("emitido_en").order("id")
      .range(desde, desde + LOTE_FACTURAS - 1);
    if (error) throw new Error(`No se pudieron leer las facturas: ${error.message}`);
    const filas = data as unknown as FilaFactura[];
    if (filas.length > 0) yield filas.map((f) => aFactura(f, rutas));
    if (filas.length < LOTE_FACTURAS) return;
  }
}

async function archivosDelCliente(supabase: SupabaseClient, clienteId: string): Promise<ArchivoExportado[]> {
  const archivos: ArchivoExportado[] = [];
  for (let desde = 0; ; desde += LOTE_FILAS) {
    const { data, error } = await supabase
      .from("archivo").select("id, tipo, estado, origen, ruta_original, recibido_en, huella_sha256, motivo_error")
      .eq("cliente_id", clienteId)
      .order("recibido_en").order("id")
      .range(desde, desde + LOTE_FILAS - 1);
    if (error) throw new Error(`No se pudieron leer los archivos: ${error.message}`);
    for (const a of data) {
      archivos.push({
        id: a.id, tipo: a.tipo, estado: a.estado, origen: a.origen, rutaOriginal: a.ruta_original,
        recibidoEn: a.recibido_en, huella: a.huella_sha256, motivoError: a.motivo_error,
      });
    }
    if (data.length < LOTE_FILAS) return archivos;
  }
}

// Bitácora del cliente: lo registrado sobre sus facturas y lo que lo nombra en el detalle (exportaciones, cierres).
async function bitacoraDelCliente(supabase: SupabaseClient, clienteId: string): Promise<RegistroBitacora[]> {
  const registros = new Map<string, RegistroBitacora>();
  const consultas = [
    () => supabase.from("bitacora")
      .select("id, ocurrido_en, accion, detalle, usuario(nombre), factura!inner(uuid_fiscal, nombre_emisor, cliente_id)")
      .eq("factura.cliente_id", clienteId),
    () => supabase.from("bitacora")
      .select("id, ocurrido_en, accion, detalle, usuario(nombre), factura(uuid_fiscal, nombre_emisor)")
      .eq("detalle->>cliente_id", clienteId),
  ];
  for (const consulta of consultas) {
    for (let desde = 0; ; desde += LOTE_FILAS) {
      const { data, error } = await consulta().order("ocurrido_en").order("id").range(desde, desde + LOTE_FILAS - 1);
      if (error) throw new Error(`No se pudo leer la bitácora: ${error.message}`);
      for (const r of data as unknown as (RegistroBitacora & { id: string })[]) registros.set(r.id, r);
      if (data.length < LOTE_FILAS) break;
    }
  }
  return [...registros.values()].sort((a, b) => a.ocurrido_en.localeCompare(b.ocurrido_en));
}

type Contexto = {
  supabase: SupabaseClient;
  cliente: { id: string; razonSocial: string; rfc: string };
  perfil: { nombre: string; rol: string; despacho: string };
  generado: Date;
  resumenes: ArchivoListo[];
  periodos: string[];
};
type ArchivoListo = { nombre: string; contenido: Uint8Array | string; comprimir: boolean };

// El resumen de cada periodo, con las mismas funciones que la exportación de la pantalla (D1 y D2).
// Se calcula antes de empezar la descarga: getResumenPeriodo usa la sesión de la petición (cookies), que no conviene
// leer cuando la respuesta ya empezó a salir. Son archivos chicos (un Excel y un CSV por periodo).
async function prepararResumenes(cliente: Contexto["cliente"], generado: Date) {
  const resumenes: ArchivoListo[] = [];
  const periodos: string[] = [];
  for (const p of (await getPeriodosCliente(cliente.id)).reverse()) {
    const datos = await getResumenPeriodo(cliente.id, p.mesAnio);
    if (!datos) continue;
    const exportacion: DatosExportacion = {
      cliente: { razonSocial: cliente.razonSocial, rfc: cliente.rfc },
      periodo: { mesAnio: p.mesAnio, nombre: nombreMes(p.mesAnio), estado: datos.periodo.estado },
      resumen: datos.resumen,
      facturas: datos.facturas,
      generado,
    };
    resumenes.push(
      { nombre: `resumenes/${nombreArchivo(cliente.rfc, p.mesAnio, "xlsx")}`, contenido: libroResumen(exportacion), comprimir: false },
      { nombre: `resumenes/${nombreArchivo(cliente.rfc, p.mesAnio, "csv")}`, contenido: aCsv(filasCsv(exportacion)), comprimir: true },
    );
    periodos.push(p.mesAnio);
  }
  return { resumenes, periodos };
}

// Escribe todo el ZIP. Devuelve lo que se registra en la bitácora al terminar.
async function escribirExportacion(zip: EscritorZip, { supabase, cliente, perfil, generado, resumenes, periodos }: Contexto) {
  const archivos = await archivosDelCliente(supabase, cliente.id);
  const rutas = new Map(archivos.map((a) => [a.id, rutaEnZip(a)]));

  // 1) Facturas y conceptos en CSV, y en Excel por año. Tres pasadas por la base para escribir un archivo a la vez
  //    (el ZIP se escribe en orden) sin guardar todas las facturas en memoria.
  let facturas = 0;
  const csvFacturas = zip.abrir("facturas/facturas.csv");
  await csvFacturas.escribir(inicioCsv(ENCABEZADO_FACTURAS));
  for await (const lote of facturasPorLotes(supabase, cliente.id, rutas)) {
    facturas += lote.length;
    await csvFacturas.escribir(filasACsv(lote.map(filaFactura)));
  }
  await csvFacturas.cerrar();

  let conceptos = 0;
  const csvConceptos = zip.abrir("facturas/conceptos.csv");
  await csvConceptos.escribir(inicioCsv(ENCABEZADO_CONCEPTOS));
  for await (const lote of facturasPorLotes(supabase, cliente.id, rutas)) {
    const filas = lote.flatMap(filasConceptos);
    conceptos += filas.length;
    await csvConceptos.escribir(filasACsv(filas));
  }
  await csvConceptos.cerrar();

  let anio = "";
  let delAnio: FacturaExportada[] = [];
  const cerrarAnio = async () => {
    if (delAnio.length > 0) await zip.archivo(`facturas/facturas-${anio}.xlsx`, libroFacturas(delAnio), { comprimir: false });
    delAnio = [];
  };
  for await (const lote of facturasPorLotes(supabase, cliente.id, rutas)) {
    for (const f of lote) {
      const suAnio = anioDeEmision(f.emitidoEn);
      if (suAnio !== anio) {
        await cerrarAnio();
        anio = suAnio;
      }
      delAnio.push(f);
    }
  }
  await cerrarAnio();

  // 2) El resumen de cada periodo (ya calculado).
  for (const r of resumenes) await zip.archivo(r.nombre, r.contenido, { comprimir: r.comprimir });

  // 3) Los archivos originales, uno por uno. El que no se pueda leer se anota y la exportación sigue.
  const faltantes: string[] = [];
  const indice: (string | number | null)[][] = [];
  for (const a of archivos) {
    const { data, error } = await supabase.storage.from("facturas").download(a.rutaOriginal);
    if (error || !data) {
      faltantes.push(rutas.get(a.id)!);
      indice.push(filaArchivo(a, false));
      continue;
    }
    await zip.archivo(rutas.get(a.id)!, new Uint8Array(await data.arrayBuffer()), { comprimir: convieneComprimir(a.tipo) });
    indice.push(filaArchivo(a, true));
  }
  await zip.archivo("archivos/archivos.csv", aCsv([ENCABEZADO_ARCHIVOS, ...indice]));

  // 4) La bitácora del cliente: solo la puede leer el administrador (RLS).
  const conBitacora = perfil.rol === "administrador";
  if (conBitacora) {
    const registros = await bitacoraDelCliente(supabase, cliente.id);
    const ids = clientesEnDetalles(registros.map((r) => r.detalle));
    const nombres = new Map<string, string>(ids.includes(cliente.id) ? [[cliente.id, cliente.razonSocial]] : []);
    await zip.archivo("bitacora.csv", csvBitacora(registros, nombres));
  }

  await zip.archivo("LEEME.txt", leeme({
    cliente, despacho: perfil.despacho, exportadoPor: perfil.nombre, generado,
    facturas, conceptos, periodos, archivos: archivos.length, archivosFaltantes: faltantes, conBitacora,
  }));

  return { facturas, conceptos, periodos: periodos.length, archivos: archivos.length, archivos_faltantes: faltantes.length };
}

export async function GET(_request: Request, { params }: { params: Promise<{ clienteId: string }> }) {
  const { clienteId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(clienteId)) return new Response("Cliente no válido.", { status: 400 });

  const perfil = await getPerfil();
  if (!perfil || !["administrador", "contador"].includes(perfil.rol)) {
    return new Response("Solo el administrador o el contador pueden exportar los datos de un cliente.", { status: 403 });
  }
  const cliente = await getCliente(clienteId); // RLS: solo clientes de tu despacho
  if (!cliente) return new Response("No se encontró ese cliente.", { status: 404 });

  const supabase = await supabaseServidor();
  const datosCliente = { id: cliente.id, razonSocial: cliente.razonSocial, rfc: cliente.rfc };
  const generado = new Date();
  let preparado: Awaited<ReturnType<typeof prepararResumenes>>;
  try {
    preparado = await prepararResumenes(datosCliente, generado);
  } catch (error) {
    console.error(`Exportación de los datos del cliente ${cliente.id}:`, error);
    return new Response("No se pudieron calcular los resúmenes del cliente. Es necesario intentarlo de nuevo.", { status: 500 });
  }
  // Primero la bitácora: si no se puede registrar, no se entrega nada (como las demás exportaciones, D6).
  try {
    await registrarAccion(supabase, "exporto", { tipo: "datos_cliente", cliente_id: cliente.id, completa: false });
  } catch {
    return new Response("No se pudo registrar la exportación en la bitácora. Es necesario intentarlo de nuevo.", { status: 500 });
  }

  const zip = crearZip();
  // Se escribe mientras el navegador descarga. Un error corta la descarga: el ZIP incompleto no abre.
  void (async () => {
    try {
      const totales = await escribirExportacion(zip, { supabase, cliente: datosCliente, perfil, generado, ...preparado });
      // Todo quedó escrito: se registra la exportación completa y se cierra el ZIP.
      await registrarAccion(supabase, "exporto", { tipo: "datos_cliente", cliente_id: cliente.id, completa: true, ...totales });
      await zip.terminar();
    } catch (error) {
      console.error(`Exportación de los datos del cliente ${cliente.id}:`, error);
      zip.fallar(error);
    }
  })();

  return new Response(zip.flujo, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${nombreZip(cliente.rfc, generado)}"`,
      // Son datos fiscales del cliente: que no queden en cachés intermedias.
      "Cache-Control": "private, no-store",
    },
  });
}
