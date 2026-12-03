// Trazabilidad de cada decisión (docs/clasificacion-por-reglas.md, sección 9.1): qué propuso el motor, con qué capa y
// motivo, y qué categoría quedó. Se guarda al aprobar, en clasificacion_concepto (supabase/71).
import type { Concepto } from "../types.ts";

// Se cambia cuando cambia la forma de decidir (capas, confianzas o tablas de fábrica).
export const VERSION_REGLAS = "2026-12-03";

export function filasDeTraza(conceptos: Concepto[], elegidas: Map<string, string>) {
  return conceptos.flatMap((c) => {
    const elegida = c.id ? elegidas.get(c.id) : undefined;
    if (!c.id || !elegida) return [];
    return [{
      concepto_id: c.id,
      capa: c.capa ?? null, // nula: el motor no propuso nada y la categoría la puso la persona
      confianza: c.confianza ?? 0,
      motivo: c.motivo ?? "Sin propuesta",
      dudoso: c.dudoso ?? false,
      alternativas: c.alternativas ?? [],
      categoria_propuesta: c.categoria ?? null,
      categoria_elegida: elegida,
      version_reglas: VERSION_REGLAS,
    }];
  });
}
