// Vínculos de un archivo para su página de detalle (E2 y E8). Lee con la sesión de la persona: RLS limita a su despacho.
// - E8: el PDF cuya lectura reemplazó un XML queda como documento vinculado (archivo.reemplazado_por, script 28).
// - E2: otras facturas del repositorio que relacionan a esta (por ejemplo, sus notas de crédito), y en qué archivo
//   está cada factura relacionada, para poder abrirla.
import { supabaseServidor } from "./supabase-servidor";

export type ArchivoVinculado = { id: string; nombre: string; tipo: string };
export type RelacionEntrante = { tipo_relacion: string; uuid: string; archivoId: string };
export type VinculosArchivo = {
  reemplazadoPor: ArchivoVinculado | null; // este PDF fue reemplazado por la lectura de ese archivo
  documentos: ArchivoVinculado[]; // PDF de la misma factura, leídos antes de que llegara este archivo
  relacionadaPor: RelacionEntrante[]; // facturas que relacionan a esta
  archivoDeFactura: Record<string, string>; // factura relacionada → su archivo
};

const nombreDe = (ruta: string) => ruta.split("/").pop() ?? ruta;

export async function getVinculosArchivo(archivoId: string): Promise<VinculosArchivo> {
  const vinculos: VinculosArchivo = { reemplazadoPor: null, documentos: [], relacionadaPor: [], archivoDeFactura: {} };
  const supabase = await supabaseServidor();

  // Si falta el script 28 la columna no existe: la consulta falla y la página se muestra sin esta sección.
  const [{ data: propio }, { data: documentos }] = await Promise.all([
    supabase.from("archivo").select("reemplazado_por").eq("id", archivoId).maybeSingle(),
    supabase.from("archivo").select("id, ruta_original, tipo").eq("reemplazado_por", archivoId).order("recibido_en"),
  ]);
  vinculos.documentos = (documentos ?? []).map((d) => ({ id: d.id, nombre: nombreDe(d.ruta_original), tipo: d.tipo }));
  const reemplazo = (propio as { reemplazado_por: string | null } | null)?.reemplazado_por;
  if (reemplazo) {
    const { data: nuevo } = await supabase.from("archivo").select("id, ruta_original, tipo").eq("id", reemplazo).maybeSingle();
    if (nuevo) vinculos.reemplazadoPor = { id: nuevo.id, nombre: nombreDe(nuevo.ruta_original), tipo: nuevo.tipo };
  }

  const { data: factura } = await supabase.from("factura").select("id").eq("archivo_id", archivoId).maybeSingle();
  if (!factura) return vinculos;
  const [{ data: entrantes }, { data: salientes }] = await Promise.all([
    supabase.from("factura_relacion").select("tipo_relacion, factura_id").eq("factura_relacionada_id", factura.id).limit(100),
    supabase.from("factura_relacion").select("factura_relacionada_id").eq("factura_id", factura.id).not("factura_relacionada_id", "is", null),
  ]);
  const ids = [...new Set([
    ...(entrantes ?? []).map((e) => e.factura_id as string),
    ...(salientes ?? []).map((s) => s.factura_relacionada_id as string),
  ])];
  if (ids.length === 0) return vinculos;
  const { data: facturas } = await supabase.from("factura").select("id, uuid_fiscal, archivo_id").in("id", ids);
  const porId = new Map((facturas ?? []).map((f) => [f.id as string, f]));
  for (const f of facturas ?? []) vinculos.archivoDeFactura[f.id] = f.archivo_id;
  vinculos.relacionadaPor = (entrantes ?? []).flatMap((e) => {
    const origen = porId.get(e.factura_id);
    return origen ? [{ tipo_relacion: e.tipo_relacion, uuid: origen.uuid_fiscal, archivoId: origen.archivo_id }] : [];
  });
  return vinculos;
}
