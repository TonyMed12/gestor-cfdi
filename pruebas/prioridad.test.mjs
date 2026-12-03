// C-07: qué sube la prioridad y qué no.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { motivoDePrioridad } from "../src/lib/prioridad.ts";

test("las alertas suben la prioridad, de la más grave a la menos", () => {
  assert.equal(motivoDePrioridad({ cancelada: true, en69b: true }), "Cancelada ante el SAT");
  assert.equal(motivoDePrioridad({ en69b: true, conAnomalia: true }), "Emisor en la lista 69-B");
  assert.equal(motivoDePrioridad({ conAnomalia: true, sinCategoria: true }), "Monto atípico, repetida o efectivo sobre el límite");
  assert.equal(motivoDePrioridad({ sinCategoria: true }), "Hay conceptos sin categoría");
});

test("un proveedor nuevo sin nada más no tiene prioridad alta", () => {
  assert.equal(motivoDePrioridad({}), undefined);
});

test("la base (script 57) ordena primero las que tienen alerta", async () => {
  const sql = readFileSync(new URL("../supabase/57-prioridad-con-alertas.sql", import.meta.url), "utf8");
  assert.match(sql, /p_reglas -> 'alertas'/);
  assert.match(sql, /\(m\.sin_categoria or m\.con_alerta\)::int end desc/);
});
