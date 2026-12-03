// I3. Anomalías: monto atípico para el proveedor, factura repetida con otro UUID y efectivo sobre el límite.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CRITERIO_ANOMALIAS, detectarAnomalias, evaluarMonto, leerLimiteEfectivo } from "../src/lib/anomalias.ts";

let n = 0;
const factura = (extra = {}) => {
  n++;
  return {
    id: `f${n}`, clienteId: "c1", uuid: `UUID-${String(n).padStart(12, "0")}`, relacion: "recibida", tipoComprobante: "I",
    rfcEmisor: "PRO010101AA1", rfcReceptor: "CLI010101BB2", total: 1000, moneda: "MXN", fecha: `2026-${String((n % 9) + 1).padStart(2, "0")}-10T10:00:00`,
    formaPago: "03", ...extra,
  };
};
const tipos = (anomalias) => anomalias.map((a) => a.tipo);
// Historial separado por meses, para que no cuente como "repetida".
const historial = (totales, extra = {}) => totales.map((total, i) => factura({ total, fecha: `2025-${String(i + 1).padStart(2, "0")}-05T10:00:00`, ...extra }));

test("monto atípico: con menos de 5 facturas del proveedor no se opina", () => {
  assert.equal(evaluarMonto(50_000, [1000, 1100, 900, 1000]), null);
  assert.deepEqual(tipos(detectarAnomalias(factura({ total: 50_000 }), historial([1000, 1100, 900, 1000]))), []);
  assert.equal(CRITERIO_ANOMALIAS.historialMinimo, 5);
});

test("monto atípico: muy por encima o muy por debajo de lo habitual alerta, con su motivo", () => {
  const otras = historial([1000, 1100, 900, 1050, 950, 1000]);
  const alta = detectarAnomalias(factura({ total: 5000 }), otras);
  assert.deepEqual(tipos(alta), ["monto_atipico"]);
  assert.match(alta[0].motivo, /^\$5,000\.00 es más alto de lo habitual con este proveedor: sus otras 6 facturas rondan \$1,000\.00 \(rango habitual: \$\d[\d,.]* a \$\d[\d,.]*\)\.$/);
  const baja = detectarAnomalias(factura({ total: 100 }), otras);
  assert.match(baja[0].motivo, /más bajo de lo habitual/);
  assert.deepEqual(tipos(detectarAnomalias(factura({ total: 1150 }), otras)), [], "una variación normal no alerta");
});

test("monto atípico: proveedor que siempre cobra lo mismo alerta solo con cambios de más de 30 %", () => {
  const renta = [8000, 8000, 8000, 8000, 8000];
  assert.equal(evaluarMonto(8000.5, renta).atipico, false);
  assert.equal(evaluarMonto(10_000, renta).atipico, false); // +25 %
  assert.equal(evaluarMonto(10_500, renta).atipico, true); // +31 %
  assert.equal(evaluarMonto(5500, renta).atipico, true); // −31 %
  assert.deepEqual({ min: evaluarMonto(8000, renta).minimo, max: evaluarMonto(8000, renta).maximo }, { min: 5600, max: 10_400 });
});

test("monto atípico: una factura rara en el historial no ensancha el rango (medidas robustas)", () => {
  const r = evaluarMonto(4000, [1000, 1020, 980, 1010, 990, 90_000]);
  assert.equal(r.atipico, true);
  assert.ok(r.maximo < 1500, `máximo ${r.maximo}`);
});

test("monto atípico: solo cuenta el historial del mismo cliente, proveedor, sentido, moneda y tipo, sin excluidas", () => {
  const propia = factura({ total: 5000 });
  for (const extra of [{ clienteId: "c2" }, { rfcEmisor: "OTR010101CC3" }, { relacion: "emitida" }, { moneda: "USD" }, { tipoComprobante: "E" }, { excluida: true }]) {
    assert.deepEqual(tipos(detectarAnomalias(propia, historial([1000, 1100, 900, 1050, 950, 1000], extra))), [], JSON.stringify(extra));
  }
  // La propia factura dentro de la lista no cuenta como historial.
  assert.deepEqual(tipos(detectarAnomalias(propia, [propia, ...historial([1000, 1100, 900, 1050])])), []);
  // En emitidas, la contraparte es el receptor.
  const emitidas = historial([1000, 1100, 900, 1050, 950], { relacion: "emitida", rfcEmisor: "CLI010101BB2", rfcReceptor: "COM010101DD4" });
  const emitida = factura({ total: 9000, relacion: "emitida", rfcEmisor: "CLI010101BB2", rfcReceptor: "COM010101DD4" });
  assert.match(detectarAnomalias(emitida, emitidas)[0].motivo, /con este receptor/);
});

