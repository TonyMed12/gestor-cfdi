import Link from "next/link";
import type { ReactNode } from "react";
import { IconoCheck, IconoFlechaDerecha } from "@/components/Iconos";

// Recorrido del proceso de una factura en el despacho. Cada pantalla puede mostrarlo marcando en qué
// etapa está, para que la persona sepa de dónde viene y a dónde sigue.
export const ETAPAS = [
  { id: "recibir", titulo: "Recibir", detalle: "Subir los archivos", href: "/entrada" },
  { id: "leer", titulo: "Leer", detalle: "Lectura y validación", href: "/clientes" },
  { id: "revisar", titulo: "Revisar", detalle: "Aprobar o corregir", href: "/bandeja" },
  { id: "resumir", titulo: "Resumir", detalle: "Totales del periodo", href: "/resumen" },
  { id: "cerrar", titulo: "Cerrar", detalle: "Exportar y cerrar", href: "/resumen" },
] as const;

export type Etapa = (typeof ETAPAS)[number]["id"];

export function RecorridoProceso({
  actual,
  enlaces,
}: {
  actual: Etapa;
  enlaces?: Partial<Record<Etapa, string>>; // destino de cada etapa si no es el general (por ejemplo, con el cliente ya filtrado)
}) {
  return (
    <nav aria-label="Etapas del proceso" className="overflow-x-auto rounded-card border border-border bg-surface shadow-card">
      <ol className="m-0 flex min-w-max list-none items-stretch p-0">
        {ETAPAS.map((e, i) => {
          const esActual = e.id === actual;
          return (
            <li key={e.id} className="flex flex-1 items-center">
              <Link
                href={enlaces?.[e.id] ?? e.href}
                aria-current={esActual ? "step" : undefined}
                className={`flex min-h-14 flex-1 items-center gap-2.5 px-4 py-2 no-underline ${
                  esActual ? "bg-accent-soft text-accent-soft-text" : "text-text-soft hover:bg-surface-hover hover:text-text"
                } ${i === 0 ? "rounded-l-card" : ""} ${i === ETAPAS.length - 1 ? "rounded-r-card" : ""}`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-small font-semibold ${
                    esActual ? "bg-accent text-white" : "border border-border-strong bg-surface text-text-muted"
                  }`}
                >
                  {i + 1}
                </span>
                <span className="flex flex-col leading-tight">
                  <span className="text-sm font-semibold">
                    {e.titulo}
                    {esActual && <span className="sr-only"> (paso actual)</span>}
                  </span>
                  <span className={`text-micro ${esActual ? "" : "text-text-muted"}`}>{e.detalle}</span>
                </span>
              </Link>
              {i < ETAPAS.length - 1 && <span aria-hidden="true" className="h-6 w-px shrink-0 bg-border" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// Aviso "Siguiente paso": qué sigue después de esta pantalla, con el enlace para ir.
// Con `listo` cambia a "Todo al día" (sin enlace obligatorio).
export function SiguientePaso({
  texto,
  detalle,
  href,
  etiqueta = "Continuar",
  listo = false,
}: {
  texto: ReactNode; // por ejemplo "Revisa las 12 facturas pendientes"
  detalle?: ReactNode;
  href?: string;
  etiqueta?: string; // texto del enlace
  listo?: boolean;
}) {
  return (
    <aside
      aria-label="Siguiente paso"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-card border border-success-border bg-accent-tint px-4 py-3.5"
    >
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-white">
          {listo ? <IconoCheck size={16} /> : <IconoFlechaDerecha size={16} />}
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="text-micro font-semibold tracking-wide text-accent-soft-text uppercase">
            {listo ? "Todo al día" : "Siguiente paso"}
          </span>
          <span className="text-body font-semibold">{texto}</span>
          {detalle && <span className="text-sm text-text-muted">{detalle}</span>}
        </div>
      </div>
      {href && (
        <Link
          href={href}
          className="inline-flex min-h-11 items-center gap-2 rounded-control bg-accent px-4 text-sm font-semibold text-white no-underline hover:bg-accent-hover hover:text-white"
        >
          {etiqueta}
          <IconoFlechaDerecha size={16} />
        </Link>
      )}
    </aside>
  );
}
