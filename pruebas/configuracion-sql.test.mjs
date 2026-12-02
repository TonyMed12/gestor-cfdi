// F3, I2 e I3 en la base: scripts 36 (lista 69-B), 37 (configuración del despacho) y 38 (acciones de bitácora).
// Carga los scripts de supabase/ en un Postgres en memoria (PGlite), como la prueba de G1, y prueba con cada rol
// y con dos despachos: quién lee, quién cambia y que un despacho no toca lo del otro.
// Requiere @electric-sql/pglite (dependencia de desarrollo). Si no está instalado, estas pruebas se omiten.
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
const FILAS = [
  { rfc: "aaa010101aa1", nombre: "UNO SA DE CV", situacion: "Presunto" },
  { rfc: "BBB010101BB2", nombre: "DOS SC", situacion: "Definitivo" },
  { rfc: "BBB010101BB2", nombre: "DOS SC", situacion: "Definitivo" }, // repetida
  { rfc: "XXXXXXXXXXXX", nombre: "Información suprimida", situacion: "Presunto" }, // 12 caracteres: la base no valida el formato
  { rfc: "corto", nombre: "Sin RFC", situacion: "Presunto" },
];

let db;

async function preparar() {
  db = new PGlite();
  await db.exec(readFileSync(join(RAIZ, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  const dir = join(RAIZ, "supabase");
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  // Los scripts se pueden volver a ejecutar sin problema.
  for (const f of ["36-lista-69b.sql", "37-configuracion-despacho.sql", "38-aviso-al-cliente.sql"]) {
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
const intentar = async (sql, parametros) => {
  try {
    const r = await db.query(sql, parametros);
    return r.rows.length > 0 ? r.rows.length : (r.affectedRows ?? 0);
  } catch (e) {
    return `error ${e.code ?? ""}`.trim();
  }
};
const importar = (fecha, lista) => db.query("select public.reemplazar_lista_69b($1::date, $2::jsonb) as n", [fecha, JSON.stringify(lista)]);

test("F3: el administrador importa la lista 69-B; queda con RFC en mayúsculas, sin repetidos y con la fecha de la lista", { skip: omitir }, async () => {
  await preparar();
  const r = await como(A.admin, () => importar("2025-12-31", FILAS));
  assert.equal(r.rows[0].n, 3);
  const guardadas = await como(A.admin, () => filas("select rfc, nombre, situacion, fecha_lista::text as fecha from public.lista_69b order by rfc"));
  assert.deepEqual(guardadas, [
    { rfc: "AAA010101AA1", nombre: "UNO SA DE CV", situacion: "Presunto", fecha: "2025-12-31" },
    { rfc: "BBB010101BB2", nombre: "DOS SC", situacion: "Definitivo", fecha: "2025-12-31" },
    { rfc: "XXXXXXXXXXXX", nombre: "Información suprimida", situacion: "Presunto", fecha: "2025-12-31" },
  ]);
});

test("F3: importar de nuevo reemplaza la lista completa (y si falla, no se pierde la anterior)", { skip: omitir }, async () => {
  await como(A.admin, () => importar("2026-01-31", [{ rfc: "CCC010101CC3", nombre: "TRES", situacion: "Desvirtuado" }]));
  assert.deepEqual(await como(A.admin, () => filas("select rfc, fecha_lista::text as fecha from public.lista_69b")), [{ rfc: "CCC010101CC3", fecha: "2026-01-31" }]);
  // Lista vacía o sin fecha: error, y la lista anterior sigue ahí.
  assert.equal(await como(A.admin, () => intentar("select public.reemplazar_lista_69b('2026-02-28'::date, '[]'::jsonb)")), "error LB002");
  assert.equal(await como(A.admin, () => intentar("select public.reemplazar_lista_69b(null::date, '[{\"rfc\":\"CCC010101CC3\"}]'::jsonb)")), "error LB002");
  assert.equal((await como(A.admin, () => filas("select 1 from public.lista_69b"))).length, 1);
});

test("F3: el contador y el auxiliar consultan la lista (para el aviso en la factura) pero no la cambian", { skip: omitir }, async () => {
  for (const usuario of [A.contador, A.auxiliar]) {
    assert.equal((await como(usuario, () => filas("select situacion from public.lista_69b where rfc = 'CCC010101CC3'"))).length, 1);
    assert.equal(await como(usuario, () => intentar("select public.reemplazar_lista_69b('2026-03-31'::date, '[{\"rfc\":\"DDD010101DD4\"}]'::jsonb)")), "error LB001");
    assert.match(String(await como(usuario, () => intentar(`insert into public.lista_69b (despacho_id, rfc, nombre, situacion, fecha_lista) values ('${A.despacho}', 'DDD010101DD4', 'X', 'Presunto', now())`))), /^error/);
    assert.equal(await como(usuario, () => intentar("update public.lista_69b set situacion = 'Desvirtuado'")), 0);
    assert.equal(await como(usuario, () => intentar("delete from public.lista_69b")), 0);
  }
  assert.match(String(await como(null, () => intentar("select public.reemplazar_lista_69b('2026-03-31'::date, '[{\"rfc\":\"DDD010101DD4\"}]'::jsonb)"))), /^error/);
  assert.equal((await como(A.admin, () => filas("select 1 from public.lista_69b"))).length, 1);
});

test("F3: cada despacho tiene su lista: la de A no se ve ni se toca desde B, e importar en B no cambia la de A", { skip: omitir }, async () => {
  assert.equal(await como(B.admin, () => intentar("select 1 from public.lista_69b")), 0);
  await como(B.admin, () => importar("2025-06-30", [{ rfc: "CCC010101CC3", nombre: "TRES", situacion: "Presunto" }]));
  assert.equal(await como(B.admin, () => intentar("delete from public.lista_69b where rfc = 'CCC010101CC3'")), 1); // solo la suya
  assert.match(String(await como(B.admin, () => intentar(`insert into public.lista_69b (despacho_id, rfc, nombre, situacion, fecha_lista) values ('${A.despacho}', 'EEE010101EE5', 'X', 'Presunto', now())`))), /^error/);
  assert.deepEqual(await como(A.contador, () => filas("select situacion, fecha_lista::text as fecha from public.lista_69b where rfc = 'CCC010101CC3'")), [{ situacion: "Desvirtuado", fecha: "2026-01-31" }]);
  assert.equal(await como(null, () => intentar("select 1 from public.lista_69b")), 0);
});

test("I3: sin configuración guardada no hay fila (la aplicación usa $2,000.00); el administrador la crea y la cambia", { skip: omitir }, async () => {
  assert.equal(await como(A.contador, () => intentar("select 1 from public.configuracion_despacho")), 0);
  const guardar = (limite) => db.query(
    `insert into public.configuracion_despacho (despacho_id, limite_efectivo) values ('${A.despacho}', $1)
     on conflict (despacho_id) do update set limite_efectivo = excluded.limite_efectivo returning limite_efectivo::float as limite`, [limite]);
  assert.equal((await como(A.admin, () => guardar(3500))).rows[0].limite, 3500);
  assert.equal((await como(A.admin, () => guardar(1500.5))).rows[0].limite, 1500.5);
  // Todo el personal lo lee (la bandeja lo necesita); la base anota quién lo cambió.
  for (const usuario of [A.admin, A.contador, A.auxiliar]) {
    assert.deepEqual(await como(usuario, () => filas("select limite_efectivo::float as limite, actualizado_por from public.configuracion_despacho")), [{ limite: 1500.5, actualizado_por: A.admin }]);
  }
  assert.match(String(await como(A.admin, () => intentar("update public.configuracion_despacho set limite_efectivo = 0"))), /^error/, "el límite debe ser mayor que cero");
});

test("I3: el contador y el auxiliar no cambian el límite, y otro despacho no lo ve ni lo toca", { skip: omitir }, async () => {
  for (const usuario of [A.contador, A.auxiliar, B.admin, null]) {
    assert.equal(await como(usuario, () => intentar("update public.configuracion_despacho set limite_efectivo = 9")), 0);
    assert.match(String(await como(usuario, () => intentar(`insert into public.configuracion_despacho (despacho_id, limite_efectivo) values ('${A.despacho}', 9) on conflict (despacho_id) do update set limite_efectivo = 9`))), /^error/);
    assert.equal(await como(usuario, () => intentar("delete from public.configuracion_despacho")), 0);
  }
  assert.equal(await como(B.admin, () => intentar("select 1 from public.configuracion_despacho")), 0);
  assert.equal(await como(null, () => intentar("select 1 from public.configuracion_despacho")), 0);
  assert.equal((await db.query("select limite_efectivo::float as l from public.configuracion_despacho")).rows[0].l, 1500.5);
});

test("I2 e I3: la bitácora acepta las acciones nuevas (aviso al cliente y cambio de configuración)", { skip: omitir }, async () => {
  const aviso = JSON.stringify({ cliente_id: A.cliente, medio: "whatsapp", faltantes: 2, ilegibles: 1 });
  assert.equal(await como(A.contador, () => intentar("insert into public.bitacora (accion, detalle) values ('aviso_cliente', $1::jsonb)", [aviso])), 1);
  assert.equal(await como(A.admin, () => intentar(`insert into public.bitacora (accion, detalle) values ('configuro', '{"tipo": "limite_efectivo", "limite": 1500.5, "anterior": 2000}')`)), 1);
  const vistas = await como(A.admin, () => filas("select accion::text as accion, usuario_id, detalle ->> 'medio' as medio from public.bitacora order by ocurrido_en, accion"));
  assert.deepEqual(vistas.find((v) => v.accion === "aviso_cliente"), { accion: "aviso_cliente", usuario_id: A.contador, medio: "whatsapp" });
  assert.ok(vistas.some((v) => v.accion === "configuro" && v.usuario_id === A.admin));
  // Sigue siendo inmutable (G5) y sigue sin verla quien no es administrador.
  assert.match(String(await como(A.admin, () => intentar("delete from public.bitacora where accion = 'aviso_cliente'"))), /^error|^0$/);
  assert.equal(await como(A.contador, () => intentar("select 1 from public.bitacora")), 0);
  await db.close();
});
