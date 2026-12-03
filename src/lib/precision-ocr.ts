// M3 (RNF-05): precisión de la lectura de escaneos. UUID, RFC y total deben leerse bien en al menos 95 % de un
// conjunto de escaneos REALES etiquetados a mano. Mientras un campo no tenga esa medición, o quede por debajo del
// umbral, las facturas leídas por OCR se guardan "por confirmar": no entran a ningún resumen hasta que una persona
// las confirma contra la imagen (RN: una factura por confirmar no entra a los resúmenes).
//
// Cómo se actualiza: se etiqueta el conjunto real (pruebas/precision/reales), se corre
//   node pruebas/precision/medir.mjs reales
// y se copian aquí los resultados. El conjunto sintético (pruebas/precision/sintetico) NO cuenta para el umbral:
// sirve para vigilar que la lectura no empeore.
// Sin dependencias, para probarlo solo.

export const UMBRAL_PRECISION = 0.95;

export type CampoClave = "uuid" | "rfc" | "total";

// Precisión medida con escaneos reales (0 a 1). null: todavía no se mide.
export const PRECISION_REAL: Record<CampoClave, number | null> = {
  uuid: null,
  rfc: null,
  total: null,
};

const NOMBRE: Record<CampoClave, string> = { uuid: "UUID", rfc: "RFC", total: "total" };

// Campos que todavía no cumplen el umbral con escaneos reales.
export function camposBajoUmbral(medida: Record<CampoClave, number | null> = PRECISION_REAL): CampoClave[] {
  return (Object.keys(medida) as CampoClave[]).filter((c) => medida[c] === null || medida[c]! < UMBRAL_PRECISION);
}

// Motivo por el que una factura leída por OCR queda "por confirmar"; null si ya se cumple el umbral en todo.
export function motivoPorConfirmar(medida: Record<CampoClave, number | null> = PRECISION_REAL): string | null {
  const bajos = camposBajoUmbral(medida);
  if (bajos.length === 0) return null;
  const sinMedir = bajos.every((c) => medida[c] === null);
  return sinMedir
    ? `Leída por OCR: la precisión de ${bajos.map((c) => NOMBRE[c]).join(", ")} aún no se mide con escaneos reales; los datos deben confirmarse contra la imagen`
    : `Leída por OCR: ${bajos.map((c) => NOMBRE[c]).join(", ")} bajo el ${Math.round(UMBRAL_PRECISION * 100)} % de precisión; los datos deben confirmarse contra la imagen`;
}
