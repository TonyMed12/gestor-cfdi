// Tipo de cambio de una factura en otra moneda (L7, RNF-19). Sin dependencias: lo usan el resumen (resumen.ts),
// las exportaciones y las pantallas, y se prueba solo en pruebas/tipo-cambio.test.mjs.
//
// El tipo de cambio es el del atributo TipoCambio del CFDI: pesos por una unidad de la moneda, a la fecha de la
// factura. Si el XML no lo trae (o la factura se leyó de un PDF), el contador lo captura a mano en la revisión.

export const MONEDA_NACIONAL = "MXN";

// Como en el CFDI: hasta 6 decimales. El tope evita un dato capturado por error (por ejemplo, el total).
export const TIPO_CAMBIO_MAXIMO = 100000;
const FORMATO = /^\d{1,6}(\.\d{1,6})?$/;

// Tipo de cambio escrito (en el XML o por el contador): un número positivo con hasta 6 decimales.
export function leerTipoCambio(texto: string | null | undefined): { tipoCambio: number } | { error: string } {
  const limpio = (texto ?? "").trim();
  if (!limpio) return { error: "El tipo de cambio es obligatorio." };
  if (!FORMATO.test(limpio)) return { error: "El tipo de cambio debe ser un número con punto decimal y hasta 6 decimales (por ejemplo, 18.5032)." };
  const tipoCambio = Number(limpio);
  if (!(tipoCambio > 0)) return { error: "El tipo de cambio debe ser mayor que cero." };
  if (tipoCambio > TIPO_CAMBIO_MAXIMO) return { error: "El tipo de cambio es demasiado alto: conviene verificar que no sea un importe." };
  return { tipoCambio };
}

// TipoCambio del XML como texto para guardar, o null si no viene o no es válido (la factura queda sin tipo de cambio).
export function tipoCambioDeXml(texto: string | null | undefined): string | null {
  const leido = leerTipoCambio(texto);
  return "error" in leido ? null : (texto ?? "").trim();
}

// Por cuánto se multiplica un importe para tenerlo en pesos: 1 en pesos; el tipo de cambio en otra moneda;
// null si la factura está en otra moneda y no tiene tipo de cambio (entonces no se puede convertir).
export function factorAPesos(moneda: string, tipoCambio: number | null | undefined): number | null {
  if (moneda === MONEDA_NACIONAL) return 1;
  return typeof tipoCambio === "number" && Number.isFinite(tipoCambio) && tipoCambio > 0 ? tipoCambio : null;
}

// Importe en pesos (redondeado a centavos), o null si no se puede convertir.
export function aPesos(importe: number, moneda: string, tipoCambio: number | null | undefined): number | null {
  const factor = factorAPesos(moneda, tipoCambio);
  return factor === null ? null : Math.round(Math.round(importe * 100) * factor) / 100;
}

// ¿La factura necesita tipo de cambio y no lo tiene? XXX es "sin moneda" (complementos de pago): no se convierte.
export const faltaTipoCambio = (moneda: string, tipoCambio: number | null | undefined): boolean =>
  moneda !== MONEDA_NACIONAL && moneda !== "XXX" && factorAPesos(moneda, tipoCambio) === null;

// "18.5000": el tipo de cambio con 4 decimales, o los que traiga si son más (hasta 6).
export function textoTipoCambio(tipoCambio: number): string {
  const decimales = Math.min(6, Math.max(4, (String(tipoCambio).split(".")[1] ?? "").length));
  return tipoCambio.toFixed(decimales);
}
