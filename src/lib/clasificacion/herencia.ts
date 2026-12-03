// Una nota de crédito (egreso) toma la categoría de la factura que corrige, tipo de relación 01 (CL-04).
import type { Herencia } from "./tipos.ts";

type ConceptoOriginal = { categoria?: string; importe: number };

// Si la original tiene varias categorías, gana la de mayor importe y las demás quedan como alternativas.
// Devuelve undefined si ningún concepto de la original tiene categoría.
export function categoriaHeredada(originales: ConceptoOriginal[], uuid: string): Herencia | undefined {
  const importes = new Map<string, number>();
  for (const c of originales) if (c.categoria) importes.set(c.categoria, (importes.get(c.categoria) ?? 0) + c.importe);
  const [primera, ...resto] = [...importes].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"));
  return primera && { categoria: primera[0], uuid, otras: resto.map(([nombre]) => nombre) };
}
