import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CamposLectura } from "@/lib/confianza";
import type { Calidad } from "@/lib/imagen";
import type { DocumentoLeido } from "@/lib/leer-documento";
import { supabaseServidor } from "@/lib/supabase-servidor";

// Lectura de un PDF o imagen guardada con su confianza por campo (E6; supabase/31-lectura-de-documentos.sql).

export type LecturaGuardada = {
  origen: "texto" | "ocr";
  campos: CamposLectura;
  calidad: (Calidad & { inclinacion: number }) | null;
  aviso: string | null;
  porConfirmar: string | null;
  confirmadaPor: string | null;
  confirmadaEn: string | null;
  leidoEn: string;
};

// Guarda (o reemplaza) la lectura de un archivo. La escribe el servidor con la clave de servicio.
// Si la tabla todavía no existe (falta el script 31), la carga del archivo no se detiene.
export async function guardarLectura(admin: SupabaseClient, archivoId: string, doc: DocumentoLeido): Promise<void> {
  const { error } = await admin.from("lectura_documento").upsert({
    archivo_id: archivoId,
    origen: doc.origen,
    campos: doc.campos,
    calidad: doc.calidad,
    aviso: doc.cfdi ? null : doc.motivo,
    por_confirmar: doc.cfdi ? doc.porConfirmar : null,
    confirmada_por: null,
    confirmada_en: null,
    leido_en: new Date().toISOString(),
  });
  if (error) console.error(`No se pudo guardar la lectura del archivo ${archivoId}: ${error.message}`);
}

// La lectura guardada de un archivo, con los permisos de la persona en sesión. null si no hay (o falta el script 31).
export async function getLecturaArchivo(archivoId: string): Promise<LecturaGuardada | null> {
  const supabase = await supabaseServidor();
  const { data } = await supabase
    .from("lectura_documento")
    .select("origen, campos, calidad, aviso, por_confirmar, confirmada_en, leido_en, usuario:confirmada_por(nombre)")
    .eq("archivo_id", archivoId)
    .maybeSingle();
  if (!data) return null;
  const usuario = data.usuario as unknown as { nombre: string } | null;
  return {
    origen: data.origen,
    campos: (data.campos ?? {}) as CamposLectura,
    calidad: data.calidad,
    aviso: data.aviso,
    porConfirmar: data.por_confirmar,
    confirmadaPor: usuario?.nombre ?? null,
    confirmadaEn: data.confirmada_en,
    leidoEn: data.leido_en,
  };
}

export type CorreccionGuardada = { campo: string; anterior: string | null; nuevo: string | null; por: string; en: string };

// Historial de correcciones de un archivo, de la más reciente a la más antigua.
export async function getCorreccionesArchivo(archivoId: string): Promise<CorreccionGuardada[]> {
  const supabase = await supabaseServidor();
  const { data } = await supabase
    .from("correccion_lectura")
    .select("campo, valor_anterior, valor_nuevo, corregido_en, usuario:corregido_por(nombre)")
    .eq("archivo_id", archivoId)
    .order("corregido_en", { ascending: false });
  return (data ?? []).map((c) => ({
    campo: c.campo,
    anterior: c.valor_anterior,
    nuevo: c.valor_nuevo,
    por: (c.usuario as unknown as { nombre: string } | null)?.nombre ?? "—",
    en: c.corregido_en,
  }));
}

export type FacturaParaCorregir = {
  id: string;
  fuente: string;
  estadoRevision: string;
  periodoCerrado: boolean;
  valores: Record<string, string | null>;
};

// Los datos de la factura de un archivo tal como están guardados, para mostrarlos junto al documento y corregirlos.
export async function getFacturaParaCorregir(archivoId: string): Promise<FacturaParaCorregir | null> {
  const supabase = await supabaseServidor();
  const { data } = await supabase
    .from("factura")
    .select("id, fuente, estado_revision, uuid_fiscal, rfc_emisor, nombre_emisor, rfc_receptor, nombre_receptor, subtotal, total, emitido_en, timbrado_en, tipo_comprobante, uso_cfdi, forma_pago, metodo_pago, moneda, periodo(estado)")
    .eq("archivo_id", archivoId)
    .maybeSingle();
  if (!data) return null;
  const { id, fuente, estado_revision, periodo, ...valores } = data;
  const p = (Array.isArray(periodo) ? periodo[0] : periodo) as { estado: string } | null | undefined;
  return {
    id, fuente, estadoRevision: estado_revision, periodoCerrado: p?.estado === "cerrado",
    valores: Object.fromEntries(Object.entries(valores).map(([k, v]) => [k, v === null ? null : String(v)])),
  };
}
