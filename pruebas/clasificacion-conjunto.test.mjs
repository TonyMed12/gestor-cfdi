// CL-08 (B-13): el motor contra el conjunto de referencia. Falla si las métricas bajan de las metas.
import assert from "node:assert/strict";
import { test } from "node:test";
import { informe, leerConjunto, medir, METAS } from "./clasificacion/medir.mjs";

test("las métricas del conjunto de referencia no bajan de las metas", (t) => {
  const conjunto = leerConjunto();
  const m = medir(conjunto.casos);
  t.diagnostic(informe(conjunto));
  assert.equal(new Set(conjunto.casos.map((c) => c.id)).size, conjunto.casos.length, "ids repetidos");
  for (const [nombre, meta] of Object.entries(METAS)) assert.ok(m[nombre] >= meta, `${nombre}: ${m[nombre]} % (meta ${meta} %)\n${informe(conjunto)}`);
});
