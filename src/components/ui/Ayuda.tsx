"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { IconoAyuda } from "@/components/Iconos";
import { MOVIMIENTO_BOTON } from "./Boton";
import { GLOSARIO, type Termino } from "./glosario";

// Ayuda breve «¿Qué es esto?»: un botón redondo con signo de interrogación que abre una explicación corta
// junto al término. Se cierra con Esc, con clic fuera o con el mismo botón. Funciona con teclado y en móvil
// (no depende de pasar el cursor).
export function Ayuda({
  titulo,
  children,
  etiqueta,
  alinear = "izquierda",
}: {
  titulo: string; // el término: «IVA acreditable»
  children: ReactNode; // la explicación, una o dos frases
  etiqueta?: string; // texto visible junto al ícono (por defecto solo el ícono)
  alinear?: "izquierda" | "derecha"; // hacia dónde se abre el panel
}) {
  const [abierta, setAbierta] = useState(false);
  const caja = useRef<HTMLSpanElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!abierta) return;
    const fuera = (e: PointerEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbierta(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAbierta(false);
        boton.current?.focus();
      }
    };
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierta]);

  return (
    <span ref={caja} className="relative inline-flex align-middle">
      <button
        ref={boton}
        type="button"
        aria-expanded={abierta}
        aria-controls={id}
        aria-label={etiqueta ? undefined : `¿Qué es ${titulo}?`}
        onClick={() => setAbierta((a) => !a)}
        // El ícono mide 18 px, pero la zona de clic es de 40 px (márgenes negativos para no mover el texto).
        className={`inline-flex min-h-10 items-center justify-center gap-1 rounded-control text-small font-semibold text-accent-soft-text hover:bg-accent-soft hover:text-accent-hover active:bg-success-border aria-expanded:bg-accent-soft ${MOVIMIENTO_BOTON} ${
          etiqueta ? "px-1.5" : "-my-2.5 min-w-10"
        }`}
      >
        <IconoAyuda size={18} />
        {etiqueta}
      </button>
      <span
        id={id}
        role="note"
        hidden={!abierta}
        className={`absolute top-full z-30 mt-1 w-[min(80vw,320px)] rounded-card border border-border bg-surface p-3.5 text-left text-sm font-normal text-text normal-case shadow-pop ${
          alinear === "derecha" ? "right-0" : "left-0"
        }`}
      >
        <span className="mb-1 block font-semibold">{titulo}</span>
        <span className="block text-text-muted">{children}</span>
      </span>
    </span>
  );
}

// Ayuda de un término del glosario: <AyudaTermino termino="ppd" />.
export function AyudaTermino({
  termino,
  etiqueta,
  alinear,
}: {
  termino: Termino;
  etiqueta?: string;
  alinear?: "izquierda" | "derecha";
}) {
  const t = GLOSARIO[termino];
  return (
    <Ayuda titulo={t.titulo} etiqueta={etiqueta} alinear={alinear}>
      {t.texto}
    </Ayuda>
  );
}
