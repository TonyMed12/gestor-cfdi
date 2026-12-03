// B-16 (CL-09): el IVA de una compra PPD queda pendiente hasta que haya complemento de pago.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ppdPendientes } from "../src/lib/clasificacion/ppd.ts";
import { calcularResumen } from "../src/lib/resumen.ts";

const compra = (extra) => ({
  id: "1", tipoComprobante: "I", relacion: "recibida", moneda: "MXN", estadoRevision: "clasificado", estadoSat: "vigente",
  motivoExclusion: null, total: 116,
  conceptos: [{ importe: 100, categoria: "Seguros", deducible: true, impuestos: [{ tipo: "trasladado", impuesto: "IVA", tasa: 0.16, importe: 16 }] }],
  ...extra,
});

test("B-16: sin complemento el gasto cuenta, pero el IVA queda aparte como pendiente", () => {
  const r = calcularResumen([compra({ ivaPendiente: true })]);
  assert.equal(r.totales.gastosDeducibles, 100);
  assert.equal(r.totales.ivaAcreditable, 0);
  assert.equal(r.totales.ivaPendiente, 16);
  const pagada = calcularResumen([compra()]);
  assert.equal(pagada.totales.ivaAcreditable, 16);
  assert.equal("ivaPendiente" in pagada.totales, false);
});

test("B-16: deja de estar pendiente con un complemento vigente; en un periodo cerrado, solo si llegó antes del cierre", () => {
  const facturas = [{ id: "1", uuid: "abc", ppd: true }, { id: "2", uuid: "def", ppd: false }];
  const pago = (extra) => ({ uuidPagado: "ABC", cancelado: false, recibidoEn: "2026-12-10T00:00:00Z", ...extra });
  assert.deepEqual([...ppdPendientes(facturas, [])], ["1"]);
  assert.deepEqual([...ppdPendientes(facturas, [pago()])], []);
  assert.deepEqual([...ppdPendientes(facturas, [pago({ cancelado: true })])], ["1"]);
  assert.deepEqual([...ppdPendientes(facturas, [pago()], "2026-12-05T00:00:00Z")], ["1"]);
  assert.deepEqual([...ppdPendientes(facturas, [pago()], "2026-12-15T00:00:00Z")], []);
});
