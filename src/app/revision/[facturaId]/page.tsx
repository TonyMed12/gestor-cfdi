import { getAprobadaAutomaticamente } from "@/lib/automaticas-datos";
import { AprobadaAutomaticamente } from "./AprobadaAutomaticamente";
import { notFound } from "next/navigation";
import { siguienteEnBandeja } from "@/lib/atajos-revision";
import { NOMBRE_APP } from "@/lib/config";
import { getReglasFiscales } from "@/lib/deducible-datos";
import { getCategorias, getFacturaPorId, getFacturasPorRevisar, getHistorialClasificacion, getPerfil } from "@/lib/datos";
import { getPagosParaRevision } from "@/lib/datos-pagos";
import { supabaseServidor } from "@/lib/supabase-servidor";
import { urlArchivo } from "@/app/clientes/[clienteId]/acciones";
import { TarjetaNomina } from "./TarjetaNomina";
import { RevisionClient } from "./RevisionClient";
import { AvisosFactura } from "./AvisosFactura";

// Un id que no es UUID daría error de Postgres; se trata como factura inexistente.
const esUuid = (id: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ facturaId: string }>;
}) {
  const { facturaId } = await params;
  const factura = esUuid(facturaId) ? await getFacturaPorId(facturaId) : undefined;
  return {
    title: factura
      ? `${factura.emisorNombre} · Revisión · ${NOMBRE_APP}`
      : "Revisión",
  };
}

// Archivo original de la factura, para verlo junto a los datos leídos. Solo lectura, con la sesión de la persona:
// RLS limita la consulta a su despacho y el almacenamiento vuelve a comprobarlo al firmar la URL (urlArchivo).
async function archivoOriginal(facturaId: string): Promise<{ tipo: string; nombre: string; ruta: string } | null> {
  const supabase = await supabaseServidor();
  const { data } = await supabase.from("factura").select("archivo(tipo, ruta_original)").eq("id", facturaId).maybeSingle();
  type FilaArchivo = { tipo: string; ruta_original: string };
  const relacion = data?.archivo as unknown as FilaArchivo | FilaArchivo[] | null | undefined;
  const archivo = Array.isArray(relacion) ? relacion[0] : relacion;
  if (!archivo?.ruta_original) return null;
  return {
    tipo: archivo.tipo,
    nombre: archivo.ruta_original.split("/").pop() ?? archivo.ruta_original,
    ruta: archivo.ruta_original,
  };
}

export default async function RevisionPage({
  params,
}: {
  params: Promise<{ facturaId: string }>;
}) {
  const { facturaId } = await params;
  const factura = esUuid(facturaId) ? await getFacturaPorId(facturaId) : undefined;
  if (!factura) notFound();
  const [categorias, historial, perfil, pagos, original, pendientes] = await Promise.all([
    getCategorias(factura.clienteId),
    getHistorialClasificacion(factura.conceptos.flatMap((c) => (c.id ? [c.id] : []))),
    getPerfil(),
    getPagosParaRevision(factura), // C9: complementos de pago de una factura PPD
    archivoOriginal(factura.id),
    // Cuál es la siguiente factura de la bandeja (misma lista y orden que /bandeja).
    getFacturasPorRevisar(),
  ]);
  factura.pagos = pagos;
  const reglas = await getReglasFiscales(factura);
  const automaticaEn = await getAprobadaAutomaticamente(factura.id); // O-17
  const puedeDevolver = (perfil?.rol === "administrador" || perfil?.rol === "contador") && !factura.periodoCerrado;
  const siguienteId = siguienteEnBandeja(pendientes.ids, factura.id);
  const posicion = pendientes.ids.indexOf(factura.id) + 1 || undefined; // undefined: ya no está en la bandeja

  return (
    <RevisionClient
      factura={factura}
      categorias={categorias.map((c) => ({ id: c.id, nombre: c.nombre, deducible: c.deducibleDefault, porcentaje: c.porcentajeDeducible }))}
      reglas={reglas}
      historial={historial}
      puedeDecidir={perfil?.rol === "administrador" || perfil?.rol === "contador"}
      avisos={
        <>
          {automaticaEn && <AprobadaAutomaticamente facturaId={factura.id} en={automaticaEn} puedeDevolver={puedeDevolver} />}
          <AvisosFactura factura={factura} />
          {factura.tipoComprobante === "N" && <TarjetaNomina facturaId={factura.id} />}
        </>
      }
      original={
        original ? { tipo: original.tipo, nombre: original.nombre, obtenerUrl: urlArchivo.bind(null, original.ruta) } : undefined
      }
      pendientes={{ total: pendientes.pagina.total, posicion, siguienteId }}
    />
  );
}
