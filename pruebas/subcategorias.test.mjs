// B-17 (CL-10): subcategorías.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { enArbol } from "../src/lib/categorias-en-arbol.ts";

test("B-17: cada subcategoría queda debajo de la suya", () => {
  const lista = [
    { id: "h", nombre: "Aaa", grupo: "Z", padreId: "p" },
    { id: "p", nombre: "Papelería", grupo: "Operación" },
    { id: "o", nombre: "Seguros", grupo: "Finanzas" },
  ];
  assert.deepEqual(enArbol(lista).map((c) => c.id), ["o", "p", "h"]);
});

const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const omitir = PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)";

test("B-17: la subcategoría hereda grupo y porcentaje; no hay segundo nivel ni cruce de despachos", { skip: omitir }, async () => {
  const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
  const dir = join(raiz, "supabase");
  const db = new PGlite();
  await db.exec(readFileSync(join(raiz, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.exec(readFileSync(join(dir, "68-subcategorias.sql"), "utf8"));
  const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
  await db.exec(`insert into public.despacho (id, nombre, rfc) values ('${id(1)}', 'A', 'AAA010101AAA'), ('${id(2)}', 'B', 'BBB010101BBB')`);
  const crear = (n, despacho, padre, extra = "") => db.query(
    `insert into public.categoria (id, despacho_id, nombre, padre_id${extra && ", grupo, porcentaje_deducible"}) values ($1, $2, $3, $4${extra})`,
    [id(n), id(despacho), `Categoría ${n}`, padre && id(padre)]);
  await crear(10, 1, null, ", 'Alimentos', 8.5");
  await crear(11, 1, 10);
  const hija = (await db.query("select grupo, porcentaje_deducible::float as p from public.categoria where id = $1", [id(11)])).rows[0];
  assert.deepEqual(hija, { grupo: "Alimentos", p: 8.5 });
  await assert.rejects(crear(12, 1, 11)); // segundo nivel
  await assert.rejects(crear(13, 2, 10)); // otro despacho
  await assert.rejects(db.query("update public.categoria set padre_id = id where id = $1", [id(10)]));
});
