import { IconoCheckCirculo } from "@/components/Iconos";
import { Logo } from "@/components/Logo";
import { NOMBRE_APP } from "@/lib/config";

// Panel decorativo del inicio de sesión (solo en pantallas anchas): muestra, con datos inventados, el recorrido de una
// factura. No lleva información real ni es interactivo; las animaciones están en globals.css (clases escena-*).
const FILAS = [
  { archivo: "XML", nombre: "Papelería Aurora", monto: "$4,640.00", categoria: "Gastos de oficina y papelería", retraso: "0s" },
  { archivo: "PDF", nombre: "Despacho Rivas y Asociados", monto: "$11,600.00", categoria: "Honorarios profesionales", retraso: "1.1s" },
  { archivo: "JPG", nombre: "Fletes del Norte", monto: "$2,320.00", categoria: "Fletes y logística", retraso: "2.2s" },
];

export function EscenaLogin() {
  return (
    <aside
      aria-hidden="true"
      className="relative hidden flex-col justify-between overflow-hidden bg-accent-soft p-12 lg:flex xl:p-16"
    >
      {/* Círculos suaves de fondo */}
      <div className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-accent/10" />
      <div className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-accent/10" />

      <div className="relative flex items-center gap-2.5">
        <Logo size={32} />
        <span className="text-title font-bold text-accent-soft-text">{NOMBRE_APP}</span>
      </div>

      <div className="relative flex flex-col gap-10">
        <div className="flex flex-col gap-3">
          <p className="m-0 text-[2.25rem] leading-[2.75rem] font-bold text-text">
            Recibe, lee y clasifica.
            <br />
            <span className="text-accent-soft-text">Tú solo apruebas.</span>
          </p>
          <p className="m-0 max-w-[44ch] text-body text-text-soft">
            Las facturas de tus clientes llegan ordenadas, con su estado ante el SAT y una categoría propuesta.
          </p>
        </div>

        <div className="escena-flota flex max-w-[460px] flex-col gap-3">
          {FILAS.map((f) => (
            <div
              key={f.nombre}
              style={{ "--retraso": f.retraso } as React.CSSProperties}
              className="escena-fila flex items-center gap-3 rounded-card border border-border bg-surface px-4 py-3 shadow-card"
            >
              <span className="flex h-9 w-11 shrink-0 items-center justify-center rounded-control bg-neutral-soft font-mono text-micro font-medium text-text-soft">
                {f.archivo}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold text-text">{f.nombre}</span>
                <span className="escena-etiqueta truncate text-small text-accent-soft-text">{f.categoria}</span>
              </span>
              <span className="font-mono text-sm tabular-nums text-text-soft">{f.monto}</span>
              <span className="escena-palomita text-success">
                <IconoCheckCirculo size={22} />
              </span>
            </div>
          ))}
        </div>
      </div>

      <p className="relative m-0 text-small text-text-muted">Ninguna clasificación queda firme sin la aprobación del contador.</p>
    </aside>
  );
}