test("repetida: mismo emisor, receptor y total con otro UUID y fecha cercana", () => {
  const original = factura({ total: 2320.5, fecha: "2026-11-10T09:00:00" });
  const copia = factura({ total: 2320.5, fecha: "2026-11-12T18:00:00" });
  const [a] = detectarAnomalias(copia, [original, copia]);
  assert.equal(a.tipo, "repetida");
  assert.equal(a.facturaRelacionadaId, original.id);
  assert.match(a.motivo, /por \$2,320\.50, con 2 días de diferencia, con otro folio fiscal \(…\d{12}\)/);
  // También se avisa en la original.
  assert.deepEqual(tipos(detectarAnomalias(original, [original, copia])), ["repetida"]);
  assert.match(detectarAnomalias(factura({ total: 2320.5, fecha: "2026-11-10T20:00:00" }), [original])[0].motivo, /del mismo día/);
});

test("repetida: no alerta si cambia el total, el emisor, el receptor, la moneda, el cliente, o la fecha es lejana", () => {
  const original = factura({ total: 500, fecha: "2026-11-10T09:00:00" });
  const base = { total: 500, fecha: "2026-11-11T09:00:00" };
  for (const extra of [
    { total: 500.01 }, { rfcEmisor: "OTR010101CC3" }, { rfcReceptor: "OTR010101CC3" }, { moneda: "USD" }, { clienteId: "c2" },
    { fecha: "2026-11-14T09:00:01" }, { fecha: "2026-12-10T09:00:00" }, { uuid: original.uuid.toLowerCase() }, { tipoComprobante: "E" },
  ]) {
    assert.deepEqual(tipos(detectarAnomalias(factura({ ...base, ...extra }), [original])), [], JSON.stringify(extra));
  }
  assert.deepEqual(tipos(detectarAnomalias(factura(base), [{ ...original, excluida: true }])), [], "una excluida no cuenta");
  assert.deepEqual(tipos(detectarAnomalias(factura({ ...base, fecha: "2026-11-13T09:00:00" }), [original])), ["repetida"], "3 días exactos sí");
});

test("efectivo: forma de pago 01 por encima del límite del despacho (por defecto $2,000.00)", () => {
  const en = (extra, limite) => tipos(detectarAnomalias(factura({ formaPago: "01", ...extra }), [], limite));
  assert.deepEqual(en({ total: 2000.01 }), ["efectivo"]);
  assert.deepEqual(en({ total: 2000 }), [], "igual al límite no alerta");
  assert.deepEqual(en({ total: 5000, formaPago: "03" }), []);
  assert.deepEqual(en({ total: 5000, formaPago: null }), []);
  assert.deepEqual(en({ total: 5000, relacion: "emitida" }), [], "solo gastos (recibidas)");
  assert.deepEqual(en({ total: 5000, moneda: "USD" }), []);
  assert.deepEqual(en({ total: 5000, tipoComprobante: "E" }), []);
  // El límite es el del despacho.
  assert.deepEqual(en({ total: 3000 }, 5000), []);
  assert.deepEqual(en({ total: 1500 }, 1000), ["efectivo"]);
  const [a] = detectarAnomalias(factura({ formaPago: "01", total: 3500 }), [], 2000);
  assert.equal(a.motivo, "La forma de pago es efectivo (01) y el total, $3,500.00, pasa del límite de $2,000.00 configurado por el despacho. Conviene revisar si el gasto es deducible.");
});

test("una factura puede tener varias alertas a la vez", () => {
  const otras = [...historial([1000, 1100, 900, 1050, 950]), factura({ total: 9000, fecha: "2026-11-10T09:00:00" })];
  const f = factura({ total: 9000, formaPago: "01", fecha: "2026-11-11T09:00:00" });
  assert.deepEqual(tipos(detectarAnomalias(f, otras)), ["monto_atipico", "repetida", "efectivo"]);
});

test("límite de efectivo desde configuración: acepta formatos comunes y rechaza lo que no es una cantidad", () => {
  assert.deepEqual(leerLimiteEfectivo("2000"), { limite: 2000 });
  assert.deepEqual(leerLimiteEfectivo(" $2,500.50 "), { limite: 2500.5 });
  for (const malo of ["", "abc", "-5", "0", "2000.555", "1e5", "20000000000"]) assert.ok("error" in leerLimiteEfectivo(malo), malo);
});
