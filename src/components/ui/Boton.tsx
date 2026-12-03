import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { IconoGirando } from "@/components/Iconos";

// Botón del sistema de diseño. Una sola acción "primario" por pantalla o por tarjeta; lo demás es
// "secundario" (contorno) o "sutil" (solo texto). "peligro" es para borrar o rechazar. "neutro" es para
// los botones que se ven como un renglón: menús y barra lateral.
// Cada variante distingue cinco estados: reposo, cursor encima, pulsado, foco con teclado (anillo del
// acento, en globals.css) y deshabilitado.
export type VarianteBoton = "primario" | "secundario" | "sutil" | "peligro" | "peligro-sutil" | "neutro";
export type TamanoBoton = "sm" | "md" | "lg" | "nav"; // 40, 44, 48 y 44 px de alto: siempre ≥ 40 px

const VARIANTES: Record<VarianteBoton, string> = {
  primario:
    "font-semibold bg-accent text-white shadow-card hover:text-white not-disabled:hover:bg-accent-hover not-disabled:hover:shadow-pop not-disabled:active:brightness-90 not-disabled:active:shadow-card",
  secundario:
    "font-semibold border border-border-strong bg-surface text-text hover:text-text not-disabled:hover:border-accent not-disabled:hover:bg-surface-hover not-disabled:active:bg-neutral-border",
  sutil:
    "font-semibold text-accent-soft-text not-disabled:hover:bg-accent-soft not-disabled:hover:text-accent-hover not-disabled:active:bg-success-border",
  peligro:
    "font-semibold bg-danger text-white shadow-card hover:text-white not-disabled:hover:bg-danger-hover not-disabled:hover:shadow-pop not-disabled:active:brightness-90 not-disabled:active:shadow-card",
  "peligro-sutil":
    "font-semibold text-danger-text not-disabled:hover:bg-danger-soft not-disabled:hover:text-danger-hover not-disabled:active:bg-danger-border",
  neutro:
    "font-medium text-text-soft hover:text-text not-disabled:hover:bg-surface-hover not-disabled:active:bg-neutral-border",
};

const TAMANOS: Record<TamanoBoton, string> = {
  sm: "min-h-10 px-3.5 text-sm",
  md: "min-h-11 px-4 text-sm",
  lg: "min-h-12 px-5 text-body",
  nav: "min-h-11 px-2.5 text-body",
};

// Clases de un botón, para los casos en que el elemento no puede ser <Boton> (por ejemplo, un <label> de archivo
// o un renglón de menú). `inicio` alinea el contenido a la izquierda; `ajustar` deja que el texto use dos líneas.
export function clasesBoton({
  variante = "primario",
  tamano = "md",
  completo = false,
  inicio = false,
  ajustar = false,
  className = "",
}: {
  variante?: VarianteBoton;
  tamano?: TamanoBoton;
  completo?: boolean;
  inicio?: boolean;
  ajustar?: boolean;
  className?: string;
} = {}) {
  return [
    "inline-flex items-center gap-2 rounded-control no-underline",
    inicio ? "justify-start text-left" : "justify-center",
    ajustar ? "whitespace-normal py-1.5" : "whitespace-nowrap",
    "transition-[color,background-color,border-color,box-shadow,scale,translate,filter] duration-150 ease-out",
    "not-disabled:hover:-translate-y-px not-disabled:active:translate-y-0 not-disabled:active:scale-[0.98] disabled:opacity-55 disabled:shadow-none aria-disabled:opacity-55 aria-disabled:pointer-events-none",
    VARIANTES[variante],
    TAMANOS[tamano],
    completo ? "w-full" : "w-fit",
    className,
  ].join(" ");
}

type Comunes = {
  variante?: VarianteBoton;
  tamano?: TamanoBoton;
  completo?: boolean; // ocupa todo el ancho
  ajustar?: boolean; // el texto puede usar dos líneas
  icono?: ReactNode; // ícono antes del texto
  iconoFinal?: ReactNode; // ícono después del texto (flecha de "siguiente")
};

export function Boton({
  variante,
  tamano,
  completo,
  ajustar,
  icono,
  iconoFinal,
  cargando,
  textoCargando,
  className,
  children,
  disabled,
  type = "button",
  ...resto
}: Comunes & {
  cargando?: boolean; // deshabilita y muestra el giro
  textoCargando?: string; // por ejemplo "Guardando…"
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const normal = (
    <>
      {icono}
      {children}
      {iconoFinal}
    </>
  );
  return (
    <button
      type={type}
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      className={clasesBoton({ variante, tamano, completo, ajustar, className })}
      {...resto}
    >
      {cargando === undefined ? (
        normal
      ) : (
        // Las dos versiones ocupan la misma celda: el botón mide lo de la más ancha y no salta al cargar.
        <span className="inline-grid items-center justify-items-center">
          {/* Sin textoCargando, el contenido solo se transparenta: "invisible" dejaría al botón sin nombre accesible. */}
          <span className={`inline-flex items-center gap-2 [grid-area:1/1] ${cargando ? (textoCargando ? "invisible" : "opacity-0") : ""}`}>{normal}</span>
          <span className={`inline-flex items-center gap-2 [grid-area:1/1] ${cargando ? "" : "invisible"}`}>
            {cargando && <IconoGirando size={16} />}
            {textoCargando}
          </span>
        </span>
      )}
    </button>
  );
}
// Enlace con aspecto de botón. Rutas internas con next/link; con `externo` o `download` usa <a>.
export function BotonEnlace({
  href,
  variante,
  tamano,
  completo,
  ajustar,
  icono,
  iconoFinal,
  externo = false,
  className,
  children,
  ...resto
}: Comunes & { href: string; externo?: boolean } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  const clases = clasesBoton({ variante, tamano, completo, ajustar, className });
  const contenido = (
    <>
      {icono}
      {children}
      {iconoFinal}
    </>
  );
  if (externo || resto.download !== undefined) {
    return (
      <a href={href} className={clases} {...(externo ? { target: "_blank", rel: "noopener noreferrer" } : {})} {...resto}>
        {contenido}
      </a>
    );
  }
  return (
    <Link href={href} className={clases} {...resto}>
      {contenido}
    </Link>
  );
}
