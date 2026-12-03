"use client";

import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase";
import { reiniciarGuiaPrimeraVez } from "./guia-primera-vez";

// Datos que muestra el menú: quién está en sesión y cuántas facturas esperan revisión.
// Se leen en el navegador con la sesión de la persona (RLS decide qué cuenta), porque <AppShell> también se usa
// dentro de componentes del navegador (pantalla de revisión) y ahí no se puede consultar desde el servidor.
// Se guardan en memoria: al cambiar de página el menú aparece al instante y se actualiza por detrás.

export type DatosMenu = {
  usuarioId: string; // "" sin sesión
  guiaVista: boolean; // la persona ya vio la guía de bienvenida (guia-primera-vez.ts)
  nombre: string;
  rol: string; // "" si la persona no tiene fila en la tabla usuario
  despacho: string;
  pendientes: number | null; // facturas por revisar; null si no se pudo contar
};

const SIN_DATOS: DatosMenu = { usuarioId: "", guiaVista: false, nombre: "", rol: "", despacho: "", pendientes: null };

let datos: DatosMenu | null = null;
let enCurso = false;
const oyentes = new Set<() => void>();

function publicar(nuevos: DatosMenu | null) {
  datos = nuevos;
  oyentes.forEach((o) => o());
}

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

async function actualizar() {
  if (enCurso) return;
  enCurso = true;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return publicar(SIN_DATOS);
    const [perfil, conteo] = await Promise.all([
      supabase.from("usuario").select("nombre, rol, despacho(nombre)").eq("id", session.user.id).maybeSingle(),
      // El mismo criterio que la bandeja de revisión sin filtros: facturas en estado "por revisar".
      supabase.from("factura").select("id", { count: "exact", head: true }).eq("estado_revision", "por_revisar"),
    ]);
    const despacho = perfil.data?.despacho as unknown as { nombre: string } | null;
    publicar({
      usuarioId: session.user.id,
      guiaVista: session.user.user_metadata?.guia_bienvenida === true,
      nombre: perfil.data?.nombre ?? session.user.email ?? "",
      rol: perfil.data?.rol ?? "",
      despacho: despacho?.nombre ?? "",
      pendientes: conteo.error ? null : (conteo.count ?? 0),
    });
  } catch {
    // Sin red: el menú conserva lo último que supo; si aún no sabía nada, muestra el menú básico.
    if (!datos) publicar(SIN_DATOS);
  } finally {
    enCurso = false;
  }
}

// Al cerrar sesión: que la siguiente persona en este navegador no vea el menú de la anterior.
export function olvidarDatosMenu() {
  reiniciarGuiaPrimeraVez();
  publicar(null);
}

// `null` mientras llega la primera respuesta. Vuelve a consultar cada vez que se monta el menú (cada página).
export function useDatosMenu(): DatosMenu | null {
  const valor = useSyncExternalStore(suscribir, () => datos, () => null);
  useEffect(() => {
    actualizar();
  }, []);
  return valor;
}
