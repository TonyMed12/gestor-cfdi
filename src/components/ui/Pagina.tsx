import Link from "next/link";
import type { ReactNode } from "react";
import { IconoChevronDerecha } from "@/components/Iconos";
import { IconoDePantalla } from "@/components/ui/IconoDePantalla";

export type Miga = { etiqueta: string; href?: string };

// Migas de pan: dónde estás dentro de la aplicación. La última no lleva enlace (es la página actual).
export function Migas({ migas }: { migas: Miga[] }) {
  return (
    <nav aria-label="Ruta de navegación">
      <ol className="m-0 flex list-none flex-wrap items-center gap-1 p-0 text-sm text-text-muted">
        {migas.map((m, i) => {
          const ultima = i === migas.length - 1;
          return (
            <li key={`${m.etiqueta}-${i}`} className="flex min-w-0 items-center gap-1">
              {m.href && !ultima ? (
                <Link href={m.href} className="inline-flex min-h-8 items-center font-medium">
                  {m.etiqueta}
                </Link>
              ) : (
                <span aria-current={ultima ? "page" : undefined} className="truncate">
                  {m.etiqueta}
                </span>
              )}
              {!ultima && <IconoChevronDerecha size={14} />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// Encabezado uniforme de página: dónde estás (migas o contexto), qué es (título), qué haces aquí
// (una frase) y la acción principal, una sola, a la derecha.
export function EncabezadoPagina({
  titulo,
  descripcion,
  contexto,
  migas,
  acciones,
  icono,
  children,
}: {
  titulo: ReactNode;
  descripcion?: ReactNode; // una frase: qué haces aquí
  contexto?: ReactNode; // texto pequeño sobre el título (despacho, cliente); se omite si hay migas
  migas?: Miga[];
  acciones?: ReactNode; // acción principal (y como mucho una secundaria)
  icono?: ReactNode; // ícono de la pantalla, en un recuadro de acento junto al título
  children?: ReactNode; // datos del encabezado: insignias, conteos
}) {
  return (
    <header className="flex flex-col gap-2">
      {migas && migas.length > 0 ? (
        <Migas migas={migas} />
      ) : (
        contexto && <span className="text-sm text-text-muted">{contexto}</span>
      )}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex max-w-[72ch] min-w-0 flex-col gap-1.5">
          <div className="flex items-center gap-3">
            {icono ? (
              <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-card bg-accent-soft text-accent-soft-text">
                {icono}
              </span>
            ) : (
              <IconoDePantalla />
            )}
            <h1 className="m-0 text-display font-bold break-words">{titulo}</h1>
          </div>
          {descripcion && <p className="m-0 text-body text-text-muted">{descripcion}</p>}
        </div>
        {acciones && <div className="flex flex-wrap items-center gap-2">{acciones}</div>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2 text-sm text-text-muted">{children}</div>}
    </header>
  );
}

// Estado vacío: dice qué pasa, qué hacer y trae el botón para hacerlo.
export function EstadoVacio({
  icono,
  titulo,
  descripcion,
  accion,
  compacto = false,
  tono = "neutro",
}: {
  tono?: "neutro" | "exito"; // "exito" para el "todo al día": el ícono va en verde
  icono?: ReactNode;
  titulo: string;
  descripcion?: ReactNode;
  accion?: ReactNode; // <BotonEnlace> o <Boton>
  compacto?: boolean;
}) {
  return (
    <div className={`flex flex-col items-center gap-2 px-5 text-center ${compacto ? "py-7" : "py-12"}`}>
      {icono && (
        <span
          className={`mb-1 flex h-12 w-12 items-center justify-center rounded-full ${
            tono === "exito" ? "bg-success-soft text-success-text" : "bg-neutral-soft text-text-muted"
          }`}
        >
          {icono}
        </span>
      )}
      <p className="m-0 text-body font-semibold">{titulo}</p>
      {descripcion && <p className="m-0 max-w-[52ch] text-sm text-text-muted">{descripcion}</p>}
      {accion && <div className="mt-2 flex flex-wrap justify-center gap-2">{accion}</div>}
    </div>
  );
}

// --- Esqueletos de carga ---

export function Esqueleto({ className = "h-4 w-full" }: { className?: string }) {
  return <span aria-hidden="true" className={`block animate-pulse rounded bg-neutral-soft ${className}`} />;
}

// Esqueleto de una página completa: encabezado, cifras y una tarjeta. Para los archivos loading.tsx.
export function EsqueletoPagina({ cifras = 0, filas = 5 }: { cifras?: number; filas?: number }) {
  return (
    <div role="status" className="flex flex-col gap-6">
      <span className="sr-only">Cargando…</span>
      <div className="flex flex-col gap-2">
        <Esqueleto className="h-4 w-32" />
        <Esqueleto className="h-8 w-64 max-w-full" />
        <Esqueleto className="h-4 w-96 max-w-full" />
      </div>
      {cifras > 0 && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-4">
          {Array.from({ length: cifras }, (_, i) => (
            <div key={i} className="flex flex-col gap-2 rounded-card border border-border bg-surface p-5">
              <Esqueleto className="h-4 w-24" />
              <Esqueleto className="h-9 w-16" />
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5">
        {Array.from({ length: filas }, (_, i) => (
          <Esqueleto key={i} className={`h-4 ${i % 3 === 0 ? "w-full" : i % 3 === 1 ? "w-4/5" : "w-3/5"}`} />
        ))}
      </div>
    </div>
  );
}
