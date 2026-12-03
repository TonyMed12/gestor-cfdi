// CL-12: sugerencias de reglas por emisor y estado de las aprendidas (supabase/66). Sin ese script no hay nada.
import { sugerirPorHistorial, type Aprobacion, type Sugerencia } from "./clasificacion/historial";
import { supabaseServidor } from "./supabase-servidor";

export type HistorialDeReglas = {
  disponible: boolean;
  sugerencias: (Sugerencia & { categoriaId: string })[];
  aprendidas: { rfc: string; categoria: string; correcciones: number }[]; // sin confirmar
  desactivadas: { rfc: string; categoria: string }[];
};

const nombreDe = (c: unknown) => (c as { nombre: string }).nombre;
const REGISTROS = 1000; // las decisiones más recientes

export async function getHistorialDeReglas(): Promise<HistorialDeReglas> {
  const supabase = await supabaseServidor();
  const [reglas, descartadas, decisiones, categorias, conocidos] = await Promise.all([
    supabase.from("regla_emisor").select("rfc, origen, correcciones, categoria(nombre)").order("rfc"),
    supabase.from("regla_emisor_descartada").select("rfc, motivo, categoria(nombre)").order("fecha", { ascending: false }),
    supabase
      .from("bitacora")
      .select("accion, detalle, factura_id, factura!inner(rfc_emisor, nombre_emisor, relacion, estado_revision, concepto(categoria(nombre)))")
      .in("accion", ["aprobo", "corrigio"])
      .eq("factura.relacion", "recibida")
      .eq("factura.estado_revision", "clasificado")
      .order("ocurrido_en", { ascending: false })
      .limit(REGISTROS),
    supabase.from("categoria").select("id, nombre").is("cliente_id", null),
    supabase.from("emisor_conocido").select("rfc"),
  ]);
  if (reglas.error || descartadas.error || decisiones.error || categorias.error) {
    return { disponible: false, sugerencias: [], aprendidas: [], desactivadas: [] };
  }

  const vistas = new Set<string>();
  const aprobaciones = (decisiones.data as unknown as {
    accion: string; detalle: { conceptos_corregidos?: number } | null; factura_id: string;
    factura: { rfc_emisor: string; nombre_emisor: string; concepto: { categoria: { nombre: string } | null }[] };
  }[]).flatMap((d): Aprobacion[] => {
    const corregidos = d.detalle?.conceptos_corregidos ?? 0;
    // «corrigio» también agrupa rechazos, lecturas y deducibilidad: no son aprobaciones.
    if (d.accion === "corrigio" && corregidos === 0) return [];
    if (vistas.has(d.factura_id)) return [];
    vistas.add(d.factura_id);
    return [{
      rfc: d.factura.rfc_emisor,
      nombre: d.factura.nombre_emisor,
      categorias: d.factura.concepto.flatMap((c) => (c.categoria ? [c.categoria.nombre] : [])),
      corregida: corregidos > 0,
    }];
  });

  const idPorNombre = new Map(categorias.data.map((c) => [c.nombre as string, c.id as string]));
  const sugerencias = sugerirPorHistorial(
    aprobaciones,
    new Set([...reglas.data, ...(conocidos.data ?? [])].map((r) => r.rfc as string)),
    new Set(descartadas.data.map((d) => `${d.rfc}|${nombreDe(d.categoria)}`)),
  ).flatMap((s) => {
    const categoriaId = idPorNombre.get(s.categoria); // una categoría propia de un cliente no sirve para una regla
    return categoriaId ? [{ ...s, categoriaId }] : [];
  });

  return {
    disponible: true,
    sugerencias,
    aprendidas: reglas.data.filter((r) => r.origen === "aprendida").map((r) => ({
      rfc: r.rfc as string, categoria: nombreDe(r.categoria), correcciones: r.correcciones as number,
    })),
    desactivadas: descartadas.data.filter((d) => d.motivo === "desactivada").map((d) => ({
      rfc: d.rfc as string, categoria: nombreDe(d.categoria),
    })),
  };
}
