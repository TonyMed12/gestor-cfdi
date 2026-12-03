import type { ReactNode } from "react";
import {
  IconoAlerta, IconoCandado, IconoCheckCirculo, IconoErrorCirculo, IconoInfo, IconoPunto, IconoReloj,
} from "@/components/Iconos";

// Insignia de estado: ícono + texto. El color nunca es la única señal.
export type Tono = "exito" | "aviso" | "error" | "info" | "neutro";

export const CLASES_TONO: Record<Tono, { suave: string; borde: string; texto: string }> = {
  exito: { suave: "bg-success-soft", borde: "border-success-border", texto: "text-success-text" },
  aviso: { suave: "bg-warn-soft", borde: "border-warn-border", texto: "text-warn-text" },
  error: { suave: "bg-danger-soft", borde: "border-danger-border", texto: "text-danger-text" },
  info: { suave: "bg-info-soft", borde: "border-info-border", texto: "text-info-text" },
  neutro: { suave: "bg-neutral-soft", borde: "border-neutral-border", texto: "text-neutral-text" },
};

export function IconoTono({ tono, size = 14 }: { tono: Tono; size?: number }) {
  if (tono === "exito") return <IconoCheckCirculo size={size} />;
  if (tono === "aviso") return <IconoAlerta size={size} />;
  if (tono === "error") return <IconoErrorCirculo size={size} />;
  if (tono === "info") return <IconoInfo size={size} />;
  return <IconoPunto size={size} />;
}

export function Insignia({
  tono = "neutro",
  icono,
  children,
  className = "",
}: {
  tono?: Tono;
  icono?: ReactNode | false; // por defecto, el ícono del tono; `false` lo quita (etiquetas que no son estados)
  children: ReactNode;
  className?: string;
}) {
  const c = CLASES_TONO[tono];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-small font-semibold whitespace-nowrap ${c.suave} ${c.texto} ${className}`}
    >
      {icono === false ? null : (icono ?? <IconoTono tono={tono} />)}
      {children}
    </span>
  );
}

// --- Estados del dominio: un solo lugar para el texto, el tono y el ícono de cada estado ---

type Estado = { texto: string; tono: Tono; icono?: "reloj" | "candado" };

// Estado de revisión de una factura (factura.estado_revision).
export const ESTADO_REVISION: Record<string, Estado> = {
  por_confirmar: { texto: "Por confirmar", tono: "aviso", icono: "reloj" },
  por_revisar: { texto: "Por revisar", tono: "aviso", icono: "reloj" },
  clasificado: { texto: "Aprobada", tono: "exito" },
  excluido: { texto: "Excluida del resumen", tono: "neutro" },
};

// Estado de lectura de un archivo (archivo.estado).
export const ESTADO_ARCHIVO: Record<string, Estado> = {
  recibido: { texto: "Recibido", tono: "info", icono: "reloj" },
  leyendo: { texto: "Leyendo", tono: "info", icono: "reloj" },
  por_revisar: { texto: "Por revisar", tono: "aviso", icono: "reloj" },
  clasificado: { texto: "Aprobada", tono: "exito" },
  error: { texto: "Con error", tono: "error" },
  cancelada: { texto: "Cancelada", tono: "aviso" },
  sin_cliente: { texto: "Sin cliente", tono: "aviso" },
};

// Estado ante el SAT (factura.estado_sat). Sin valor = aún no se consulta.
export const ESTADO_SAT_INSIGNIA: Record<string, Estado> = {
  vigente: { texto: "Vigente", tono: "exito" },
  cancelada: { texto: "Cancelada", tono: "error" },
  no_encontrada: { texto: "No encontrada", tono: "aviso" },
  sin_consultar: { texto: "Sin consultar", tono: "neutro" },
};

// Estado de un periodo.
export const ESTADO_PERIODO: Record<string, Estado> = {
  abierto: { texto: "Abierto", tono: "info" },
  cerrado: { texto: "Cerrado", tono: "neutro", icono: "candado" },
};

const CATALOGOS = {
  revision: ESTADO_REVISION,
  archivo: ESTADO_ARCHIVO,
  sat: ESTADO_SAT_INSIGNIA,
  periodo: ESTADO_PERIODO,
};

// <InsigniaEstado tipo="revision" estado={f.estadoRevision} /> · con tipo="sat" antepone "SAT:".
export function InsigniaEstado({
  tipo,
  estado,
  className,
}: {
  tipo: keyof typeof CATALOGOS;
  estado: string | null | undefined;
  className?: string;
}) {
  const clave = estado ?? (tipo === "sat" ? "sin_consultar" : "");
  const e = CATALOGOS[tipo][clave] ?? { texto: clave || "—", tono: "neutro" as const };
  const icono =
    e.icono === "reloj" ? <IconoReloj size={14} /> : e.icono === "candado" ? <IconoCandado size={14} /> : undefined;
  return (
    <Insignia tono={e.tono} icono={icono} className={className}>
      {tipo === "sat" ? `SAT: ${e.texto}` : e.texto}
    </Insignia>
  );
}
