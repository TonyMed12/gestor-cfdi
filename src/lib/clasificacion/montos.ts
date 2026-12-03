// Reglas por monto (CL-11, docs/clasificacion-por-reglas.md, sección 4.7): según el importe del concepto, la categoría
// propuesta cambia de gasto a inversión o al revés. El umbral lo captura cada despacho (supabase/70).
import { esCategoriaDeIngreso } from "./tablas.ts";

export type CondicionDeMonto = "menor" | "desde";

export type ReglaDeMonto = {
  categoria: string; // la que proponen las demás reglas
  condicion: CondicionDeMonto;
  monto: number; // en pesos
  destino: string;
};

export const NOMBRE_DE_CONDICION: Record<CondicionDeMonto, string> = {
  menor: "Menor que",
  desde: "Igual o mayor que",
};

export const enPesos = (n: number) =>
  `$${n.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function motivoDeMontoInvalido(r: ReglaDeMonto): string | null {
  if (!r.categoria || !r.destino) return "Faltan las dos categorías.";
  if (r.categoria === r.destino) return "Las dos categorías deben ser distintas.";
  if (esCategoriaDeIngreso(r.categoria) || esCategoriaDeIngreso(r.destino)) return "Una regla por monto solo admite categorías de gasto.";
  if (!Number.isFinite(r.monto) || r.monto <= 0) return "El monto debe ser mayor que cero.";
  return null;
}

export const reglaDeMontoQueAplica = (
  reglas: ReglaDeMonto[] | undefined, categoria: string, importeEnPesos: number | undefined,
): ReglaDeMonto | undefined =>
  importeEnPesos === undefined || !Number.isFinite(importeEnPesos)
    ? undefined
    : reglas?.find((r) => r.categoria === categoria && (r.condicion === "menor" ? importeEnPesos < r.monto : importeEnPesos >= r.monto));
