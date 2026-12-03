// T16 (RF-29): borrar categorías (supabase/49-editar-y-eliminar-categorias.sql).
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const omitir = PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)";

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const A = { despacho: id(1), admin: id(11), contador: id(12), auxiliar: id(13), cliente: id(21) };
const B = { despacho: id(2), admin: id(111) };

let db;

async function preparar() {
  db = new PGlite();
  await db.exec(readFileSync(join(RAIZ, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  const dir = join(RAIZ, "supabase");
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  // Los scripts se pueden volver a ejecutar sin problema.
  for (const f of ["49-editar-y-eliminar-categorias.sql"]) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.exec(`
    insert into public.despacho (id, nombre, rfc) values ('${A.despacho}', 'Despacho A', 'AAA010101AAA'), ('${B.despacho}', 'Despacho B', 'BBB010101BBB');
    insert into auth.users (id) values ('${A.admin}'), ('${A.contador}'), ('${A.auxiliar}'), ('${B.admin}');
    insert into public.usuario (id, despacho_id, nombre, correo, rol) values
      ('${A.admin}', '${A.despacho}', 'Admin A', 'a@a.mx', 'administrador'),
      ('${A.contador}', '${A.despacho}', 'Contador A', 'c@a.mx', 'contador'),
      ('${A.auxiliar}', '${A.despacho}', 'Auxiliar A', 'x@a.mx', 'auxiliar'),
      ('${B.admin}', '${B.despacho}', 'Admin B', 'a@b.mx', 'administrador');
    insert into public.clientes (id, despacho_id, razon_social, rfc, creado_por) values ('${A.cliente}', '${A.despacho}', 'Cliente A', 'CLI010101AA1', '${A.admin}');
  `);
}

async function como(usuario, fn) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [usuario ?? ""]);
  await db.exec(`set role ${usuario ? "authenticated" : "anon"}`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
  }
}
const filas = async (sql, parametros) => (await db.query(sql, parametros)).rows;
const nueva = async (nombre) => (await filas(
  "insert into public.categoria (despacho_id, nombre) values ($1, $2) returning id", [A.despacho, nombre]))[0].id;

test("T16: una categoría sin uso se borra; una en uso pide destino; el auxiliar no puede", { skip: omitir }, async () => {
  await preparar();
  const libre = await nueva("Libre");
  const usada = await nueva("Usada");
  const destino = await nueva("Destino");
  await db.query("insert into public.regla_emisor (despacho_id, rfc, categoria_id) values ($1, 'AAA010101AAA', $2)", [A.despacho, usada]);
  await assert.rejects(como(A.auxiliar, () => db.query("select public.eliminar_categoria($1)", [libre])), { code: "CA001" });
  await assert.rejects(como(B.admin, () => db.query("select public.eliminar_categoria($1)", [libre])), { code: "CA002" });
  await como(A.contador, () => db.query("select public.eliminar_categoria($1)", [libre]));
  await assert.rejects(como(A.contador, () => db.query("select public.eliminar_categoria($1)", [usada])), { code: "CA004" });
  await como(A.contador, () => db.query("select public.eliminar_categoria($1, $2)", [usada, destino]));
  assert.equal((await filas("select categoria_id from public.regla_emisor"))[0].categoria_id, destino);
  assert.equal((await filas("select 1 from public.categoria where id in ($1, $2)", [libre, usada])).length, 0);
});
