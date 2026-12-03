// Prioridad de la bandeja (RF-31, C-07). "Alta" queda para lo que de verdad pide atención: cancelada ante el SAT,
// emisor en la lista 69-B, monto atípico, factura repetida, efectivo sobre el límite o conceptos sin categoría (no se
// puede aprobar). "Primera factura de este proveedor" se avisa, pero no sube la prioridad.
export type SenalesDePrioridad = { cancelada?: boolean; en69b?: boolean; conAnomalia?: boolean; sinCategoria?: boolean };

export function motivoDePrioridad(s: SenalesDePrioridad): string | undefined {
  if (s.cancelada) return "Cancelada ante el SAT";
  if (s.en69b) return "Emisor en la lista 69-B";
  if (s.conAnomalia) return "Monto atípico, repetida o efectivo sobre el límite";
  if (s.sinCategoria) return "Hay conceptos sin categoría";
  return undefined;
}
