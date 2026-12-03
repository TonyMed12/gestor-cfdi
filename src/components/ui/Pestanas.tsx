"use client";

import Link from "next/link";
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

const clasePestana = (activa: boolean) =>
  `inline-flex min-h-11 items-center gap-2 border-b-2 px-3.5 text-sm font-semibold whitespace-nowrap no-underline transition-[color,background-color,border-color] duration-150 ease-out ${
    activa
      ? "border-accent text-accent-soft-text hover:bg-accent-tint active:bg-accent-soft"
      : "border-transparent text-text-muted hover:border-border-strong hover:bg-surface-hover hover:text-text active:bg-neutral-border"
  }`;

function Cuenta({ n }: { n: number }) {
  return (
    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-neutral-soft px-1.5 text-micro font-semibold text-neutral-text">
      {n}
    </span>
  );
}

// Pestañas que son enlaces: cada una es una URL (por ejemplo ?vista=archivos). Úsalas cuando el contenido
// lo arma el servidor; la pestaña activa se decide con `activa`.
export function PestanasEnlace({
  etiqueta,
  pestanas,
}: {
  etiqueta: string; // qué separan las pestañas: "Secciones del cliente"
  pestanas: { href: string; etiqueta: string; activa: boolean; cuenta?: number }[];
}) {
  return (
    <nav aria-label={etiqueta} className="overflow-x-auto border-b border-border">
      <ul className="m-0 -mb-px flex list-none gap-1 p-0">
        {pestanas.map((p) => (
          <li key={p.href}>
            <Link href={p.href} aria-current={p.activa ? "page" : undefined} className={clasePestana(p.activa)}>
              {p.etiqueta}
              {p.cuenta !== undefined && <Cuenta n={p.cuenta} />}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// Pestañas en el navegador: cambian de panel sin recargar. Flechas izquierda/derecha, Inicio y Fin mueven el foco.
export function Pestanas({
  etiqueta,
  pestanas,
  inicial,
}: {
  etiqueta: string;
  pestanas: { id: string; etiqueta: string; cuenta?: number; contenido: ReactNode }[];
  inicial?: string; // id de la pestaña abierta al entrar (por defecto, la primera)
}) {
  const base = useId();
  const [activa, setActiva] = useState(inicial ?? pestanas[0]?.id);
  const botones = useRef<Record<string, HTMLButtonElement | null>>({});

  function tecla(e: KeyboardEvent, i: number) {
    const destino =
      e.key === "ArrowRight" ? (i + 1) % pestanas.length
      : e.key === "ArrowLeft" ? (i - 1 + pestanas.length) % pestanas.length
      : e.key === "Home" ? 0
      : e.key === "End" ? pestanas.length - 1
      : -1;
    if (destino < 0) return;
    e.preventDefault();
    const id = pestanas[destino].id;
    setActiva(id);
    botones.current[id]?.focus();
  }

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label={etiqueta} className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border">
        {pestanas.map((p, i) => (
          <button
            key={p.id}
            ref={(el) => {
              botones.current[p.id] = el;
            }}
            type="button"
            role="tab"
            id={`${base}-pestana-${p.id}`}
            aria-selected={p.id === activa}
            aria-controls={`${base}-panel-${p.id}`}
            tabIndex={p.id === activa ? 0 : -1}
            onClick={() => setActiva(p.id)}
            onKeyDown={(e) => tecla(e, i)}
            className={`-mb-px ${clasePestana(p.id === activa)}`}
          >
            {p.etiqueta}
            {p.cuenta !== undefined && <Cuenta n={p.cuenta} />}
          </button>
        ))}
      </div>
      {pestanas.map((p) => (
        <div
          key={p.id}
          role="tabpanel"
          id={`${base}-panel-${p.id}`}
          aria-labelledby={`${base}-pestana-${p.id}`}
          hidden={p.id !== activa}
          tabIndex={0}
        >
          {p.id === activa && p.contenido}
        </div>
      ))}
    </div>
  );
}
