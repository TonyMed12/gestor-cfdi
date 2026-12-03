// Anomalías (I3, RF-35): avisos para el contador. No bloquean ni aprueban nada; solo aparecen con su motivo en la
// bandeja y en la revisión. Sin dependencias, para probarlo solo (pruebas/anomalias.test.mjs).
// El criterio está explicado en docs/19-faltantes-avisos-y-anomalias.md y se cambia en CRITERIO_ANOMALIAS.

export const CRITERIO_ANOMALIAS = {
  // Monto atípico: se necesitan al menos estas otras facturas del mismo proveedor (no excluidas) para opinar.
  historialMinimo: 5,
  // Es atípico si se aleja de la mediana más de `desviaciones` veces la dispersión habitual del proveedor.
  desviaciones: 3,
  // La dispersión habitual nunca se toma menor que este porcentaje de la mediana: con un proveedor que siempre
  // cobra casi lo mismo (renta, internet), una diferencia de centavos no es una alerta. Con 0.10 y 3 desviaciones,
  // ese proveedor alerta cuando el monto cambia más de 30 %.
  pisoRelativo: 0.1,
  // Repetida con otro UUID: mismo emisor, receptor, total y moneda, con fechas a esta distancia o menos.
  diasRepetida: 3,
  // Efectivo: forma de pago 01 por encima del límite del despacho (configurable en /configuracion).
  formaPagoEfectivo: "01",
  limiteEfectivoPorDefecto: 2000,
  limiteEfectivoMaximo: 10_000_000,
};

export type FacturaAnalizable = {
  id: string;
  clienteId: string;
  uuid: string;
  relacion: string; // emitida | recibida
  tipoComprobante: string;
  rfcEmisor: string;
  rfcReceptor: string;
  total: number;
  moneda: string;
  fecha: string; // emisión
  formaPago?: string | null;
  excluida?: boolean; // las excluidas no cuentan como historial ni como repetidas
};

export type Anomalia = {
  tipo: "monto_atipico" | "repetida" | "efectivo";
  titulo: string;
  motivo: string;
  facturaRelacionadaId?: string; // en "repetida": la otra factura
};

