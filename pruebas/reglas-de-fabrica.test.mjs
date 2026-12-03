// B-18 (CL-11): las reglas de fábrica en la base son las mismas que las del código.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { clasificarConcepto } from "../src/lib/clasificacion/motor.ts";
import { PREFIJOS } from "../src/lib/clasificacion/prefijos.ts";
import { REGLAS_BASE } from "../src/lib/reglas-base-claves.ts";

test("B-18: apagar un prefijo deja que gane el más corto", () => {
  const concepto = { clave: "14121500", relacion: "recibida" };
  assert.equal(clasificarConcepto(concepto).categoria, "Compras de mercancía o insumos");
  const tabla = { ...PREFIJOS };
  delete tabla["1412"];
  assert.equal(clasificarConcepto({ ...concepto, reglas: { concepto: [], palabra: [], prefijos: {}, tabla } }).categoria, "Gastos de oficina y papelería");
});

const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const omitir = PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)";

test("B-18: el script 69 coincide con las tablas del código y se puede repetir sin perder lo apagado", { skip: omitir }, async () => {
  const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
  const dir = join(raiz, "supabase");
  const db = new PGlite();
  await db.exec(readFileSync(join(raiz, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.exec("insert into public.despacho (id, nombre, rfc) values ('00000000-0000-0000-0000-000000000001', 'A', 'AAA010101AAA')");
  await db.exec("insert into public.regla_base_apagada (despacho_id, regla_id) select '00000000-0000-0000-0000-000000000001', min(id) from public.regla_base");
  await db.exec(readFileSync(join(dir, "69-reglas-de-fabrica.sql"), "utf8"));
  const tabla = async (tipo) => Object.fromEntries(
    (await db.query("select patron, categoria from public.regla_base where tipo = $1", [tipo])).rows.map((r) => [r.patron, r.categoria]));
  assert.deepEqual(await tabla("clave"), REGLAS_BASE);
  assert.deepEqual(await tabla("prefijo"), PREFIJOS);
  assert.equal((await db.query("select count(*)::int as n from public.regla_base_apagada")).rows[0].n, 1);
});
