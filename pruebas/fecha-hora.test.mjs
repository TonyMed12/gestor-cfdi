// O-03: la fecha y la hora del tablero son las de la Ciudad de México, en formato de 12 horas.
import assert from "node:assert/strict";
import { test } from "node:test";
import { fechaHoraDeMexico } from "../src/lib/fecha-hora.ts";

test("la noche en México sigue siendo el mismo día aunque en UTC ya sea el siguiente", () => {
  assert.deepEqual(fechaHoraDeMexico(new Date("2026-12-03T02:30:00Z")), { fecha: "miércoles 2 de diciembre", hora: "8:30 p. m." });
});

test("medianoche y mediodía se escriben como 12", () => {
  assert.equal(fechaHoraDeMexico(new Date("2026-12-02T06:05:00Z")).hora, "12:05 a. m.");
  assert.equal(fechaHoraDeMexico(new Date("2026-12-02T18:00:00Z")).hora, "12:00 p. m.");
});
