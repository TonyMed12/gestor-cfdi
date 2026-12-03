import type { ComponentType, ReactNode } from "react";
import {
  IconoBuscar, IconoCarpeta, IconoCheckCirculo, IconoClave, IconoCodigo, IconoDocumento, IconoEtiqueta, IconoLapiz, IconoRegla,
  IconoUsuarios, type PropsIcono,
} from "@/components/Iconos";

// Diagrama de cómo clasifica el sistema cada concepto de una factura (respuesta de la ayuda «¿Con qué criterios
// clasifica el sistema?»). Refleja el motor de src/lib/clasificacion/: primero la naturaleza del comprobante y luego los
// criterios en orden. Es HTML real (lista ordenada), así que un lector de pantalla lo recorre de arriba abajo.
type Icono = ComponentType<PropsIcono>;

const Flecha = () => (
  <span aria-hidden="true" className="mx-auto my-1 flex h-5 items-center text-accent">
    ↓
  </span>
);

function Caja({ icono: Icono, titulo, children, tono = "normal" }: { icono: Icono; titulo: string; children?: ReactNode; tono?: "normal" | "acento" }) {
  return (
    <div className={`flex flex-col gap-2 rounded-card border p-3.5 ${tono === "acento" ? "border-accent bg-accent-tint" : "border-border bg-surface"}`}>
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-accent-soft text-accent-soft-text">
          <Icono size={20} />
        </span>
        <span className="text-body font-semibold">{titulo}</span>
      </div>
      {children}
    </div>
  );
}

const CASOS = [
  { quien: "Pago o traslado", que: "No se clasifica", tono: "bg-neutral-soft text-neutral-text" },
  { quien: "Nómina emitida por el cliente", que: "Sueldos y salarios (es un gasto)", tono: "bg-info-soft text-info-text" },
  { quien: "Nota de crédito", que: "Hereda la categoría de la factura que corrige", tono: "bg-info-soft text-info-text" },
  { quien: "Ingreso o factura recibida", que: "Sigue con los criterios de abajo", tono: "bg-accent-soft text-accent-soft-text" },
];

const CRITERIOS: { icono: Icono; titulo: string; texto: string; confianza: string }[] = [
  { icono: IconoClave, titulo: "Clave asignada a mano", texto: "El contador eligió la categoría de esa clave del SAT. Siempre gana.", confianza: "100 %" },
  { icono: IconoUsuarios, titulo: "Regla por emisor", texto: "El RFC del proveedor o cliente siempre va a una misma categoría.", confianza: "95 %" },
  { icono: IconoCodigo, titulo: "Clave y palabra de la descripción", texto: "Una clave general, aclarada por una palabra del concepto.", confianza: "90 %" },
  { icono: IconoEtiqueta, titulo: "Regla base de la clave", texto: "La clave exacta del SAT ya trae una categoría propuesta.", confianza: "85 %" },
  { icono: IconoDocumento, titulo: "Uso del CFDI", texto: "Lo que el cliente declaró para la factura, por ejemplo una inversión.", confianza: "65 %" },
  { icono: IconoCarpeta, titulo: "Grupo de la clave", texto: "Los primeros dígitos de la clave (clase, familia o segmento).", confianza: "50 a 70 %" },
  { icono: IconoBuscar, titulo: "Palabra de la descripción", texto: "Solo la descripción del concepto, cuando la clave no ayuda.", confianza: "55 a 60 %" },
];

export function DiagramaClasificacion() {
  return (
    <div className="flex flex-col rounded-card bg-surface-muted p-4">
      <Caja icono={IconoDocumento} titulo="Llega un concepto de una factura">
        <span className="text-sm text-text-muted">Con su clave del SAT, su emisor y su importe.</span>
      </Caja>
      <Flecha />

      <Caja icono={IconoRegla} titulo="1. ¿Qué tipo de comprobante es?">
        <ul className="m-0 mt-1 grid list-none gap-1.5 p-0 sm:grid-cols-2">
          {CASOS.map((c) => (
            <li key={c.quien} className={`flex flex-col rounded-control px-2.5 py-1.5 ${c.tono}`}>
              <span className="text-small font-semibold">{c.quien}</span>
              <span className="text-small">{c.que}</span>
            </li>
          ))}
        </ul>
      </Caja>
      <Flecha />

      <Caja icono={IconoCheckCirculo} titulo="2. Se prueban estos criterios, en este orden" tono="acento">
        <span className="text-sm text-text-muted">Gana el primero que aplica. Una factura emitida solo toma categorías de ingreso y una recibida, de gasto.</span>
        <ol className="m-0 mt-1 flex list-none flex-col gap-1.5 p-0">
          {CRITERIOS.map((c, i) => (
            <li key={c.titulo} className="flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-control border border-border bg-surface px-2.5 py-2">
              <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-small font-bold text-white">
                {i + 1}
              </span>
              <span aria-hidden="true" className="text-accent-soft-text"><c.icono size={18} /></span>
              <span className="flex min-w-[11rem] flex-1 flex-col leading-snug">
                <span className="text-sm font-semibold">{c.titulo}</span>
                <span className="text-small text-text-muted">{c.texto}</span>
              </span>
              <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 font-mono text-micro font-semibold text-accent-soft-text">
                {c.confianza}
              </span>
            </li>
          ))}
          <li className="flex items-center gap-2.5 rounded-control border border-dashed border-border-strong bg-surface px-2.5 py-2 text-sm text-text-muted">
            <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-neutral-soft font-bold">–</span>
            Si ninguno aplica, queda sin clasificar y el contador elige la categoría.
          </li>
        </ol>
      </Caja>
      <Flecha />

      <Caja icono={IconoDocumento} titulo="3. El sistema propone">
        <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-sm text-text-muted">
          <li>La categoría, con el motivo en una línea (por ejemplo: Clave 15101505: regla base).</li>
          <li>Un nivel de confianza: el porcentaje del criterio que decidió.</li>
          <li>El porcentaje deducible, según la categoría, la forma de pago y el régimen del cliente.</li>
          <li>La marca de dudoso, si otro criterio de confianza media propone una categoría distinta.</li>
        </ul>
      </Caja>
      <Flecha />

      <Caja icono={IconoLapiz} titulo="4. El contador decide">
        <ul className="m-0 mt-0.5 flex list-none flex-wrap gap-1.5 p-0">
          {["Aprobar", "Corregir", "Rechazar"].map((b) => (
            <li key={b} className="rounded-control border border-border-strong bg-surface px-3 py-1 text-small font-semibold">{b}</li>
          ))}
        </ul>
        <span className="text-small text-text-muted">Al corregir se ofrece crear una regla por emisor. Al aprobar, la categoría queda fija.</span>
      </Caja>
    </div>
  );
}
