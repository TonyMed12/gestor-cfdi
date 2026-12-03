"use client";

import { useEffect } from "react";
import { supabase } from "@/lib/supabase";
import type { DatosMenu } from "./datos-menu";

// Cuándo se abre sola la guía de bienvenida: la primera vez que una persona entra al sistema.
// «Ya la vio» se guarda en dos lugares: en los datos de su cuenta (user_metadata.guia_bienvenida, así no vuelve a salir en
// otro navegador ni en otro equipo) y en este navegador (por si la cuenta no deja guardar). Basta con uno para no abrirla.

// La página de ayuda lanza este evento para volver a abrir la ventana de bienvenida (la escucha el menú).
export const EVENTO_ABRIR_BIENVENIDA = "guia:abrir";
export const abrirBienvenida = () => window.dispatchEvent(new Event(EVENTO_ABRIR_BIENVENIDA));

const CLAVE = (usuarioId: string) => `guia-bienvenida:${usuarioId}`;

// El menú se monta en cada página: este valor evita abrirla dos veces durante la misma visita.
let yaMostrada = false;

const leerLocal = (usuarioId: string) => {
  try {
    return window.localStorage.getItem(CLAVE(usuarioId)) === "1";
  } catch {
    return false;
  }
};

// Al cerrar sesión: la siguiente persona que entre en este navegador vuelve a pasar por la comprobación.
export function reiniciarGuiaPrimeraVez() {
  yaMostrada = false;
}

// Anota que la persona ya vio la guía (al cerrarla, de cualquier forma).
export async function marcarGuiaVista(usuarioId: string) {
  yaMostrada = true;
  if (!usuarioId) return;
  try {
    window.localStorage.setItem(CLAVE(usuarioId), "1");
  } catch {
    // Sin almacenamiento local: queda solo lo de la cuenta.
  }
  try {
    await supabase.auth.updateUser({ data: { guia_bienvenida: true } });
  } catch {
    // Sin red o sin permiso: con lo del navegador basta para no repetirla aquí.
  }
}

// `abrir` se llama una sola vez, medio segundo después de tener los datos del menú, si la persona nunca vio la guía.
export function useGuiaPrimeraVez(datos: DatosMenu | null, abrir: () => void) {
  useEffect(() => {
    if (!datos || yaMostrada || !datos.usuarioId || datos.guiaVista || leerLocal(datos.usuarioId)) return;
    const espera = setTimeout(() => {
      yaMostrada = true;
      abrir();
    }, 500);
    return () => clearTimeout(espera);
  }, [datos, abrir]);
}
