"use server";

import { revalidatePath } from "next/cache";
import { leerAltaArco, leerCambioArco } from "@/lib/arco";
import { hoyEnMexico } from "@/lib/dias-habiles";
import { supabaseServidor } from "@/lib/supabase-servidor";

// Solo el administrador lleva el registro de solicitudes ARCO (L4). La base también lo exige (RLS, script 40).
async function administradorActual() {
  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Tu sesión venció. Inicia sesión de nuevo." } as const;
  const { data: yo } = await supabase.from("usuario").select("rol, activo").eq("id", user.id).maybeSingle();
  if (!yo?.activo || yo.rol !== "administrador") {
    return { error: "Solo el administrador puede llevar el registro de solicitudes ARCO." } as const;
  }
  return { supabase };
}

const mensajeBase = (codigo: string | undefined, porOmision: string) =>
  codigo === "AR001"
    ? "La solicitud ya está resuelta: no se puede cambiar."
    : codigo === "42P01" || codigo === "PGRST205"
      ? "Falta instalar el registro ARCO en la base (supabase/40-privacidad-y-arco.sql)."
      : porOmision;

// Alta de una solicitud. La fecha límite (20 días hábiles) se calcula aquí, no en el navegador.
export async function registrarSolicitudArco(datos: FormData): Promise<{ error?: string }> {
  const r = await administradorActual();
  if ("error" in r) return { error: r.error };
  const leida = leerAltaArco(Object.fromEntries(datos), hoyEnMexico());
  if (!leida.ok) return { error: leida.error };
  // RLS: el despacho y quién la registra los pone la base; el cliente, si se eligió, debe ser del despacho.
  const { error } = await r.supabase.from("solicitud_arco").insert(leida.alta);
  if (error) return { error: mensajeBase(error.code, "No se pudo registrar la solicitud.") };
  revalidatePath("/arco");
  return {};
}

// Cambia el estado de una solicitud. Resolverla exige la resolución y la fecha en que se respondió al titular.
export async function actualizarSolicitudArco(id: string, datos: FormData): Promise<{ error?: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Solicitud no válida." };
  const r = await administradorActual();
  if ("error" in r) return { error: r.error };
  const leido = leerCambioArco(Object.fromEntries(datos), hoyEnMexico());
  if (!leido.ok) return { error: leido.error };
  const { data, error } = await r.supabase.from("solicitud_arco").update(leido.cambio).eq("id", id).select("id");
  if (error) return { error: mensajeBase(error.code, "No se pudo guardar el cambio.") };
  if (!data?.length) return { error: "No se encontró esa solicitud." };
  revalidatePath("/arco");
  return {};
}
