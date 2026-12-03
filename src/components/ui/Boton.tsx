import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { IconoGirando } from "@/components/Iconos";

// Botón del sistema de diseño. Una sola acción «primario» por pantalla o por tarjeta; lo demás es
// «secundario» (contorno) o «sutil» (solo texto). «peligro» es para borrar o rechazar.
export type VarianteBoton = "primario" | "secundario" | "sutil" | "peligro" | "peligro-sutil";
export type TamanoBoton = "sm" | "md" | "lg"; // 40, 44 y 48 px de alto: siempre ≥ 40 px

// Cada variante distingue cinco estados: reposo, cursor encima, pulsado, foco con teclado (anillo del acento, en
// globals.css) y deshabilitado. Los cambios de cursor encima y pulsado no aplican a un botón deshabilitado.
const VARIANTES: Record<VarianteBoton, string> = {
  primario:
    "bg-accent text-white hover:text-white not-disabled:hover:bg-accent-hover not-disabled:hover:shadow-pop not-disabled:active:brightness-85 not-disabled:active:shadow-none",
  secundario:
    "border border-border-strong bg-surface text-text hover:text-text not-disabled:hover:border-text-muted not-disabled:hover:bg-surface-hover not-disabled:active:bg-neutral-border",
  sutil:
    "text-accent-soft-text not-disabled:hover:bg-accent-soft not-disabled:hover:text-accent-hover not-disabled:active:bg-success-border",
  peligro:
    "bg-danger text-white hover:text-white not-disabled:hover:bg-danger-hover not-disabled:hover:shadow-pop not-disabled:active:brightness-85 not-disabled:active:shadow-none",
  "peligro-sutil":
    "text-danger-text not-disabled:hover:bg-danger-soft not-disabled:hover:text-danger-hover not-disabled:active:bg-danger-border",
};

// Transición y respuesta al pulsar, comunes a todos los botones del sistema (también los que no usan <Boton>).
export const MOVIMIENTO_BOTON =
  "transition-[color,background-color,border-color,box-shadow,scale,filter,opacity] duration-150 ease-out not-disabled:active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100";

// En un botón que abre algo (aria-expanded), el ícono final gira al abrir.
const GIRO_AL_ABRIR =
  "[&>[aria-hidden=true]]:transition-transform [&>[aria-hidden=true]]:duration-200 aria-expanded:[&>[aria-hidden=true]:last-child]:rotate-180";

const TAMANOS: Record<TamanoBoton, string> = {
  sm: "min-h-10 px-3.5 text-sm",
  md: "min-h-11 px-4 text-sm",
  lg: "min-h-12 px-5 text-body",
};

// Clases de un botón, para los casos en que el elemento no puede ser <Boton> (por ejemplo, un <label> de archivo).
export function clasesBoton({
  variante = "primario",
  tamano = "md",
  completo = false,
  className = "",
}: { variante?: VarianteBoton; tamano?: TamanoBoton; completo?: boolean; className?: string } = {}) {
  return [
    "relative inline-flex items-center justify-center gap-2 rounded-control font-semibold no-underline whitespace-nowrap",
    MOVIMIENTO_BOTON,
    GIRO_AL_ABRIR,
    "disabled:opacity-55 aria-disabled:opacity-55 aria-disabled:pointer-events-none",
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
  icono?: ReactNode; // ícono antes del texto
  iconoFinal?: ReactNode; // ícono después del texto (flecha de «siguiente»)
};

export function Boton({
  variante,
  tamano,
  completo,
  icono,
  iconoFinal,
  cargando = false,
  textoCargando,
  className,
  children,
  disabled,
  type = "button",
  ...resto
}: Comunes & {
  cargando?: boolean; // deshabilita y muestra el giro
  textoCargando?: string; // por ejemplo «Guardando…»
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      className={clasesBoton({ variante, tamano, completo, className })}
      {...resto}
    >
      <Contenido icono={icono} iconoFinal={iconoFinal} cargando={cargando} textoCargando={textoCargando}>
        {children}
      </Contenido>
    </button>
  );
}

// El botón no cambia de ancho al cargar. Con `textoCargando`, los dos textos ocupan la misma celda (el más largo
// fija el ancho); sin él, el giro se dibuja encima del contenido, que sigue dando nombre al botón.
function Contenido({
  icono,
  iconoFinal,
  cargando,
  textoCargando,
  children,
}: Pick<Comunes, "icono" | "iconoFinal"> & { cargando: boolean; textoCargando?: string; children: ReactNode }) {
  const reposo = (
    <>
      {icono}
      {children}
      {iconoFinal}
    </>
  );
  if (textoCargando) {
    return (
      <span className="grid">
        <span className={`col-start-1 row-start-1 flex items-center justify-center gap-2 ${cargando ? "invisible" : ""}`}>{reposo}</span>
        <span className={`col-start-1 row-start-1 flex items-center justify-center gap-2 ${cargando ? "" : "invisible"}`}>
          <IconoGirando size={16} />
          {textoCargando}
        </span>
      </span>
    );
  }
  if (!cargando) return reposo;
  return (
    <>
      <span className="inline-flex items-center gap-2 opacity-0">{reposo}</span>
      <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
        <IconoGirando size={16} />
      </span>
    </>
  );
}

// Enlace con aspecto de botón. Rutas internas con next/link; con `externo` o `download` usa <a>.
export function BotonEnlace({
  href,
  variante,
  tamano,
  completo,
  icono,
  iconoFinal,
  externo = false,
  className,
  children,
  ...resto
}: Comunes & { href: string; externo?: boolean } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  const clases = clasesBoton({ variante, tamano, completo, className });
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
