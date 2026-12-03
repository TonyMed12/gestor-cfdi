// T25: la estimación coincide con el cálculo a mano del conjunto de prueba (pruebas/conjunto-resumen/LEEME.md).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { estimacionIva } from "../src/lib/iva.ts";

test("T25: IVA trasladado menos acreditable: 2,880 − 3,496 = −616", () => {
  const { totales } = JSON.parse(readFileSync(new URL("./conjunto-resumen/esperado.json", import.meta.url), "utf8"));
  assert.equal(estimacionIva(totales.ivaTrasladado, totales.ivaAcreditable), -616);
  assert.equal(estimacionIva(0.3, 0.1), 0.2);
});
