import type { ReactNode } from "react";
import { Insignia, type Tono } from "@/components/ui/Insignia";

// Nombre anterior de la insignia. Se conserva para las pantallas que aún no se rediseñan;
// en código nuevo usa <Insignia> o <InsigniaEstado> de "@/components/ui/Insignia".
const TONOS: Record<string, Tono> = {
  success: "exito",
  warn: "aviso",
  neutral: "neutro",
  sat: "info",
};

export function Badge({
  children,
  variant = "neutral",
}: {
  children: ReactNode;
  variant?: keyof typeof TONOS;
}) {
  return (
    <Insignia tono={TONOS[variant] ?? "neutro"} icono={false}>
      {children}
    </Insignia>
  );
}
