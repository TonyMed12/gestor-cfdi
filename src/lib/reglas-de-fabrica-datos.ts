// CL-11: reglas de fábrica leídas de la base (supabase/69), sin las que el despacho apagó. Sin ese script, o si la
// tabla está vacía, se usan las del código (las mismas con las que se genera el script).
import { PREFIJOS } from "./clasificacion/prefijos";
import { REGLAS_BASE } from "./reglas-base-claves";
import type { supabaseServidor } from "./supabase-servidor";

type Cliente = Awaited<ReturnType<typeof supabaseServidor>>;
export type ReglaDeFabrica = { id: number; tipo: "clave" | "prefijo"; patron: string; categoria: string | null; apagada: boolean };

const PAGINA = 1000;

export async function leerReglasDeFabrica(supabase: Cliente): Promise<ReglaDeFabrica[] | null> {
  const filas: Omit<ReglaDeFabrica, "apagada">[] = [];
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await supabase.from("regla_base").select("id, tipo, patron, categoria").order("id").range(desde, desde + PAGINA - 1);
    if (error) return null;
    filas.push(...(data as Omit<ReglaDeFabrica, "apagada">[]));
    if (data.length < PAGINA) break;
  }
  if (filas.length === 0) return null;
  const { data: apagadas, error } = await supabase.from("regla_base_apagada").select("regla_id");
  if (error) throw new Error(`No se pudieron leer las reglas apagadas: ${error.message}`);
  const fuera = new Set(apagadas.map((a) => a.regla_id as number));
  return filas.map((f) => ({ ...f, apagada: fuera.has(f.id) }));
}

export async function getTablasDeFabrica(supabase: Cliente) {
  const reglas = await leerReglasDeFabrica(supabase);
  if (!reglas) return { base: REGLAS_BASE, tabla: PREFIJOS };
  const activas = reglas.filter((r) => !r.apagada);
  return {
    base: Object.fromEntries(activas.filter((r) => r.tipo === "clave").map((r) => [r.patron, r.categoria as string])),
    tabla: Object.fromEntries(activas.filter((r) => r.tipo === "prefijo").map((r) => [r.patron, r.categoria])),
  };
}
