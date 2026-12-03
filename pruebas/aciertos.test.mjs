// T22: porcentaje de aprobadas sin corregir.
import assert from "node:assert/strict";
import { test } from "node:test";
import { medirAciertos } from "../src/lib/aciertos.ts";

const diez = Array.from({ length: 10 }, (_, i) => ({ clienteId: "c", mes: "2026-10", origen: "emisor", corregida: i < 2 }));

test("T22: 8 de 10 sin corregir es 80 %", () => {
  const todas = medirAciertos(diez).find((f) => f.origen === "todas");
  assert.deepEqual([todas.sinCorregir, todas.total, todas.porcentaje], [8, 10, 80]);
});

test("T22: con menos de 10 facturas no se da porcentaje", () => {
  assert.ok(medirAciertos(diez.slice(1)).every((f) => f.porcentaje === null));
});
