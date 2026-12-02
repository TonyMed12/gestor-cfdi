import { IconoCheck } from "@/components/Iconos";

export type PasoIndicador = { id: string; titulo: string };

// Indicador de pasos de una tarea (1 Elegir — 2 Revisar — 3 Resultado). Solo dibuja el progreso;
// sirve en componentes del servidor (pasos guiados por la URL) y dentro de <Asistente>.
export function IndicadorPasos({
  pasos,
  actual,
  etiqueta = "Pasos",
  terminado = false,
}: {
  pasos: PasoIndicador[];
  actual: number; // índice del paso en curso (0 = primero)
  etiqueta?: string;
  terminado?: boolean; // true: todos los pasos aparecen como hechos
}) {
  return (
    <ol aria-label={etiqueta} className="m-0 flex list-none flex-wrap items-center gap-x-2 gap-y-2 p-0">
      {pasos.map((p, i) => {
        const hecho = terminado || i < actual;
        const enCurso = !terminado && i === actual;
        return (
          <li key={p.id} aria-current={enCurso ? "step" : undefined} className="flex items-center gap-2">
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-small font-semibold ${
                hecho
                  ? "bg-accent text-white"
                  : enCurso
                    ? "border-2 border-accent bg-surface text-accent-soft-text"
                    : "border border-border-strong bg-surface text-text-muted"
              }`}
            >
              {hecho ? <IconoCheck size={14} /> : i + 1}
            </span>
            <span className={`text-sm ${enCurso ? "font-semibold text-text" : hecho ? "text-text" : "text-text-muted"}`}>
              {p.titulo}
              <span className="sr-only">{hecho ? " (hecho)" : enCurso ? " (paso actual)" : " (pendiente)"}</span>
            </span>
            {i < pasos.length - 1 && (
              <span aria-hidden="true" className={`mx-1 h-px w-6 sm:w-10 ${hecho ? "bg-accent" : "bg-border-strong"}`} />
            )}
          </li>
        );
      })}
    </ol>
  );
}
