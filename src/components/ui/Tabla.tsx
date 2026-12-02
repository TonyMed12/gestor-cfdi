import type { ReactNode, TdHTMLAttributes, ThHTMLAttributes, HTMLAttributes } from "react";

// Tabla del sistema de diseño. Son piezas finas sobre <table> real, para no perder semántica:
//
//   <Tabla etiqueta="Categorías" minAncho={640}>
//     <thead><tr><Th>Categoría</Th><Th alinear="derecha">Total</Th></tr></thead>
//     <tbody>{filas.map((f) => <Fila key={f.id}><Td>…</Td><Td alinear="derecha" numero>…</Td></Fila>)}</tbody>
//   </Tabla>
//
// La tabla se desplaza de lado dentro de su contenedor (en móvil no rompe la página). Con `maxAlto`
// la cabecera queda fija mientras las filas se desplazan.
export function Tabla({
  etiqueta,
  minAncho = 640,
  maxAlto,
  children,
}: {
  etiqueta: string; // nombre de la tabla para lectores de pantalla
  minAncho?: number; // px; por debajo de ese ancho aparece el desplazamiento lateral
  maxAlto?: number; // px; activa el desplazamiento vertical con cabecera fija
  children: ReactNode;
}) {
  return (
    <div
      className="overflow-x-auto"
      style={maxAlto ? { maxHeight: maxAlto, overflowY: "auto" } : undefined}
      // Una zona con desplazamiento debe poder recibir el foco para moverla con el teclado.
      tabIndex={0}
      role="region"
      aria-label={etiqueta}
    >
      <table className="w-full border-collapse text-body" style={{ minWidth: minAncho }}>
        <caption className="sr-only">{etiqueta}</caption>
        {children}
      </table>
    </div>
  );
}

type Alinear = "izquierda" | "derecha" | "centro";
const ALINEAR: Record<Alinear, string> = { izquierda: "text-left", derecha: "text-right", centro: "text-center" };

// Celda de cabecera. Fija arriba (sticky) cuando la tabla tiene `maxAlto`.
export function Th({
  alinear = "izquierda",
  className = "",
  children,
  ...resto
}: { alinear?: Alinear } & ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      scope="col"
      className={`sticky top-0 z-[1] border-b border-border bg-surface-muted px-4 py-2.5 text-small font-semibold text-text-muted first:pl-5 last:pr-5 ${ALINEAR[alinear]} ${className}`}
      {...resto}
    >
      {children}
    </th>
  );
}

// Fila del cuerpo. `seleccionada` la tiñe; `interactiva` la resalta al pasar el cursor.
export function Fila({
  seleccionada = false,
  interactiva = true,
  className = "",
  children,
  ...resto
}: { seleccionada?: boolean; interactiva?: boolean } & HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={`border-t border-border-row first:border-t-0 ${seleccionada ? "bg-accent-tint" : interactiva ? "hover:bg-surface-muted" : ""} ${className}`}
      {...resto}
    >
      {children}
    </tr>
  );
}

// Celda. `numero` usa cifras tabulares en monoespaciado (importes, conteos); `mono` para RFC, UUID y claves.
export function Td({
  alinear = "izquierda",
  numero = false,
  mono = false,
  atenuada = false,
  className = "",
  children,
  ...resto
}: { alinear?: Alinear; numero?: boolean; mono?: boolean; atenuada?: boolean } & TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={`px-4 py-3 align-middle first:pl-5 last:pr-5 ${ALINEAR[alinear]} ${numero ? "font-mono text-sm tabular-nums" : ""} ${mono ? "font-mono text-sm" : ""} ${atenuada ? "text-text-muted" : ""} ${className}`}
      {...resto}
    >
      {children}
    </td>
  );
}

// Cabecera de una columna de acciones: sin texto visible.
export function ThAcciones({ texto = "Acciones" }: { texto?: string }) {
  return (
    <Th>
      <span className="sr-only">{texto}</span>
    </Th>
  );
}

// Filas de relleno mientras llegan los datos (úsala en loading.tsx o con Suspense).
export function TablaCargando({ columnas, filas = 5 }: { columnas: number; filas?: number }) {
  return (
    <tbody aria-busy="true">
      {Array.from({ length: filas }, (_, i) => (
        <tr key={i} className="border-t border-border-row first:border-t-0">
          {Array.from({ length: columnas }, (_, j) => (
            <td key={j} className="px-4 py-3.5 first:pl-5 last:pr-5">
              <span className="block h-4 animate-pulse rounded bg-neutral-soft" style={{ width: `${60 + ((i + j) % 3) * 15}%` }} />
            </td>
          ))}
        </tr>
      ))}
      <tr className="sr-only">
        <td colSpan={columnas}>Cargando…</td>
      </tr>
    </tbody>
  );
}
