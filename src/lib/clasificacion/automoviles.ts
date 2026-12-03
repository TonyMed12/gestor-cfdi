// Topes de deducción de automóviles (docs/clasificacion-por-reglas.md, sección 6): inversión y arrendamiento diario. Los
// valores y la fecha los captura el despacho (supabase/72 y 73). Las claves elegidas están por validar con el contador.

// Vehículos de pasajeros del catálogo del SAT, sin minibuses (25101501) ni autobuses (25101502).
export const CLAVES_DE_AUTOMOVIL = ["25101500", "25101503", "25101504", "25101505", "25101506", "25101507", "25101508", "25101509"];
// Alquiler y arrendamiento de automóviles y camionetas de pasajeros.
export const CLAVES_DE_RENTA = ["78111808", "78111809", "78111811", "78111812"];
const CATEGORIA = "Equipo de transporte";
const EN_DIAS = /^(day|d[ií]as?)$/i; // clave de unidad DAY o la unidad escrita

export type TopeDeAutomovil = { monto: number | null; desde: string | null; creadoEn: string; rentaDiaria?: number | null };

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
  unidad?: string | null;
  unitarioEnPesos?: number; // el tope es por vehículo o, en la renta, por día
  emitidoEn?: string;
};

export const esRentaDeAutomovil = (clave?: string): boolean => CLAVES_DE_RENTA.includes(clave ?? "");

// Porcentaje del concepto que cabe en el tope (0 a 100), o undefined si el tope no lo recorta. El tope diario solo
// se puede aplicar cuando la factura trae la cantidad en días.
export function porcentajeDentroDelTope(c: ConceptoDeAutomovil, tope?: TopeDeAutomovil): number | undefined {
  if (!tope?.desde || !c.emitidoEn || c.emitidoEn.slice(0, 10) < tope.desde) return undefined;
  let maximo: number | null | undefined;
  if (esRentaDeAutomovil(c.clave)) maximo = EN_DIAS.test(c.unidad?.trim() ?? "") ? tope.rentaDiaria : undefined;
  else if (c.categoria === CATEGORIA && CLAVES_DE_AUTOMOVIL.includes(c.clave ?? "")) maximo = tope.monto;
  if (!maximo || !c.unitarioEnPesos || !(c.unitarioEnPesos > maximo)) return undefined;
  return Math.round((maximo / c.unitarioEnPesos) * 10000) / 100;
}
