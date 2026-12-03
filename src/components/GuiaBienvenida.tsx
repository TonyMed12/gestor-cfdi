"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Boton } from "@/components/ui/Boton";
import { pasosDeLaGuia, type PasoGuia } from "@/lib/guia";

// Ventana de bienvenida: tres pasos cortos (qué es el sistema, el flujo de cinco pasos y dónde encontrar la ayuda).
// Se abre sola la primera vez que la persona entra y desde la página /ayuda. La explicación de cada pantalla vive en
// la página de ayuda (src/components/ayuda/CentroAyuda.tsx). El texto sale de src/lib/guia.ts; cuándo se abre sola,
// de guia-primera-vez.ts.
export function GuiaBienvenida({
  abierta,
  alCerrar,
  rol,
}: {
  abierta: boolean;
  alCerrar: () => void;
  rol: string;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  const [indice, setIndice] = useState(0);
  const pasos = pasosDeLaGuia(rol || "auxiliar");
  const total = pasos.length;
  const paso = pasos[Math.min(indice, total - 1)];

  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (abierta && !d.open) {
      setIndice(0);
      d.showModal();
    }
    if (!abierta && d.open) d.close();
  }, [abierta]);

  const ultimo = indice >= total - 1;

  return (
    <dialog
      ref={dialogo}
      aria-labelledby={idTitulo}
      // Esc y clic en el fondo cierran la guía.
      onCancel={(e) => {
        e.preventDefault();
        alCerrar();
      }}
      onClick={(e) => {
        if (e.target === dialogo.current) alCerrar();
      }}
      className="m-auto w-[min(94vw,640px)] rounded-card border border-border bg-surface p-0 text-text shadow-modal"
    >
      <div className="flex flex-col gap-1 border-b border-border px-6 pt-5 pb-4">
        <div className="flex items-center justify-between gap-3">
          <span className="text-micro font-semibold tracking-wider text-accent-soft-text uppercase">Guía de uso</span>
          <span className="text-small text-text-muted" aria-live="polite">
            Paso {Math.min(indice + 1, total)} de {total}
          </span>
        </div>
        <div className="flex gap-1.5 pt-1" role="group" aria-label="Pasos de la guía">
          {pasos.map((p, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setIndice(i)}
              aria-label={`Ir al paso ${i + 1}`}
              aria-current={i === indice ? "step" : undefined}
              className={`h-1.5 flex-1 rounded-full transition-colors duration-200 ${
                i === indice ? "bg-accent" : i < indice ? "bg-accent/40" : "bg-border"
              }`}
            />
          ))}
        </div>
      </div>

      <div className="flex min-h-[280px] flex-col gap-4 px-6 py-5">
        {paso && <ContenidoPaso paso={paso} idTitulo={idTitulo} alIr={alCerrar} />}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-surface-muted px-6 py-3.5">
        <Boton variante="sutil" onClick={alCerrar}>
          {ultimo ? "Cerrar" : "Omitir la guía"}
        </Boton>
        <div className="flex gap-2">
          <Boton variante="secundario" onClick={() => setIndice((i) => Math.max(0, i - 1))} disabled={indice === 0}>
            Anterior
          </Boton>
          {ultimo ? (
            <Boton onClick={alCerrar} autoFocus>
              Empezar a usar el sistema
            </Boton>
          ) : (
            <Boton onClick={() => setIndice((i) => Math.min(total - 1, i + 1))} autoFocus>
              Siguiente
            </Boton>
          )}
        </div>
      </div>
    </dialog>
  );
}

function ContenidoPaso({ paso, idTitulo, alIr }: { paso: PasoGuia; idTitulo: string; alIr: () => void }) {
  const titulo = (
    <h2 id={idTitulo} className="m-0 text-title font-bold">
      {paso.titulo}
    </h2>
  );

  if (paso.tipo === "bienvenida") {
    return (
      <>
        {titulo}
        <p className="m-0 text-body text-text-soft">{paso.texto}</p>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {paso.destacados.map((d) => (
            <li key={d} className="flex gap-2.5 rounded-control bg-accent-tint px-3.5 py-2.5 text-body">
              <span aria-hidden="true" className="mt-0.5 text-accent">●</span>
              <span>{d}</span>
            </li>
          ))}
        </ul>
      </>
    );
  }

  if (paso.tipo === "flujo") {
    return (
      <>
        {titulo}
        <p className="m-0 text-body text-text-soft">{paso.texto}</p>
        <ol className="m-0 flex list-none flex-col gap-2.5 p-0">
          {paso.etapas.map((e, i) => (
            <li key={e.titulo} className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-small font-bold text-white"
              >
                {i + 1}
              </span>
              <span className="flex flex-col leading-snug">
                <span className="font-semibold">{e.titulo}</span>
                <span className="text-sm text-text-muted">{e.texto}</span>
              </span>
            </li>
          ))}
        </ol>
      </>
    );
  }

  return (
    <>
      {titulo}
      <p className="m-0 text-body text-text-soft">{paso.texto}</p>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {paso.consejos.map((c) => (
          <li key={c} className="flex gap-2.5 text-body">
            <span aria-hidden="true" className="mt-0.5 text-accent">●</span>
            <span>{c}</span>
          </li>
        ))}
      </ul>
      <div className="mt-auto pt-1">
        <Link href="/ayuda" onClick={alIr} className="inline-flex min-h-10 items-center font-semibold">
          Abrir la ayuda →
        </Link>
      </div>
    </>
  );
}
