// CL-09, sección 6: en una compra PPD el IVA se acredita hasta que llega su complemento de pago. En un periodo cerrado
// solo cuentan los complementos recibidos antes del cierre, para que sus cifras no cambien después.
export type Complemento = { uuidPagado: string; cancelado: boolean; recibidoEn?: string | null };

export function ppdPendientes(
  facturas: { id: string; uuid: string; ppd: boolean }[], complementos: Complemento[], hasta?: string | null,
): Set<string> {
  const limite = hasta ? new Date(hasta).getTime() : Infinity;
  const pagadas = new Set(
    complementos
      .filter((c) => !c.cancelado && (!c.recibidoEn || new Date(c.recibidoEn).getTime() <= limite))
      .map((c) => c.uuidPagado.toUpperCase()),
  );
  return new Set(facturas.filter((f) => f.ppd && !pagadas.has(f.uuid.toUpperCase())).map((f) => f.id));
}
