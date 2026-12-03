// Configuración del despacho (I3) y lista 69-B (F3): lectura desde la base, con la sesión de la persona (RLS).
// Si falta ejecutar los scripts 36 o 37, se usan los valores por defecto en lugar de romper la bandeja.
import { CRITERIO_ANOMALIAS } from "./anomalias";
import { POLITICA_POR_OMISION, type PoliticaConfirmacion } from "./confianza";
import type { Coincidencia69b } from "./lista-69b";
import { supabaseServidor } from "./supabase-servidor";

// Límite de efectivo del despacho de quien está en sesión (por defecto, $2,000.00).
export async function getLimiteEfectivo(): Promise<number> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("configuracion_despacho").select("limite_efectivo").maybeSingle();
  const limite = Number(data?.limite_efectivo);
  return error || !data || !Number.isFinite(limite) || limite <= 0 ? CRITERIO_ANOMALIAS.limiteEfectivoPorDefecto : limite;
}

// T5: política de confirmación del despacho de quien está en sesión (apagada por omisión).
export async function getPoliticaConfirmacion(): Promise<PoliticaConfirmacion> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("configuracion_despacho").select("confirmar_auto, umbral_confianza").maybeSingle();
  return error || !data ? POLITICA_POR_OMISION : { auto: data.confirmar_auto === true, umbral: data.umbral_confianza };
}

export type ResumenLista69b = { contribuyentes: number; fechaLista: string; importadaEn: string };

// Qué lista 69-B tiene cargada el despacho, o null si aún no importa ninguna.
export async function getResumenLista69b(): Promise<ResumenLista69b | null> {
  const supabase = await supabaseServidor();
  const { data, error, count } = await supabase
    .from("lista_69b").select("fecha_lista, importada_en", { count: "exact" })
    .order("importada_en", { ascending: false }).limit(1);
  if (error || !data?.length) return null;
  return { contribuyentes: count ?? 0, fechaLista: data[0].fecha_lista, importadaEn: data[0].importada_en };
}

// ¿El RFC está en la lista 69-B del despacho? Devuelve su situación y la fecha de la lista consultada.
export async function buscarEn69b(rfc: string): Promise<Coincidencia69b | null> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("lista_69b").select("rfc, nombre, situacion, fecha_lista").eq("rfc", rfc.trim().toUpperCase()).maybeSingle();
  if (error || !data) return null;
  return { rfc: data.rfc, nombre: data.nombre, situacion: data.situacion, fechaLista: data.fecha_lista };
}
