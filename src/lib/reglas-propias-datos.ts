// Lectura de las reglas propias del despacho (supabase/65). Sin ese script solo aplican las de fábrica.
import { armarReglas, type ReglaPropia, type ReglasPropias, type TipoDeRegla } from "./clasificacion/propias";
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

export async function getReglasPropias(): Promise<ReglasPropias> {
  const [guardadas, supabase] = await Promise.all([getReglasGuardadas(), supabaseServidor()]);
  // Sin el script 66 la consulta falla y ninguna regla por emisor cuenta como aprendida.
  const { data } = await supabase.from("regla_emisor").select("rfc").eq("origen", "aprendida");
  const fabrica = await getTablasDeFabrica(supabase);
  return { ...armarReglas(guardadas.filter((r) => r.activa)), ...fabrica, aprendidos: new Set(data?.map((r) => r.rfc as string)) };
}
