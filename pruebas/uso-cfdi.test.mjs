// CL-05 (B-15): uso del CFDI y forma de pago.
import assert from "node:assert/strict";
import { test } from "node:test";
import { clasificarConcepto } from "../src/lib/clasificacion/motor.ts";

const gasto = (extra) => clasificarConcepto({ clave: "01010101", relacion: "recibida", ...extra });

test("el uso del CFDI propone la categoría cuando nada más específico aplica", () => {
  const r = gasto({ usoCfdi: "I02" });
  assert.deepEqual([r.categoria, r.capa, r.origen, r.confianza], ["Mobiliario y equipo", 5, "uso_cfdi", 65]);
  assert.equal(gasto({ usoCfdi: "G03" }).categoria, undefined);
});

test("aceptación: uso I04 con clave de computadoras es cómputo, y las dos señales coinciden", () => {
  const r = gasto({ clave: "43211503", usoCfdi: "I04" });
  assert.deepEqual([r.categoria, r.dudoso], ["Equipo de cómputo y software", false]);
});

test("un uso distinto de la clave vuelve dudoso el resultado", () => {
  const r = gasto({ base: "Seguros", usoCfdi: "I04" });
  assert.deepEqual([r.categoria, r.dudoso], ["Seguros", true]);
  assert.match(r.alertas.join(" "), /el uso del CFDI sugiere/);
});

test("avisos de efectivo, combustible en efectivo y uso S01", () => {
  assert.match(gasto({ formaPago: "01", totalEnPesos: 2500 }).alertas.join(), /efectivo mayor a \$2,000\.00/);
  assert.deepEqual(gasto({ formaPago: "01", totalEnPesos: 2000 }).alertas, []);
  assert.deepEqual(gasto({ formaPago: "01", totalEnPesos: 2500, limiteEfectivo: 3000 }).alertas, []);
  assert.match(gasto({ base: "Combustible", formaPago: "01", totalEnPesos: 100 }).alertas.join(), /Combustible pagado en efectivo/);
  assert.match(gasto({ usoCfdi: "S01" }).alertas.join(), /S01/);
});

test("una factura emitida no recibe categorías ni avisos de gasto", () => {
  const r = clasificarConcepto({ clave: "43211503", relacion: "emitida", usoCfdi: "I04", formaPago: "01", totalEnPesos: 9000 });
  assert.deepEqual([r.categoria, r.alertas], ["Ventas de bienes", []]);
});
