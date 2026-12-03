// T24: complemento de nómina 1.2 y script 50.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { leerNomina } from "../src/lib/nomina.ts";

const xml = readFileSync(new URL("./nomina/nomina-ejemplo.xml", import.meta.url), "utf8");

test("T24: se leen fechas, días, totales y receptor", () => {
  const { nomina } = leerNomina(xml);
  assert.deepEqual(
    [nomina.fecha_pago, nomina.fecha_inicial, nomina.fecha_final, nomina.dias_pagados, nomina.total_percepciones, nomina.total_deducciones, nomina.rfc_receptor, nomina.num_empleado],
    ["2026-10-15", "2026-10-01", "2026-10-15", "15.000", "7500.00", "850.00", "XAXX010101000", "007"],
  );
});

test("T24: un complemento mal formado se rechaza con su motivo; sin complemento no pasa nada", () => {
  assert.match(leerNomina(xml.replace('FechaPago="2026-10-15" ', "")).error, /fecha de pago/);
  assert.match(leerNomina(xml.replace('TotalDeducciones="850.00"', 'TotalDeducciones="mucho"')).error, /deducciones/);
  assert.equal(leerNomina(xml.replace(/<cfdi:Complemento>[\s\S]*<\/cfdi:Complemento>/, "")), null);
});

const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
test("T24: el script 50 se puede ejecutar dos veces", { skip: PGlite ? false : "falta @electric-sql/pglite" }, async () => {
  const db = new PGlite();
  await db.exec(readFileSync(new URL("./aislamiento/supabase-simulado.sql", import.meta.url), "utf8"));
  const dir = new URL("../supabase/", import.meta.url);
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(new URL(f, dir), "utf8"));
  }
  await db.exec(readFileSync(new URL("50-nomina.sql", dir), "utf8"));
  assert.equal((await db.query("select count(*)::int as n from public.nomina")).rows[0].n, 0);
});