const pesos = (n: number) => `$${n.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const mediana = (valores: number[]) => {
  const v = [...valores].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};
const contraparte = (f: FacturaAnalizable) => (f.relacion === "recibida" ? f.rfcEmisor : f.rfcReceptor).toUpperCase();
const DIA = 86_400_000;

// Monto atípico: mediana y desviación absoluta mediana (MAD) del historial. Son medidas robustas: una factura rara
// anterior no mueve el rango, como sí lo haría con promedio y desviación estándar.
//   dispersión = max(1.4826 × MAD, pisoRelativo × mediana)   (1.4826 × MAD equivale a una desviación estándar)
//   atípico si |total − mediana| > desviaciones × dispersión
// Devuelve null si no hay historial suficiente.
export function evaluarMonto(total: number, historial: number[], criterio = CRITERIO_ANOMALIAS) {
  const validos = historial.filter((n) => Number.isFinite(n) && n > 0);
  if (validos.length < criterio.historialMinimo || !Number.isFinite(total)) return null;
  const centro = mediana(validos);
  const mad = mediana(validos.map((n) => Math.abs(n - centro)));
  const dispersion = Math.max(1.4826 * mad, criterio.pisoRelativo * centro);
  const margen = criterio.desviaciones * dispersion;
  return {
    mediana: centro,
    minimo: Math.max(0, centro - margen),
    maximo: centro + margen,
    facturas: validos.length,
    atipico: Math.abs(total - centro) > margen,
  };
}

// Anomalías de una factura frente a las demás del repositorio (`otras` puede incluirla: se ignora a sí misma).
export function detectarAnomalias(
  factura: FacturaAnalizable,
  otras: FacturaAnalizable[],
  limiteEfectivo: number = CRITERIO_ANOMALIAS.limiteEfectivoPorDefecto,
  criterio = CRITERIO_ANOMALIAS,
): Anomalia[] {
  const anomalias: Anomalia[] = [];
  const delCliente = otras.filter((o) => o.id !== factura.id && o.clienteId === factura.clienteId && !o.excluida);

  // 1) Monto atípico para ese proveedor (o cliente, en emitidas). Solo facturas de ingreso (tipo I), misma moneda.
  if (factura.tipoComprobante === "I") {
    const historial = delCliente.filter(
      (o) => o.tipoComprobante === "I" && o.relacion === factura.relacion && o.moneda === factura.moneda && contraparte(o) === contraparte(factura),
    );
    const r = evaluarMonto(factura.total, historial.map((o) => o.total), criterio);
    if (r?.atipico) {
      const quien = factura.relacion === "recibida" ? "este proveedor" : "este receptor";
      anomalias.push({
        tipo: "monto_atipico",
        titulo: "Monto atípico",
        motivo: `${pesos(factura.total)} es ${factura.total > r.mediana ? "más alto" : "más bajo"} de lo habitual con ${quien}: sus otras ${r.facturas} facturas rondan ${pesos(r.mediana)} (rango habitual: ${pesos(r.minimo)} a ${pesos(r.maximo)}).`,
      });
    }
  }

  // 2) Repetida con otro UUID: mismo emisor, receptor, total, moneda y tipo, con fecha cercana.
  const fecha = new Date(factura.fecha).getTime();
  const repetida = delCliente.find(
    (o) =>
      o.uuid.toUpperCase() !== factura.uuid.toUpperCase() &&
      o.rfcEmisor.toUpperCase() === factura.rfcEmisor.toUpperCase() &&
      o.rfcReceptor.toUpperCase() === factura.rfcReceptor.toUpperCase() &&
      o.tipoComprobante === factura.tipoComprobante &&
      o.moneda === factura.moneda &&
      Math.round(o.total * 100) === Math.round(factura.total * 100) &&
      Math.abs(new Date(o.fecha).getTime() - fecha) <= criterio.diasRepetida * DIA,
  );
  if (repetida) {
    const dias = Math.round(Math.abs(new Date(repetida.fecha).getTime() - fecha) / DIA);
    anomalias.push({
      tipo: "repetida",
      titulo: "Posible factura repetida",
      motivo: `Hay otra factura del mismo emisor al mismo receptor por ${pesos(factura.total)}, ${dias === 0 ? "del mismo día" : dias === 1 ? "con un día de diferencia" : `con ${dias} días de diferencia`}, con otro folio fiscal (…${repetida.uuid.slice(-12)}). Conviene revisar si es la misma operación facturada dos veces.`,
      facturaRelacionadaId: repetida.id,
    });
  }

  // 3) Pago en efectivo por encima del límite del despacho. Solo gastos (recibidas) de ingreso en pesos: el límite
  //    fiscal aplica a la deducción de quien paga (LISR art. 27 fracc. III).
  if (
    factura.relacion === "recibida" && factura.tipoComprobante === "I" && factura.moneda === "MXN" &&
    factura.formaPago === criterio.formaPagoEfectivo && factura.total > limiteEfectivo
  ) {
    anomalias.push({
      tipo: "efectivo",
      titulo: "Pago en efectivo sobre el límite",
      motivo: `La forma de pago es efectivo (01) y el total, ${pesos(factura.total)}, pasa del límite de ${pesos(limiteEfectivo)} configurado por el despacho. Conviene revisar si el gasto es deducible.`,
    });
  }
  return anomalias;
}

// Valida el límite que escribe el administrador en /configuracion: acepta "2000", "2,000.00" o "$2,000".
export function leerLimiteEfectivo(texto: string, criterio = CRITERIO_ANOMALIAS): { limite: number } | { error: string } {
  const limpio = texto.replace(/[$\s,]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(limpio)) return { error: "El límite debe ser una cantidad en pesos, por ejemplo 2000.00." };
  const limite = Number(limpio);
  if (limite <= 0) return { error: "El límite debe ser mayor que cero." };
  if (limite > criterio.limiteEfectivoMaximo) return { error: `El límite no puede pasar de ${pesos(criterio.limiteEfectivoMaximo)}.` };
  return { limite };
}
