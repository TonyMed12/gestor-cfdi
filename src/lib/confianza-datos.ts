// T5: confianza de las lecturas de varios archivos, para las listas. Con la sesión de la persona (RLS).
import { confianzaMinima, type CamposLectura } from "./confianza";
import { supabaseServidor } from "./supabase-servidor";

export type ConfianzaArchivo = { minima: number | null; automatica: boolean };

export async function getConfianzaDeArchivos(ids: string[]): Promise<Map<string, ConfianzaArchivo>> {
  const mapa = new Map<string, ConfianzaArchivo>();
  if (ids.length === 0) return mapa;
  const supabase = await supabaseServidor();
  type Fila = { archivo_id: string; campos: CamposLectura | null; confirmada_automaticamente?: boolean };
  const completa = await supabase
    .from("lectura_documento").select("archivo_id, campos, confirmada_automaticamente").in("archivo_id", ids);
  let filas = completa.data as Fila[] | null;
  if (completa.error) {
    filas = (await supabase.from("lectura_documento").select("archivo_id, campos").in("archivo_id", ids)).data as Fila[] | null;
  }
  for (const f of filas ?? []) {
    mapa.set(f.archivo_id, { minima: confianzaMinima(f.campos ?? {}), automatica: f.confirmada_automaticamente === true });
  }
  return mapa;
}
