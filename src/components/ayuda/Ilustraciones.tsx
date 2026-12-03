import type { ReactNode } from "react";
import type { TipoIlustracion } from "@/lib/guia";

// Maquetas animadas de la página de ayuda: dibujan, con datos inventados, lo que hace cada pantalla. Son decorativas
// (aria-hidden): el texto de la tarjeta dice lo mismo. Las animaciones están en globals.css (clases ayuda-*).
const retraso = (s: number) => ({ "--retraso": `${s}s` }) as React.CSSProperties;

function Marco({ children }: { children: ReactNode }) {
  return (
    <div aria-hidden="true" className="flex h-[168px] w-full flex-col overflow-hidden rounded-card border border-border bg-bg shadow-card">
      <div className="flex items-center gap-1.5 border-b border-border bg-surface px-3 py-2">
        <span className="h-2 w-2 rounded-full bg-border-strong/50" />
        <span className="h-2 w-2 rounded-full bg-border-strong/50" />
        <span className="h-2 w-2 rounded-full bg-border-strong/50" />
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">{children}</div>
    </div>
  );
}

const Linea = ({ ancho = "w-full", tono = "bg-border" }: { ancho?: string; tono?: string }) => (
  <span className={`block h-2 rounded-full ${ancho} ${tono}`} />
);

function Tablero() {
  return (
    <Marco>
      <div className="ayuda-anim ayuda-pulso flex flex-col gap-1.5 rounded-control border border-accent bg-accent-tint px-2.5 py-2">
        <span className="text-micro font-bold text-accent-soft-text">Qué hacer hoy</span>
        <Linea ancho="w-4/5" tono="bg-accent/40" />
        <Linea ancho="w-3/5" tono="bg-accent/25" />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[["3", "bg-danger-soft text-danger-text"], ["15", "bg-warn-soft text-warn-text"], ["0", "bg-surface text-text-muted"]].map(([n, c], i) => (
          <div key={i} className={`ayuda-anim ayuda-fila rounded-control border border-border px-2 py-1.5 ${c}`} style={retraso(i * 0.5)}>
            <span className="font-mono text-body font-bold">{n}</span>
          </div>
        ))}
      </div>
    </Marco>
  );
}

function Subida() {
  return (
    <Marco>
      <div className="relative flex flex-1 items-center justify-center rounded-control border-2 border-dashed border-border-strong">
        <span className="text-small text-text-muted">Soltar archivos aquí</span>
        <div className="ayuda-anim ayuda-sube absolute flex items-center gap-1.5 rounded-control border border-border bg-surface px-2 py-1 shadow-pop">
          <span className="font-mono text-micro font-bold text-accent-soft-text">XML</span>
          <Linea ancho="w-10" />
        </div>
        <span className="ayuda-anim ayuda-palomita absolute right-2 bottom-2 flex h-6 w-6 items-center justify-center rounded-full bg-success text-small font-bold text-white">✓</span>
      </div>
    </Marco>
  );
}

function Lista() {
  return (
    <Marco>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="ayuda-anim ayuda-fila flex items-center gap-2 rounded-control border border-border bg-surface px-2.5 py-1.5" style={retraso(i * 0.45)}>
          <span className="h-4 w-4 rounded-full bg-accent-soft" />
          <Linea ancho={i % 2 ? "w-2/5" : "w-3/5"} />
          <span className="ml-auto h-3 w-9 rounded-full bg-neutral-soft" />
        </div>
      ))}
    </Marco>
  );
}

function Decision() {
  const botones = [
    ["A", "Aprobar", "bg-accent text-white"],
    ["C", "Corregir", "bg-surface text-text border border-border-strong"],
    ["R", "Rechazar", "bg-surface text-danger-text border border-border-strong"],
  ];
  return (
    <Marco>
      <div className="flex flex-1 gap-3">
        <div className="flex w-2/5 flex-col gap-1.5 rounded-control border border-border bg-paper p-2">
          <Linea ancho="w-3/4" tono="bg-border-strong/40" />
          <Linea ancho="w-1/2" />
          <Linea />
          <Linea ancho="w-2/3" />
        </div>
        <div className="flex flex-1 flex-col justify-center gap-2">
          {botones.map(([tecla, texto, clase], i) => (
            <div key={tecla} className={`ayuda-anim ayuda-boton flex items-center justify-between rounded-control px-2.5 py-1.5 text-small font-semibold ${clase}`} style={retraso(i * 2)}>
              {texto}
              <span className="rounded bg-black/10 px-1.5 font-mono text-micro">{tecla}</span>
            </div>
          ))}
        </div>
      </div>
    </Marco>
  );
}

function Resumen() {
  return (
    <Marco>
      <div className="flex flex-1 items-end gap-2.5 px-2">
        {[55, 85, 40, 70, 95].map((alto, i) => (
          <div key={i} className="flex h-full flex-1 items-end">
            <span className="ayuda-anim ayuda-barra block w-full rounded-t-control bg-accent/70" style={{ height: `${alto}%`, ...retraso(i * 0.25) }} />
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between rounded-control bg-surface px-2.5 py-1.5">
        <Linea ancho="w-1/3" />
        <span className="font-mono text-small font-bold text-text">$ 48,200</span>
      </div>
    </Marco>
  );
}

function Interruptores() {
  return (
    <Marco>
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center justify-between rounded-control border border-border bg-surface px-2.5 py-2">
          <Linea ancho={i === 1 ? "w-1/3" : "w-2/5"} />
          <span className="ayuda-anim ayuda-fondo-interruptor relative flex h-5 w-9 items-center rounded-full bg-border-strong px-0.5" style={retraso(i * 1.2)}>
            <span className="ayuda-anim ayuda-interruptor block h-4 w-4 rounded-full bg-white shadow-card" style={retraso(i * 1.2)} />
          </span>
        </div>
      ))}
    </Marco>
  );
}

function Regla() {
  return (
    <Marco>
      <div className="flex flex-1 items-center justify-center gap-3">
        <div className="rounded-control border border-border bg-surface px-3 py-2 font-mono text-small font-semibold">ABC010101XX1</div>
        <span className="ayuda-anim ayuda-flecha text-title font-bold text-accent">→</span>
        <div className="ayuda-anim ayuda-pulso rounded-control border border-accent bg-accent-soft px-3 py-2 text-small font-semibold text-accent-soft-text">Servicios</div>
      </div>
      <Linea ancho="w-1/2" tono="bg-accent/25" />
    </Marco>
  );
}

const MAQUETAS: Record<TipoIlustracion, () => ReactNode> = {
  tablero: Tablero,
  subida: Subida,
  lista: Lista,
  decision: Decision,
  resumen: Resumen,
  interruptores: Interruptores,
  regla: Regla,
};

export function Ilustracion({ tipo }: { tipo: TipoIlustracion }) {
  const Maqueta = MAQUETAS[tipo];
  return <Maqueta />;
}
