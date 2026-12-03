// Deducibilidad por reglas apiladas (CL-09, docs/clasificacion-por-reglas.md, sección 6). Todo por validar con el
// contador. La marca de la factura (A7) gana sobre las reglas.
import { combustibleEnEfectivo, efectivoSobreElLimite, esUsoPersonal, type Cabecera } from "./uso-cfdi.ts";
import { CATEGORIA_NO_DEDUCIBLE } from "./tablas.ts";
import { sinDeducciones } from "./regimen.ts";
import { esRentaDeAutomovil, porcentajeDentroDelTope, type ConceptoDeAutomovil, type TopeDeAutomovil } from "./automoviles.ts";

// Porcentaje inicial de las categorías que no son 100 % (los mismos del script 63).
export const PORCENTAJE_INICIAL: Record<string, number> = {
  "Alimentos y restaurantes": 8.5,
  [CATEGORIA_NO_DEDUCIBLE]: 0,
  "Donativos y cuotas": 0,
  "Gastos médicos": 0,
};

// Los periodos cerrados antes de que existieran estas reglas conservan las cifras con las que se cerraron.
export const REGLAS_DEDUCIBLES_DESDE = "2026-12-04T00:00:00-06:00";
export const conReglasDeDeducibilidad = (periodo: { cerrado: boolean; cerradoEn?: string | null }): boolean =>
  !periodo.cerrado || !periodo.cerradoEn || new Date(periodo.cerradoEn).getTime() >= new Date(REGLAS_DEDUCIBLES_DESDE).getTime();

export type Deducible = { porcentaje: number; motivo: string };

export function porcentajeDeducible(p: Cabecera & ConceptoDeAutomovil & {
  topeAutomovil?: TopeDeAutomovil;
  marca?: boolean | null;
  categoria?: string | null;
  deducibleCategoria?: boolean;
  porcentajeCategoria?: number | null; // el capturado en /categorias; sin él, el inicial
  regimen?: string | null; // el capturado para el cliente (CL-14)
}): Deducible {
  if (p.marca === true) return { porcentaje: 100, motivo: "Marcada como deducible por el contador" };
  if (p.marca === false) return { porcentaje: 0, motivo: "Marcada como no deducible por el contador" };
  if (sinDeducciones(p.regimen)) return { porcentaje: 0, motivo: `Régimen ${p.regimen}: no admite deducciones de la actividad` };
  const categoria = p.categoria ?? undefined;
  const base = p.porcentajeCategoria ?? (categoria ? PORCENTAJE_INICIAL[categoria] : undefined) ?? 100;
  if (p.deducibleCategoria === false || base === 0) return { porcentaje: 0, motivo: "Categoría no deducible" };
  if (combustibleEnEfectivo(p, categoria)) return { porcentaje: 0, motivo: "Combustible pagado en efectivo" };
  if (efectivoSobreElLimite(p)) return { porcentaje: 0, motivo: "Pago en efectivo sobre el límite" };
  if (p.usoCfdi === "S01") return { porcentaje: 0, motivo: "Uso del CFDI S01: sin efectos fiscales" };
  if (esUsoPersonal(p.usoCfdi)) return { porcentaje: 0, motivo: "Deducción personal: no es un gasto de la actividad" };
  const enTope = porcentajeDentroDelTope(p, p.topeAutomovil);
  if (enTope !== undefined && enTope < base) {
    const que = esRentaDeAutomovil(p.clave) ? "Arrendamiento de automóvil sobre el tope diario" : "Automóvil sobre el tope de deducción";
    return { porcentaje: enTope, motivo: `${que}: deducible al ${enTope} %` };
  }
  if (base < 100) return { porcentaje: base, motivo: `${categoria}: deducible al ${base} %` };
  return { porcentaje: 100, motivo: "Valor de la categoría" };
}
