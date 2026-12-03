// Tope de deducción de la inversión en automóviles (docs/clasificacion-por-reglas.md, sección 6). El valor y la fecha los
// captura el despacho (supabase/72); por validar con el contador. El tope diario de arrendamiento no está cubierto.
export const CLAVE_DE_AUTOMOVIL = "251015"; // clase «vehículos de pasajeros» del catálogo del SAT
const CATEGORIA = "Equipo de transporte";

export type TopeDeAutomovil = { monto: number | null; desde: string | null; creadoEn: string };

// El que aplica a un periodo: el último capturado; en uno cerrado, el último capturado antes del cierre.
export function topeDelPeriodo(topes: TopeDeAutomovil[], cerradoEn?: string | null): TopeDeAutomovil | undefined {
  const limite = cerradoEn ? Date.parse(cerradoEn) : Infinity;
  return topes
    .filter((t) => Date.parse(t.creadoEn) <= limite)
    .sort((a, b) => Date.parse(b.creadoEn) - Date.parse(a.creadoEn))[0];
}

export type ConceptoDeAutomovil = {
  categoria?: string | null;
  clave?: string;
  unitarioEnPesos?: number; // el tope es por vehículo
  emitidoEn?: string;
};

// Porcentaje del concepto que cabe en el tope (0 a 100), o undefined si el tope no lo recorta.
export function porcentajeDentroDelTope(c: ConceptoDeAutomovil, tope?: TopeDeAutomovil): number | undefined {
  if (!tope?.monto || !tope.desde) return undefined;
  if (c.categoria !== CATEGORIA || !c.clave?.startsWith(CLAVE_DE_AUTOMOVIL)) return undefined;
  if (!c.emitidoEn || c.emitidoEn.slice(0, 10) < tope.desde) return undefined;
  if (!c.unitarioEnPesos || !(c.unitarioEnPesos > tope.monto)) return undefined;
  return Math.round((tope.monto / c.unitarioEnPesos) * 10000) / 100;
}
