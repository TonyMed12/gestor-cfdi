import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { IconoGirando } from "@/components/Iconos";

// Botón del sistema de diseño. Una sola acción «primario» por pantalla o por tarjeta; lo demás es
// «secundario» (contorno) o «sutil» (solo texto). «peligro» es para borrar o rechazar.
export type VarianteBoton = "primario" | "secundario" | "sutil" | "peligro" | "peligro-sutil";
export type TamanoBoton = "sm" | "md" | "lg"; // 40, 44 y 48 px de alto: siempre ≥ 40 px

const VARIANTES: Record<VarianteBoton, string> = {
  primario: "bg-accent text-white hover:bg-accent-hover hover:text-white",
  secundario: "border border-border-strong bg-surface text-text hover:bg-surface-hover hover:text-text",
  sutil: "text-accent-soft-text hover:bg-accent-soft hover:text-accent-hover",
  peligro: "bg-danger text-white hover:bg-danger-hover hover:text-white",
  "peligro-sutil": "text-danger-text hover:bg-danger-soft hover:text-danger-hover",
};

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
    "inline-flex items-center justify-center gap-2 rounded-control font-semibold no-underline whitespace-nowrap",
    "transition-colors disabled:opacity-55 aria-disabled:opacity-55 aria-disabled:pointer-events-none",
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
      {cargando ? <IconoGirando size={16} /> : icono}
      {cargando && textoCargando ? textoCargando : children}
      {!cargando && iconoFinal}
    </button>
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
