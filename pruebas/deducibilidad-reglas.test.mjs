// CL-09 (B-16): deducibilidad por reglas (docs/clasificacion-por-reglas.md, sección 6 y casos de la sección 10).
import assert from "node:assert/strict";
import { test } from "node:test";
import { conReglasDeDeducibilidad, porcentajeDeducible } from "../src/lib/clasificacion/deducible.ts";
import { clasificarConcepto } from "../src/lib/clasificacion/motor.ts";
import { calcularResumen } from "../src/lib/resumen.ts";

const gasto = (extra) => clasificarConcepto({ clave: "15101514", relacion: "recibida", ...extra });

test("aceptación: combustible con forma de pago 03 es deducible; en efectivo, 0 % con aviso", () => {
  const banco = gasto({ formaPago: "03", totalEnPesos: 900 });
  assert.deepEqual([banco.categoria, banco.deducible.porcentaje], ["Combustible", 100]);
  const efectivo = gasto({ formaPago: "01", totalEnPesos: 900 });
  assert.deepEqual([efectivo.deducible.porcentaje, efectivo.alertas.length], [0, 1]);
});

test("aceptación: restaurante deducible al 8.5 %", () => {
  const r = clasificarConcepto({ clave: "90101501", relacion: "recibida", formaPago: "03" });
  assert.deepEqual([r.categoria, r.deducible.porcentaje], ["Alimentos y restaurantes", 8.5]);
});

test("la marca de la factura gana sobre las reglas; S01 y deducción personal no son deducibles", () => {
  assert.equal(porcentajeDeducible({ marca: true, categoria: "Gastos no deducibles", formaPago: "01", totalEnPesos: 9000 }).porcentaje, 100);
  assert.equal(porcentajeDeducible({ marca: false, categoria: "Seguros" }).porcentaje, 0);
  assert.equal(porcentajeDeducible({ categoria: "Seguros", usoCfdi: "S01" }).porcentaje, 0);
  assert.equal(porcentajeDeducible({ categoria: "Seguros", usoCfdi: "D01" }).porcentaje, 0);
  assert.equal(porcentajeDeducible({ categoria: "Seguros", porcentajeCategoria: 50 }).porcentaje, 50);
});

test("el resumen aplica el porcentaje al importe y al IVA acreditable", () => {
  const r = calcularResumen([{
    id: "A", tipoComprobante: "I", relacion: "recibida", moneda: "MXN", estadoRevision: "clasificado", estadoSat: "vigente",
    motivoExclusion: null, total: 1160,
    conceptos: [{ importe: 1000, categoria: "Alimentos y restaurantes", deducible: true, porcentaje: 8.5,
      impuestos: [{ tipo: "trasladado", impuesto: "IVA", tasa: 0.16, importe: 160 }] }],
  }]);
  assert.deepEqual([r.totales.gastos, r.totales.gastosDeducibles, r.totales.ivaAcreditable], [1000, 85, 13.6]);
});

test("un periodo cerrado antes de las reglas conserva sus cifras", () => {
  assert.equal(conReglasDeDeducibilidad({ cerrado: true, cerradoEn: "2026-11-05T12:00:00Z" }), false);
  assert.equal(conReglasDeDeducibilidad({ cerrado: true, cerradoEn: "2026-12-10T12:00:00Z" }), true);
  assert.equal(conReglasDeDeducibilidad({ cerrado: false }), true);
});
