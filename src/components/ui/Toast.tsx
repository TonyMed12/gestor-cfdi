"use client";

import { useSyncExternalStore } from "react";
import { IconoCerrar } from "@/components/Iconos";
import { CLASES_TONO, IconoTono, type Tono } from "./Insignia";

// Avisos breves que aparecen abajo a la derecha y se quitan solos (toast). Para confirmar algo que ya pasó
// («Regla guardada») cuando el resultado no tiene un lugar propio en la página. Los errores no se quitan solos.
//
//   import { avisar } from "@/components/ui/Toast";
//   avisar("Regla guardada");                 // éxito
//   avisar("No se pudo guardar.", "error");   // se queda hasta que la persona lo cierra
//
// <RegionAvisos /> ya está montada en src/app/layout.tsx: no hay que agregarla en cada página.

type AvisoBreve = { id: number; texto: string; tono: Tono };

let avisos: AvisoBreve[] = [];
let siguiente = 1;
const oyentes = new Set<() => void>();
const VACIO: AvisoBreve[] = [];

function publicar(nuevos: AvisoBreve[]) {
  avisos = nuevos;
  oyentes.forEach((o) => o());
}

export function quitarAviso(id: number) {
  publicar(avisos.filter((a) => a.id !== id));
}

export function avisar(texto: string, tono: Tono = "exito") {
  const id = siguiente++;
  // Como mucho tres a la vez: los más viejos salen.
  publicar([...avisos, { id, texto, tono }].slice(-3));
  if (tono !== "error") setTimeout(() => quitarAviso(id), 6000);
}

function suscribir(oyente: () => void) {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

export function RegionAvisos() {
  const lista = useSyncExternalStore(suscribir, () => avisos, () => VACIO);
  return (
    <div
      aria-live="polite"
      aria-label="Avisos"
      role="region"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[min(92vw,380px)] flex-col gap-2"
    >
      {lista.map((a) => {
        const c = CLASES_TONO[a.tono];
        return (
          <div
            key={a.id}
            role={a.tono === "error" ? "alert" : "status"}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-card border bg-surface py-2.5 pr-1.5 pl-3.5 shadow-pop ${c.borde}`}
          >
            <span className={`mt-1 ${c.texto}`}>
              <IconoTono tono={a.tono} size={18} />
            </span>
            <p className="m-0 flex-1 py-1 text-sm">{a.texto}</p>
            <button
              type="button"
              onClick={() => quitarAviso(a.id)}
              aria-label="Cerrar aviso"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control text-text-muted hover:bg-surface-hover"
            >
              <IconoCerrar size={16} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
