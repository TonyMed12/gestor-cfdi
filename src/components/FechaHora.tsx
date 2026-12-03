"use client";

import { useSyncExternalStore } from "react";
import { IconoCalendario } from "@/components/Iconos";

// Fecha y hora de la Ciudad de México, actualizadas en el navegador. En el servidor no se dibuja nada: así la hora
// nunca difiere entre lo que llega y lo que se hidrata.

const ZONA = "America/Mexico_City";
const MINUTO = 60_000;

const fecha = new Intl.DateTimeFormat("es-MX", { weekday: "long", day: "numeric", month: "long", timeZone: ZONA });
const hora = new Intl.DateTimeFormat("es-MX", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: ZONA });

// Avisa al empezar cada minuto, y al volver a la pestaña (en segundo plano el navegador retrasa los temporizadores).
function suscribir(avisar: () => void) {
  let reloj: ReturnType<typeof setTimeout>;
  const programar = () => {
    reloj = setTimeout(() => {
      avisar();
      programar();
    }, MINUTO - (Date.now() % MINUTO));
  };
  programar();
  document.addEventListener("visibilitychange", avisar);
  return () => {
    clearTimeout(reloj);
    document.removeEventListener("visibilitychange", avisar);
  };
}

const minutoActual = () => Math.floor(Date.now() / MINUTO);
const sinHora = () => null;

export function FechaHora() {
  const minuto = useSyncExternalStore(suscribir, minutoActual, sinHora);
  if (minuto === null) return null;

  const ahora = new Date(minuto * MINUTO);
  const partes = Object.fromEntries(fecha.formatToParts(ahora).map((p) => [p.type, p.value]));

  return (
    <p className="m-0 flex items-center gap-2 rounded-card bg-accent-soft px-3.5 py-2.5 text-body font-semibold text-accent-soft-text">
      <IconoCalendario size={18} />
      <time dateTime={ahora.toISOString()}>
        Hoy es {partes.weekday} {partes.day} de {partes.month} · {hora.format(ahora)}
      </time>
    </p>
  );
}
