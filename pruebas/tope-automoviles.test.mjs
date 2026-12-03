// B-23: tope de deducción de la inversión en automóviles. Los montos son de prueba, no valores fiscales.
import assert from "node:assert/strict";
import { test } from "node:test";
import { porcentajeDentroDelTope, topeDelPeriodo } from "../src/lib/clasificacion/automoviles.ts";
import { porcentajeDeducible } from "../src/lib/clasificacion/deducible.ts";

const tope = { monto: 200000, desde: "2026-01-01", creadoEn: "2026-02-01T00:00:00Z" };
const auto = (extra) => ({
  categoria: "Equipo de transporte", clave: "25101503", unitarioEnPesos: 800000, emitidoEn: "2026-10-15T12:00:00Z",
  formaPago: "03", usoCfdi: "I03", ...extra,
});

test("B-23: solo es deducible la parte del automóvil que cabe en el tope", () => {
  assert.equal(porcentajeDentroDelTope(auto(), tope), 25);
  const r = porcentajeDeducible({ ...auto(), topeAutomovil: tope });
  assert.equal(r.porcentaje, 25);
  assert.match(r.motivo, /tope/);
});

test("B-23: sin tope, bajo el tope, otra clave, otra categoría o antes de la fecha no cambia nada", () => {
  assert.equal(porcentajeDentroDelTope(auto()), undefined);
  assert.equal(porcentajeDentroDelTope(auto(), { ...tope, monto: null, desde: null }), undefined);
  for (const extra of [{ unitarioEnPesos: 200000 }, { clave: "25101601" }, { categoria: "Seguros" }, { emitidoEn: "2025-12-31T12:00:00Z" }]) {
    assert.equal(porcentajeDentroDelTope(auto(extra), tope), undefined);
  }
});

test("B-23: la marca del contador y las reglas que dejan en cero ganan sobre el tope", () => {
  assert.equal(porcentajeDeducible({ ...auto(), topeAutomovil: tope, marca: true }).porcentaje, 100);
  assert.equal(porcentajeDeducible({ ...auto({ formaPago: "01", totalEnPesos: 800000 }), topeAutomovil: tope }).porcentaje, 0);
});

test("B-23: un periodo cerrado conserva el tope que había al cerrarse", () => {
  const nuevo = { monto: 300000, desde: "2026-01-01", creadoEn: "2026-12-01T00:00:00Z" };
  assert.equal(topeDelPeriodo([tope, nuevo]).monto, 300000);
  assert.equal(topeDelPeriodo([nuevo, tope], "2026-11-01T00:00:00Z").monto, 200000);
  assert.equal(topeDelPeriodo([nuevo, tope], "2026-01-15T00:00:00Z"), undefined);
});
