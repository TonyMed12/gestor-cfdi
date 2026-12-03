// T5: la política de confirmación del despacho. La lee el servidor con el cliente de Supabase que corresponda
// (en el envío por enlace o por correo no hay sesión). Sin el script 46, queda apagada.
import type { SupabaseClient } from "@supabase/supabase-js";
import { POLITICA_POR_OMISION, type PoliticaConfirmacion } from "./confianza";

export async function politicaDelDespacho(db: SupabaseClient, despachoId: string): Promise<PoliticaConfirmacion> {
  const { data, error } = await db
    .from("configuracion_despacho").select("confirmar_auto, umbral_confianza").eq("despacho_id", despachoId).maybeSingle();
  return error || !data ? POLITICA_POR_OMISION : { auto: data.confirmar_auto === true, umbral: data.umbral_confianza };
}

export async function politicaDelCliente(db: SupabaseClient, clienteId: string): Promise<PoliticaConfirmacion> {
  const { data } = await db.from("clientes").select("despacho_id").eq("id", clienteId).maybeSingle();
  return data ? politicaDelDespacho(db, data.despacho_id) : POLITICA_POR_OMISION;
}
