import type {
  InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes,
} from "react";
import { IconoErrorCirculo } from "@/components/Iconos";

// Clases de un control (input, select, textarea). Alto mínimo de 44 px; `compacto` baja a 40 px para tablas.
export function clasesControl({ invalido = false, compacto = false, className = "" } = {}) {
  return [
    "w-full rounded-control border bg-surface px-3 text-body text-text placeholder:text-text-muted",
    "disabled:bg-surface-hover disabled:opacity-70",
    compacto ? "min-h-10" : "min-h-11",
    invalido ? "border-danger" : "border-border-strong",
    className,
  ].join(" ");
}

// Envoltura de un campo: etiqueta arriba, ayuda breve debajo y el error en lenguaje llano.
// Úsala directa cuando el control es especial; para lo común están CampoTexto, CampoSeleccion y CampoArea.
export function Campo({
  id,
  etiqueta,
  ayuda,
  error,
  opcional = false,
  extra,
  className = "",
  children,
}: {
  id: string; // id del control; la ayuda usa `${id}-ayuda` y el error `${id}-error`
  etiqueta: ReactNode;
  ayuda?: ReactNode;
  error?: string;
  opcional?: boolean;
  extra?: ReactNode; // junto a la etiqueta, por ejemplo <AyudaTermino termino="rfc" />
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <div className="flex items-center gap-1.5">
        <label htmlFor={id} className="text-sm font-semibold">
          {etiqueta}
          {opcional && <span className="font-normal text-text-muted"> (opcional)</span>}
        </label>
        {extra}
      </div>
      {children}
      {ayuda && !error && (
        <p id={`${id}-ayuda`} className="m-0 text-small text-text-muted">
          {ayuda}
        </p>
      )}
      {error && <ErrorCampo id={`${id}-error`}>{error}</ErrorCampo>}
    </div>
  );
}

// Mensaje de error junto a un control o a un formulario pequeño.
export function ErrorCampo({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="m-0 flex items-start gap-1.5 text-small font-medium text-danger-text">
      <span className="mt-0.5">
        <IconoErrorCirculo size={14} />
      </span>
      <span>{children}</span>
    </p>
  );
}

type PropsCampo = {
  id: string;
  etiqueta: ReactNode;
  ayuda?: ReactNode;
  error?: string;
  opcional?: boolean;
  extra?: ReactNode;
  claseCampo?: string; // clases de la envoltura (ancho, flex)
};

const describe = (id: string, ayuda: ReactNode, error?: string) =>
  error ? `${id}-error` : ayuda ? `${id}-ayuda` : undefined;

export function CampoTexto({
  id, etiqueta, ayuda, error, opcional, extra, claseCampo, className, ...resto
}: PropsCampo & Omit<InputHTMLAttributes<HTMLInputElement>, "id">) {
  return (
    <Campo id={id} etiqueta={etiqueta} ayuda={ayuda} error={error} opcional={opcional} extra={extra} className={claseCampo}>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describe(id, ayuda, error)}
        className={clasesControl({ invalido: Boolean(error), className })}
        {...resto}
      />
    </Campo>
  );
}

export function CampoSeleccion({
  id, etiqueta, ayuda, error, opcional, extra, claseCampo, className, children, ...resto
}: PropsCampo & Omit<SelectHTMLAttributes<HTMLSelectElement>, "id">) {
  return (
    <Campo id={id} etiqueta={etiqueta} ayuda={ayuda} error={error} opcional={opcional} extra={extra} className={claseCampo}>
      <select
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describe(id, ayuda, error)}
        className={clasesControl({ invalido: Boolean(error), className })}
        {...resto}
      >
        {children}
      </select>
    </Campo>
  );
}

export function CampoArea({
  id, etiqueta, ayuda, error, opcional, extra, claseCampo, className, rows = 3, ...resto
}: PropsCampo & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id">) {
  return (
    <Campo id={id} etiqueta={etiqueta} ayuda={ayuda} error={error} opcional={opcional} extra={extra} className={claseCampo}>
      <textarea
        id={id}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={describe(id, ayuda, error)}
        className={clasesControl({ invalido: Boolean(error), className: `py-2.5 ${className ?? ""}` })}
        {...resto}
      />
    </Campo>
  );
}

// Casilla con su texto. Toda la etiqueta es zona de clic y mide al menos 44 px de alto.
export function Casilla({
  etiqueta,
  ayuda,
  className = "",
  ...resto
}: { etiqueta: ReactNode; ayuda?: ReactNode } & Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return (
    <label className={`flex min-h-11 cursor-pointer items-center gap-2.5 text-sm ${className}`}>
      <input type="checkbox" className="h-[18px] w-[18px] shrink-0" {...resto} />
      <span className="flex flex-col">
        <span>{etiqueta}</span>
        {ayuda && <span className="text-small text-text-muted">{ayuda}</span>}
      </span>
    </label>
  );
}
