// CL-01 y CL-04 (B-07 y B-08): contrato del motor y casos de aceptación de docs/clasificacion-por-reglas.md, sección 10,
// que ya cubren las capas construidas. Los de deducibilidad, palabras y uso del CFDI llegan con sus capas.
import assert from "node:assert/strict";
import { test } from "node:test";
import { elegirCategoria } from "../src/lib/categorias-por-defecto.ts";
import { categoriaHeredada } from "../src/lib/clasificacion/herencia.ts";
import { clasificarConcepto } from "../src/lib/clasificacion/motor.ts";
import { ladoDeFactura, seClasifica } from "../src/lib/clasificacion/naturaleza.ts";
import { calcularResumen } from "../src/lib/resumen.ts";

const factura = (cambios) => ({
  id: "A", tipoComprobante: "I", relacion: "recibida", moneda: "MXN", estadoRevision: "clasificado", estadoSat: "vigente",
  motivoExclusion: null, total: 100, conceptos: [{ importe: 100, categoria: "Seguros", deducible: true, impuestos: [] }], ...cambios,
});

test("contrato: el resultado trae categoría, capa, origen, confianza, motivo, dudoso, alternativas, deducible y alertas", () => {
  const r = clasificarConcepto({ clave: "80141629", relacion: "recibida", base: "Publicidad y marketing" });
  assert.deepEqual(
    { categoria: r.categoria, capa: r.capa, origen: r.origen, confianza: r.confianza, dudoso: r.dudoso, alertas: r.alertas },
    { categoria: "Publicidad y marketing", capa: 4, origen: "base", confianza: 85, dudoso: false, alertas: [] },
  );
  assert.match(r.motivo, /80141629.*regla base/);
  assert.deepEqual(r.alternativas.map((a) => [a.categoria, a.capa]), [["Honorarios y servicios profesionales", 6]]);
  assert.equal(r.deducible.porcentaje, 100);
});

test("dos capas que coinciden suben la confianza", () => {
  const r = clasificarConcepto({ clave: "80141629", relacion: "recibida", base: "Honorarios y servicios profesionales" });
  assert.equal(r.confianza, 90);
  assert.match(r.motivo, /coincide/);
});

test("aceptación: la regla del contador gana sobre la clave, con confianza alta y sin dudoso", () => {
  const r = clasificarConcepto({ clave: "80141629", relacion: "recibida", deEmisor: "Seguros", base: "Publicidad y marketing" });
  assert.deepEqual([r.categoria, r.confianza >= 85, r.dudoso], ["Seguros", true, false]);
});

test("aceptación: una clave sin ninguna regla queda sin clasificar", () => {
  const r = clasificarConcepto({ clave: "01010101", relacion: "recibida" });
  assert.deepEqual([r.categoria, r.capa, r.confianza, r.deducible.porcentaje], [undefined, null, 0, 0]);
});

test("aceptación: la nómina que emite el cliente es un gasto de sueldos y salarios, no un ingreso", () => {
  assert.equal(ladoDeFactura("N", "emitida"), "gasto");
  const r = clasificarConcepto({ clave: "84111505", relacion: "emitida", tipoComprobante: "N", manual: "Servicios prestados" });
  assert.deepEqual([r.categoria, r.capa, r.deducible.porcentaje], ["Sueldos y salarios", 0, 100]);
  // El total es el neto pagado: las deducciones del trabajador no aparecen como ajuste.
  const resumen = calcularResumen([factura({
    tipoComprobante: "N", relacion: "emitida", total: 10150,
    conceptos: [{ importe: 12000, categoria: r.categoria, deducible: true, impuestos: [] }],
  })]);
  assert.deepEqual([resumen.totales.ingresos, resumen.totales.gastos, resumen.incluidas], [0, 12000, 1]);
  assert.deepEqual(resumen.ajusteNoDesglosado, { importe: 0, facturas: 0 });
});

test("una nómina recibida sigue fuera del resumen", () => {
  assert.equal(calcularResumen([factura({ tipoComprobante: "N" })]).incluidas, 0);
});

test("aceptación: un egreso con relacionado hereda su categoría y resta", () => {
  const heredada = categoriaHeredada(
    [{ categoria: "Seguros", importe: 20 }, { categoria: "Publicidad y marketing", importe: 80 }, { importe: 500 }], "UUID-1");
  assert.deepEqual(heredada, { categoria: "Publicidad y marketing", uuid: "UUID-1", otras: ["Seguros"] });
  const r = clasificarConcepto({ clave: "84111506", relacion: "recibida", tipoComprobante: "E", base: "Comisiones bancarias", heredada });
  assert.deepEqual([r.categoria, r.capa, r.dudoso, r.alternativas.map((a) => a.categoria)], ["Publicidad y marketing", 0, true, ["Seguros"]]);
  const resumen = calcularResumen([factura({ tipoComprobante: "E", conceptos: [{ importe: 100, categoria: r.categoria, deducible: true, impuestos: [] }] })]);
  assert.equal(resumen.totales.gastos, -100);
});

test("un egreso sin relacionado se clasifica como factura normal, con alerta", () => {
  assert.equal(categoriaHeredada([{ importe: 10 }], "UUID-1"), undefined);
  const r = clasificarConcepto({ clave: "80141629", relacion: "recibida", tipoComprobante: "E" });
  assert.equal(r.categoria, "Honorarios y servicios profesionales");
  assert.equal(r.alertas.length, 1);
});

test("aceptación: un pago o un traslado no se clasifican", () => {
  for (const tipoComprobante of ["P", "T"]) {
    assert.equal(seClasifica(tipoComprobante), false);
    assert.deepEqual(elegirCategoria({ clave: "84111506", relacion: "recibida", tipoComprobante, manual: "Seguros" }), {});
  }
  assert.equal(calcularResumen([factura({ tipoComprobante: "P" })]).incluidas, 0);
});
