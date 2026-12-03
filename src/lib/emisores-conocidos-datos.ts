// CL-13: catálogo de emisores conocidos (supabase/67). Sin ese script, vacío.
import { supabaseServidor } from "./supabase-servidor";

export type EmisorConocido = { rfc: string; nombre: string; categoria: string; verificadoEn: string };

export async function getEmisoresConocidos(): Promise<EmisorConocido[]> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("emisor_conocido").select("rfc, nombre, verificado_en, categoria(nombre)").order("nombre");
  if (error) return [];
  return data.map((e) => ({
    rfc: e.rfc as string, nombre: e.nombre as string, verificadoEn: e.verificado_en as string,
    categoria: (e.categoria as unknown as { nombre: string }).nombre,
  }));
}
