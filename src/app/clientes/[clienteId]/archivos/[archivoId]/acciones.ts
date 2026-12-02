"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { leerMotivoCierre } from "@/lib/cierre";
import { mensajeErrorCorreccion, normalizarCorreccion } from "@/lib/correccion-lectura";
import { supabaseServidor } from "@/lib/supabase-servidor";

type Resultado = { error?: string; requiereMotivo?: boolean };

const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SIN_PERMISO = "Solo el administrador o el contador pueden corregir una lectura.";

// E6 (RF-15, RF-18): corrige un campo leído de un PDF o un escaneo. Va con la sesión de la persona (sin clave de
// servicio): la base (corregir_lectura, script 32) vuelve a revisar el rol y el despacho, deja la corrección con
// autor y fecha, la escribe en la bitácora y respeta el cierre de periodo. Solo administrador y contador.
export async function corregirCampoLectura(
  archivoId: string,
  campo: string,
  texto: string,
  motivoCierre?: string,
): Promise<Resultado> {
  const supabase = await rolEnSesion();
  if (!supabase) return { error: SIN_PERMISO };
  if (!ES_UUID.test(archivoId)) return { error: "El archivo no es válido." };
  const leido = normalizarCorreccion(campo, String(texto ?? ""));
  if ("error" in leido) return { error: leido.error };
  let motivo: string | null = null;
  if (motivoCierre !== undefined && motivoCierre.trim() !== "") {
    const m = leerMotivoCierre(motivoCierre);
    if ("error" in m) return { error: m.error, requiereMotivo: true };
    motivo = m.motivo;
  }
  const { error } = await supabase.rpc("corregir_lectura", {
    p_archivo: archivoId, p_campo: campo, p_valor: leido.valor, p_motivo: motivo,
  });
  if (error) return { error: mensajeErrorCorreccion(error), requiereMotivo: error.code === "PC001" };
  await refrescar(supabase, archivoId);
  return {};
}

// M3: la persona revisó los datos contra el documento; la factura pasa de "por confirmar" a "por revisar".
// Solo administrador y contador (confirmar_lectura, script 32, lo vuelve a revisar).
export async function confirmarLecturaArchivo(archivoId: string): Promise<Resultado> {
  const supabase = await rolEnSesion();
  if (!supabase) return { error: SIN_PERMISO };
  if (!ES_UUID.test(archivoId)) return { error: "El archivo no es válido." };
  const { error } = await supabase.rpc("confirmar_lectura", { p_archivo: archivoId });
  if (error) return { error: mensajeErrorCorreccion(error) };
  await refrescar(supabase, archivoId);
  return {};
}

// La sesión, si es de administrador o contador; null si no (el auxiliar consulta, no corrige: G7).
async function rolEnSesion(): Promise<SupabaseClient | null> {
  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: yo } = await supabase.from("usuario").select("rol").eq("id", user.id).maybeSingle();
  return yo && ["administrador", "contador"].includes(yo.rol) ? supabase : null;
}

async function refrescar(supabase: SupabaseClient, archivoId: string) {
  const { data } = await supabase.from("archivo").select("cliente_id").eq("id", archivoId).maybeSingle();
  if (data?.cliente_id) {
    revalidatePath(`/clientes/${data.cliente_id}/archivos/${archivoId}`);
    revalidatePath(`/clientes/${data.cliente_id}`);
  }
  revalidatePath("/bandeja");
  revalidatePath("/resumen");
}
