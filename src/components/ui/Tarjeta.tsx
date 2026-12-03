import Link from "next/link";
import type { ReactNode } from "react";
import { IconoChevronDerecha } from "@/components/Iconos";
import type { Tono } from "./Insignia";

// Tarjeta: la superficie blanca que agrupa una sección de la página.
// Con `titulo` dibuja una cabecera (título, descripción y acciones a la derecha).
export function Tarjeta({
  titulo,
  descripcion,
  acciones,
  relleno = true,
  nivelTitulo = 2,
  id,
  etiqueta,
  className = "",
  children,
}: {
  titulo?: ReactNode;
  descripcion?: ReactNode;
  acciones?: ReactNode;
  relleno?: boolean; // false para tablas y listas que llegan hasta el borde
  nivelTitulo?: 2 | 3;
  id?: string;
  etiqueta?: string; // aria-label cuando no hay título visible
  className?: string;
  children?: ReactNode;
}) {
  const Titulo = nivelTitulo === 2 ? "h2" : "h3";
  return (
    <section
      id={id}
      aria-label={etiqueta}
      className={`flex flex-col rounded-card border border-border bg-surface shadow-card ${className}`}
    >
      {(titulo || acciones) && (
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 border-b border-border px-5 py-4">
          <div className="flex min-w-0 flex-col gap-0.5">
            {titulo && <Titulo className="m-0 text-subtitle font-semibold">{titulo}</Titulo>}
            {descripcion && <p className="m-0 text-sm text-text-muted">{descripcion}</p>}
          </div>
          {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
        </div>
      )}
      {relleno ? <div className="flex flex-col gap-4 p-5">{children}</div> : children}
    </section>
  );
}

const COLOR_CIFRA: Record<Tono, string> = {
  exito: "text-success-text",
  aviso: "text-warn-text",
  error: "text-danger-text",
  info: "text-info-text",
  neutro: "text-text",
};

// Fondo y borde de la tarjeta según el tono: solo los que piden atención o están al día se tiñen.
const FONDO_CIFRA: Record<Tono, string> = {
  exito: "border-success-border bg-success-soft/40",
  aviso: "border-warn-border bg-warn-tint",
  error: "border-danger-border bg-danger-soft",
  info: "border-info-border bg-info-soft/40",
  neutro: "border-border bg-surface",
};

// Tarjeta de cifra: un número grande con su etiqueta y una nota que dice qué significa o qué hacer.
// Con `href` toda la tarjeta es un enlace y muestra una flecha.
export function TarjetaCifra({
  etiqueta,
  valor,
  nota,
  tono = "neutro",
  href,
  icono,
}: {
  etiqueta: string;
  valor: ReactNode;
  nota?: ReactNode;
  tono?: Tono; // color de la cifra: "aviso" si pide atención, "exito" si está al día
  href?: string;
  icono?: ReactNode;
}) {
  const cuerpo = (
    <>
      <span className="flex items-center justify-between gap-2 text-sm text-text-muted">
        <span className="flex items-center gap-1.5">
          {icono}
          {etiqueta}
        </span>
        {href && <IconoChevronDerecha size={16} />}
      </span>
      <span className={`font-mono text-[2rem] leading-10 font-medium tabular-nums ${COLOR_CIFRA[tono]}`}>{valor}</span>
      {nota && <span className="text-small text-text-muted">{nota}</span>}
    </>
  );
  const clases = `flex h-full flex-col gap-1 rounded-card border p-5 shadow-card transition-[border-color,box-shadow] ${FONDO_CIFRA[tono]}`;
  return href ? (
    <Link href={href} className={`${clases} text-text no-underline hover:border-accent hover:text-text hover:shadow-pop`}>
      {cuerpo}
    </Link>
  ) : (
    <div className={clases}>{cuerpo}</div>
  );
}

// Rejilla para varias tarjetas de cifra.
export function RejillaCifras({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <section aria-label={etiqueta} className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-4">
      {children}
    </section>
  );
}
