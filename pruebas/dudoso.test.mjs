// CL-06 (B-12): motivo, confianza y «dudoso» (docs/clasificacion-por-reglas.md, sección 5).
import assert from "node:assert/strict";
import { test } from "node:test";
import { clasificarConcepto } from "../src/lib/clasificacion/motor.ts";
import { ordenarBandeja } from "../src/lib/filtros.ts";

const gasto = (clave, descripcion, extra = {}) => clasificarConcepto({ clave, descripcion, relacion: "recibida", ...extra });

test("aceptación: clave de seguros con «mantenimiento» es dudoso: seguros contra mantenimiento", () => {
  const r = gasto("84131501", "Mantenimiento", { base: "Seguros" });
  assert.deepEqual([r.categoria, r.dudoso, r.alternativas.map((a) => a.categoria)], ["Seguros", true, ["Mantenimiento y reparaciones"]]);
  assert.deepEqual(r.alertas, ["Clasificación dudosa: la clave sugiere «Seguros» y la descripción sugiere «Mantenimiento y reparaciones»"]);
});

test("si la descripción respalda a la clave, sube la confianza y no hay duda", () => {
  const r = gasto("84131501", "Póliza de seguro", { base: "Seguros" });
  assert.deepEqual([r.confianza, r.dudoso, r.alertas], [90, false, []]);
  assert.match(r.motivo, /la descripción coincide/);
});

test("aceptación: la regla del contador distinta de la clave gana, con confianza Alta y sin duda", () => {
  const r = gasto("84131501", "Mantenimiento", { base: "Seguros", deEmisor: "Gastos de oficina y papelería" });
  assert.deepEqual([r.categoria, r.confianza, r.dudoso], ["Gastos de oficina y papelería", 95, false]);
});

test("cada propuesta trae motivo y las alternativas no repiten categoría", () => {
  const r = gasto("80101500", "Mantenimiento y reparación", { base: "Seguros" });
  assert.ok(r.motivo.length > 0 && r.alternativas.every((a) => a.motivo.length > 0));
  assert.equal(new Set(r.alternativas.map((a) => a.categoria)).size, r.alternativas.length);
});

test("las dudosas van junto a las que no tienen categoría, después de las altas", () => {
  const f = (id, extra) => ({ id, alta: false, fecha: `2026-11-0${id}`, total: 1, ...extra });
  const filas = [f("1", { dudosa: true }), f("2", {}), f("3", { sinCategoria: true }), f("4", { alta: true })];
  assert.deepEqual(ordenarBandeja(filas, "prioridad").map((x) => x.id), ["4", "3", "1", "2"]);
});
