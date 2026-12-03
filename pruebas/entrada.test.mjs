// T4 (RN-03): a qué cliente se puede asignar un archivo sin cliente, y el script 45.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { motivoNoAsignar } from "../src/lib/entrada.ts";
import { describirDetalle } from "../src/lib/bitacora-texto.ts";

test("T4: una factura va al cliente que es su emisor o su receptor", () => {
  assert.equal(motivoNoAsignar("aaa010101aaa", ["AAA010101AAA", "BBB010101BBB"]), null);
  assert.equal(motivoNoAsignar("BBB010101BBB", ["AAA010101AAA", "bbb010101bbb"]), null);
  assert.match(motivoNoAsignar("CCC010101CCC", ["AAA010101AAA", "BBB010101BBB"]), /no es el emisor.*ni el receptor/);
});

test("T4: un documento sin factura no se asigna si solo trae otros RFC", () => {
  assert.match(motivoNoAsignar("CCC010101CCC", null, ["AAA010101AAA"]), /no aparece en el documento/);
  assert.equal(motivoNoAsignar("AAA010101AAA", null, ["AAA010101AAA"]), null);
  assert.equal(motivoNoAsignar("AAA010101AAA", null, []), null); // ilegible: decide la persona
});

test("T4: asignar y descartar se leen en la bitácora", () => {
  assert.match(describirDetalle("asigno_archivo", { archivo: "a.xml", resultado: "Leído" }), /a\.xml.*Leído/);
  assert.equal(describirDetalle("descarto_archivo", { archivo: "a.xml", motivo: "No es nuestro" }), "a.xml · Motivo: No es nuestro");
});

const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const omitir = PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)";

test("T4: el script 45 se puede correr dos veces y la sesión no puede marcar un descarte por su cuenta", { skip: omitir }, async () => {
  const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
  const db = new PGlite();
  await db.exec(readFileSync(join(raiz, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  const dir = join(raiz, "supabase");
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.exec(readFileSync(join(dir, "45-archivos-sin-cliente.sql"), "utf8"));
  const c = await db.query("select count(*)::int n from information_schema.columns where table_name = 'archivo' and column_name in ('descartado_en','descartado_por','motivo_descarte')");
  assert.equal(c.rows[0].n, 3);
  const p = await db.query("select has_column_privilege('authenticated', 'public.archivo', 'descartado_en', 'update') as puede");
  assert.equal(p.rows[0].puede, false);
});
