// Lectura de las reglas propias del despacho (supabase/65). Sin ese script solo aplican las de fábrica.
import { armarReglas, type ReglaPropia, type ReglasPropias, type TipoDeRegla } from "./clasificacion/propias";
import type { CondicionDeMonto, ReglaDeMonto } from "./clasificacion/montos";
import { getTablasDeFabrica } from "./reglas-de-fabrica-datos";
import { supabaseServidor } from "./supabase-servidor";

export type ReglaGuardada = ReglaPropia & { id: string; activa: boolean };

export async function getReglasGuardadas(): Promise<ReglaGuardada[]> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("regla_clasificacion")
    .select("id, tipo, patron, palabras, excluye, activa, categoria(nombre)")
    .order("creada_en", { ascending: false });
  if (error?.code === "42P01" || error?.code === "PGRST205") return [];
  if (error) throw new Error(`No se pudieron leer las reglas propias: ${error.message}`);
  return data.map((r) => ({
    id: r.id as string,
    tipo: r.tipo as TipoDeRegla,
    prefijo: (r.patron as string | null) ?? "",
    palabras: r.palabras as string[],
    excluye: r.excluye as string[],
    activa: r.activa as boolean,
    categoria: (r.categoria as unknown as { nombre: string }).nombre,
  }));
}

export type MontoGuardado = ReglaDeMonto & { id: string; activa: boolean };
export type UsoGuardado = { uso: string; categoriaId: string | null; categoria: string | null };

const faltaLaTabla = (codigo?: string) => codigo === "42P01" || codigo === "PGRST205";

export async function getReglasDeMonto(): Promise<MontoGuardado[]> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("regla_monto")
    .select("id, condicion, monto, activa, origen:categoria!regla_monto_categoria_origen_id_fkey(nombre), destino:categoria!regla_monto_categoria_id_fkey(nombre)")
    .order("creada_en", { ascending: false });
  if (faltaLaTabla(error?.code)) return []; // sin el script 70
  if (error) throw new Error(`No se pudieron leer las reglas por monto: ${error.message}`);
  return data.map((r) => ({
    id: r.id as string,
    condicion: r.condicion as CondicionDeMonto,
    monto: Number(r.monto),
    activa: r.activa as boolean,
    categoria: (r.origen as unknown as { nombre: string }).nombre,
    destino: (r.destino as unknown as { nombre: string }).nombre,
  }));
}

export async function getReglasDeUso(): Promise<UsoGuardado[]> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("regla_uso").select("uso, categoria_id, categoria(nombre)").order("uso");
  if (faltaLaTabla(error?.code)) return [];
  if (error) throw new Error(`No se pudieron leer las reglas por uso del CFDI: ${error.message}`);
  return data.map((r) => ({
    uso: r.uso as string,
    categoriaId: r.categoria_id as string | null,
    categoria: (r.categoria as unknown as { nombre: string } | null)?.nombre ?? null,
  }));
}

export async function getReglasPropias(): Promise<ReglasPropias> {
  const [guardadas, montos, usos, supabase] = await Promise.all([
    getReglasGuardadas(), getReglasDeMonto(), getReglasDeUso(), supabaseServidor(),
  ]);
  // Sin el script 66 la consulta falla y ninguna regla por emisor cuenta como aprendida.
  const { data } = await supabase.from("regla_emisor").select("rfc").eq("origen", "aprendida");
  const fabrica = await getTablasDeFabrica(supabase);
  return {
    ...armarReglas(guardadas.filter((r) => r.activa)),
    ...fabrica,
    aprendidos: new Set(data?.map((r) => r.rfc as string)),
    usos: Object.fromEntries(usos.map((u) => [u.uso, u.categoria])),
    montos: montos.filter((r) => r.activa),
  };
}
