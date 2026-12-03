// B-20 (CL-13 y CL-14): emisores conocidos y régimen fiscal del cliente.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { porcentajeDeducible } from "../src/lib/clasificacion/deducible.ts";

test("B-20: sueldos y salarios o sin obligaciones no deducen; RESICO y sin capturar no cambian", () => {
  const base = { categoria: "Seguros" };
  for (const regimen of ["605", "616"]) assert.equal(porcentajeDeducible({ ...base, regimen }).porcentaje, 0);
  for (const regimen of ["601", "626", null, undefined]) assert.equal(porcentajeDeducible({ ...base, regimen }).porcentaje, 100);
  assert.equal(porcentajeDeducible({ ...base, regimen: "605", marca: true }).porcentaje, 100);
});

const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const omitir = PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)";

test("B-20: el script 67 se puede repetir y no precarga ningún emisor", { skip: omitir }, async () => {
  const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
  const dir = join(raiz, "supabase");
  const db = new PGlite();
  await db.exec(readFileSync(join(raiz, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.exec(readFileSync(join(dir, "67-emisores-conocidos-y-regimen.sql"), "utf8"));
  assert.equal((await db.query("select count(*)::int as n from public.emisor_conocido")).rows[0].n, 0);
});
