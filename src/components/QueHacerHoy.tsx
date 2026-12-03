import { IconoFlechaDerecha } from "@/components/Iconos";
import { BotonEnlace } from "@/components/ui/Boton";
import { Insignia } from "@/components/ui/Insignia";

// El bloque principal del tablero: las tareas del día, en orden. Se distingue del resto por el borde y el fondo
// de acento; cada número lleva el color de su urgencia y solo la primera tarea tiene botón primario.

export type Urgencia = "error" | "aviso" | "info";

export type Tarea = { clave: string; texto: string; detalle: string; href: string; etiqueta: string; urgencia: Urgencia };

const NUMERO: Record<Urgencia, string> = {
  error: "bg-danger",
  aviso: "bg-warn",
  info: "bg-info",
};

export function QueHacerHoy({ tareas }: { tareas: Tarea[] }) {
  return (
    <section aria-labelledby="que-hacer-hoy" className="flex flex-col overflow-hidden rounded-card border-2 border-accent bg-accent-tint shadow-card">
      <div className="flex flex-col gap-0.5 border-b border-accent px-5 py-4">
        <h2 id="que-hacer-hoy" className="m-0 text-title font-semibold text-accent-soft-text">
          Qué hacer hoy
        </h2>
        <p className="m-0 text-sm text-text-muted">En el orden en que conviene hacerlo.</p>
      </div>
      <ol className="m-0 flex list-none flex-col divide-y divide-border p-0">
        {tareas.map((t, i) => (
          <li key={t.clave} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
            <span
              aria-hidden="true"
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-small font-bold text-white ${NUMERO[t.urgencia]}`}
            >
              {i + 1}
            </span>
            <div className="flex min-w-[200px] flex-1 flex-col gap-0.5">
              {i === 0 && (
                <Insignia tono={t.urgencia} icono={false} className="w-fit">
                  Prioridad 1
                </Insignia>
              )}
              <span className="text-body font-semibold">{t.texto}</span>
              <span className="text-sm text-text-muted">{t.detalle}</span>
            </div>
            <BotonEnlace href={t.href} variante={i === 0 ? "primario" : "secundario"} tamano="sm" iconoFinal={<IconoFlechaDerecha size={16} />}>
              {t.etiqueta}
            </BotonEnlace>
          </li>
        ))}
      </ol>
    </section>
  );
}
