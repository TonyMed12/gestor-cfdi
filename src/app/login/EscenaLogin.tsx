import { IconoCheckCirculo } from "@/components/Iconos";
import { Logo } from "@/components/Logo";
import { NOMBRE_APP } from "@/lib/config";

// Panel decorativo del inicio de sesión (solo en pantallas anchas): muestra, con datos inventados, el recorrido de una
// factura. No lleva información real ni es interactivo; las animaciones están en globals.css (clases escena-*).
const FILAS = [
  { archivo: "XML", nombre: "Papelería Aurora", monto: "$4,640.00", categoria: "Gastos de oficina y papelería", retraso: "0s" },
  { archivo: "PDF", nombre: "Despacho Rivas y Asociados", monto: "$11,600.00", categoria: "Honorarios profesionales", retraso: "0.9s" },
  { archivo: "JPG", nombre: "Fletes del Norte", monto: "$2,320.00", categoria: "Fletes y logística", retraso: "1.8s" },
];

const RESUMEN = [
  ["Ingresos", "$48,200.00"],
  ["Gastos", "$18,560.00"],
  ["IVA acreditable", "$2,560.00"],
];

export function EscenaLogin() {
  return (
    <aside
      aria-hidden="true"
      className="relative hidden flex-col justify-between overflow-hidden bg-accent-soft p-12 lg:flex xl:p-16"
    >
      {/* Textura de puntos que se desvanece hacia el centro */}
      <div
        className="pointer-events-none absolute inset-0 [mask-image:linear-gradient(135deg,black,transparent_70%)]"
        style={{
          backgroundImage: "radial-gradient(circle, rgb(14 124 102 / 0.22) 1.3px, transparent 1.6px)",
          backgroundSize: "22px 22px",
        }}
      />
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
            Recibir, leer y clasificar.
            <br />
            <span className="text-accent-soft-text">Solo queda aprobar.</span>
          </p>
          <p className="m-0 max-w-[44ch] text-body text-text-soft">
            Las facturas de los clientes llegan ordenadas, con su estado ante el SAT y una categoría propuesta.
          </p>
        </div>

        <div className="escena-flota relative flex max-w-[460px] flex-col gap-3">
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
          {/* Al final del ciclo las tres facturas se juntan en el resumen del periodo */}
          <div className="escena-resumen absolute inset-x-0 top-1/2 -translate-y-1/2">
            <div className="flex flex-col gap-2.5 rounded-card border border-accent/40 bg-surface p-5 shadow-pop">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-text">Resumen de noviembre</span>
                <span className="rounded-full bg-success-soft px-2.5 py-0.5 text-micro font-semibold text-success-text">
                  3 de 3 aprobadas
                </span>
              </div>
              {RESUMEN.map(([nombre, monto]) => (
                <div key={nombre} className="flex items-center justify-between gap-3 border-t border-border-row pt-2.5 text-sm">
                  <span className="text-text-soft">{nombre}</span>
                  <span className="font-mono tabular-nums text-text">{monto}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <p className="relative m-0 text-small text-text-muted">Ninguna clasificación queda firme sin la aprobación del contador.</p>
    </aside>
  );
}
