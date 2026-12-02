// J2. Tablas del correo entrante (supabase/42-correo-entrante.sql) en un Postgres en memoria (PGlite), como la prueba
// de G1: quién ve la dirección y los correos de un cliente, la llave que evita duplicar un mensaje, el borrado con el
// cliente, el origen "correo" de los archivos y la bitácora sin usuario.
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
const A = { despacho: id(1), admin: id(11), contador: id(12), auxiliar: id(13), cliente: id(21), sinAsignar: id(22), rfc: "AAA010101AAA" };
const B = { despacho: id(2), admin: id(111), contador: id(112), auxiliar: id(113), cliente: id(121), rfc: "BBB010101BBB" };

let db;

async function preparar() {
  db = new PGlite();
  await db.exec(readFileSync(join(RAIZ, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  const dir = join(RAIZ, "supabase");
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  for (const d of [A, B]) {
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [d.admin]);
    await db.exec(`
      insert into public.despacho (id, nombre, rfc) values ('${d.despacho}', 'Despacho ${d.rfc}', '${d.rfc}');
      insert into auth.users (id) values ('${d.admin}'), ('${d.contador}'), ('${d.auxiliar}');
      insert into public.usuario (id, despacho_id, nombre, correo, rol) values
        ('${d.admin}', '${d.despacho}', 'Admin', 'admin@${d.rfc}.mx', 'administrador'),
        ('${d.contador}', '${d.despacho}', 'Contador', 'contador@${d.rfc}.mx', 'contador'),
        ('${d.auxiliar}', '${d.despacho}', 'Auxiliar', 'auxiliar@${d.rfc}.mx', 'auxiliar');
      insert into public.clientes (id, despacho_id, razon_social, rfc) values ('${d.cliente}', '${d.despacho}', 'Cliente ${d.rfc}', '${d.rfc}');
    `);
  }
  // H1 (script 33): contadores y auxiliares atienden a los clientes de arriba; el cliente "sin asignar", a nadie.
  await db.exec(`
    insert into public.usuario_cliente (usuario_id, cliente_id)
      select u.id, c.id from public.usuario u join public.clientes c on c.despacho_id = u.despacho_id
      where u.rol in ('contador', 'auxiliar') on conflict do nothing;
    insert into public.clientes (id, despacho_id, razon_social, rfc) values ('${A.sinAsignar}', '${A.despacho}', 'Sin asignar', 'CCC010101CCC');
  `);
  await db.query("select set_config('request.jwt.claim.sub', '', false)");
  // Lo que escribe el servidor (clave de servicio): alias de cada cliente y un correo recibido.
  await comoServidor(() => db.exec(`
    insert into public.correo_cliente (cliente_id, alias) values
      ('${A.cliente}', 'aaaaaaaaaaaaaaaa'), ('${A.sinAsignar}', 'cccccccccccccccc'), ('${B.cliente}', 'bbbbbbbbbbbbbbbb');
    insert into public.correo_recibido (cliente_id, mensaje_id, remitente, asunto, estado, adjuntos) values
      ('${A.cliente}', 'm1@x', 'proveedor@x.mx', 'Factura', 'recibido', '[{"nombre": "f.xml", "texto": "Leído", "bien": true}]'),
      ('${A.sinAsignar}', 'm1@x', 'proveedor@x.mx', 'Factura', 'rechazado', '[]'),
      ('${B.cliente}', 'm1@x', 'proveedor@x.mx', 'Factura', 'recibido', '[]');
  `));
}

async function como(usuario, rol, fn) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [usuario ?? ""]);
  await db.exec(`set role ${rol}`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
  }
}
const comoServidor = (fn) => como(null, "service_role", fn);
const comoUsuario = (usuario, fn) => como(usuario, usuario ? "authenticated" : "anon", fn);

// Intenta una sentencia: filas que devolvió o afectó, o "error" si la base la rechazó.
async function intentar(sql) {
  try {
    const r = await db.query(sql);
    return r.rows.length > 0 ? r.rows.length : (r.affectedRows ?? 0);
  } catch (e) {
    return `error ${e.code ?? ""}`.trim();
  }
}
const esError = (r) => String(r).startsWith("error");

test("J2: el alias de la dirección no lo lee ni lo cambia ningún usuario; solo el servidor", { skip: omitir }, async () => {
  await preparar();
  for (const usuario of [A.admin, A.contador, A.auxiliar, B.admin, null]) {
    for (const sql of [
      "select alias from public.correo_cliente",
      `insert into public.correo_cliente (cliente_id, alias) values ('${A.cliente}', 'dddddddddddddddd') on conflict (cliente_id) do update set alias = excluded.alias`,
      "update public.correo_cliente set alias = 'eeeeeeeeeeeeeeee'",
      "delete from public.correo_cliente",
    ]) {
      const r = await comoUsuario(usuario, () => intentar(sql));
      assert.ok(r === 0 || esError(r), `${usuario ?? "sin sesión"}: ${sql} → ${r}`);
    }
  }
  const alias = await comoServidor(() => db.query("select alias from public.correo_cliente order by alias"));
  assert.deepEqual(alias.rows.map((x) => x.alias), ["aaaaaaaaaaaaaaaa", "bbbbbbbbbbbbbbbb", "cccccccccccccccc"]);
  // Un alias no se repite entre clientes, y debe tener forma de alias.
  assert.equal(await comoServidor(() => intentar(`update public.correo_cliente set alias = 'bbbbbbbbbbbbbbbb' where cliente_id = '${A.cliente}'`)), "error 23505");
  assert.equal(await comoServidor(() => intentar(`update public.correo_cliente set alias = 'X' where cliente_id = '${A.cliente}'`)), "error 23514");
});

test("J2: los correos de un cliente los ven el administrador y el contador que lo atiende; nadie más", { skip: omitir }, async () => {
  const ve = async (usuario) =>
    (await comoUsuario(usuario, () => db.query("select cliente_id from public.correo_recibido order by cliente_id"))).rows.map((x) => x.cliente_id);
  assert.deepEqual(await ve(A.admin), [A.cliente, A.sinAsignar], "el administrador ve los de todo su despacho");
  assert.deepEqual(await ve(A.contador), [A.cliente], "el contador, solo los de sus clientes asignados");
  assert.deepEqual(await ve(A.auxiliar), [], "el auxiliar no ve correos, igual que no ve la dirección");
  assert.deepEqual(await ve(B.contador), [B.cliente]);
  assert.ok(esError(await comoUsuario(null, () => intentar("select 1 from public.correo_recibido"))), "sin sesión, nada");
  // Nadie escribe desde su sesión: el registro lo lleva el servidor.
  for (const usuario of [A.admin, A.contador, A.auxiliar]) {
    for (const sql of [
      `insert into public.correo_recibido (cliente_id, mensaje_id) values ('${A.cliente}', 'falso')`,
      "update public.correo_recibido set estado = 'recibido', motivo = null",
      "delete from public.correo_recibido",
    ]) {
      const r = await comoUsuario(usuario, () => intentar(sql));
      assert.ok(r === 0 || esError(r), `${usuario}: ${sql} → ${r}`);
    }
  }
  assert.equal((await db.query("select count(*)::int n from public.correo_recibido")).rows[0].n, 3);
});

test("J2: el mismo mensaje no se registra dos veces para un cliente (un reintento del proveedor no duplica)", { skip: omitir }, async () => {
  const insertar = (cliente, mensaje) =>
    comoServidor(() => intentar(`insert into public.correo_recibido (cliente_id, mensaje_id) values ('${cliente}', '${mensaje}')`));
  assert.equal(await insertar(A.cliente, "m1@x"), "error 23505");
  assert.equal(await insertar(A.cliente, "m2@x"), 1, "otro mensaje sí entra");
  // Un registro nuevo empieza en "procesando"; el estado solo admite los valores previstos.
  const nuevo = await db.query(`select estado, adjuntos from public.correo_recibido where cliente_id = '${A.cliente}' and mensaje_id = 'm2@x'`);
  assert.deepEqual(nuevo.rows[0], { estado: "procesando", adjuntos: [] });
  assert.equal(await comoServidor(() => intentar("update public.correo_recibido set estado = 'otro' where mensaje_id = 'm2@x'")), "error 23514");
});

test("J2: un archivo puede tener origen 'correo' y se conservan los orígenes anteriores", { skip: omitir }, async () => {
  const archivo = (origen, n) => comoServidor(() => intentar(
    `insert into public.archivo (cliente_id, tipo, huella_sha256, ruta_original, origen)
     values ('${A.cliente}', 'xml', '${String(n).repeat(64)}', '${A.cliente}/${n}/f.xml', '${origen}')`));
  assert.equal(await archivo("correo", 1), 1);
  assert.equal(await archivo("enlace", 2), 1);
  assert.equal(await archivo("entrada", 3), 1);
  assert.equal(await archivo("manual", 4), 1);
  assert.equal(await archivo("inventado", 5), "error 23514");
});

test("J2: la bitácora acepta lo recibido por correo sin usuario, solo del servidor, y lo ve el administrador del despacho", { skip: omitir }, async () => {
  const detalle = `'{"archivo": "f.xml", "origen": "correo", "remitente": "proveedor@x.mx"}'`;
  assert.equal(await comoServidor(() => intentar(
    `insert into public.bitacora (accion, detalle, despacho_id) values ('subio', ${detalle}, '${A.despacho}')`)), 1);
  // Sin despacho, o con otro origen, el registro sin usuario se rechaza.
  assert.equal(await comoServidor(() => intentar(`insert into public.bitacora (accion, detalle) values ('subio', ${detalle})`)), "error BT002");
  assert.equal(await comoServidor(() => intentar(
    `insert into public.bitacora (accion, detalle, despacho_id) values ('subio', '{"origen": "otro"}', '${A.despacho}')`)), "error BT002");
  // Con sesión, el autor lo sigue poniendo la base: nadie escribe "sin usuario" desde su cuenta.
  await comoUsuario(A.auxiliar, () => intentar(`insert into public.bitacora (usuario_id, accion, detalle) values (null, 'subio', ${detalle})`));
  const sinUsuario = await db.query("select despacho_id, detalle ->> 'remitente' as remitente from public.bitacora where usuario_id is null");
  assert.deepEqual(sinUsuario.rows, [{ despacho_id: A.despacho, remitente: "proveedor@x.mx" }]);
  const ve = async (usuario) =>
    (await comoUsuario(usuario, () => db.query("select 1 from public.bitacora where usuario_id is null and detalle ->> 'origen' = 'correo'"))).rows.length;
  assert.equal(await ve(A.admin), 1);
  assert.equal(await ve(A.contador), 0, "la bitácora solo la consulta el administrador");
  assert.equal(await ve(B.admin), 0, "y solo la de su despacho");
});

test("J2: al borrar un cliente se borran su dirección y sus correos", { skip: omitir }, async () => {
  await db.exec(`delete from public.clientes where id = '${A.sinAsignar}'`);
  const quedan = await db.query(`
    select (select count(*)::int from public.correo_cliente where cliente_id = '${A.sinAsignar}') as alias,
           (select count(*)::int from public.correo_recibido where cliente_id = '${A.sinAsignar}') as correos,
           (select count(*)::int from public.correo_cliente) as otros`);
  assert.deepEqual(quedan.rows[0], { alias: 0, correos: 0, otros: 2 });
});

test("J2: el script 42 se puede ejecutar de nuevo sin cambiar nada", { skip: omitir }, async () => {
  const antes = await db.query("select count(*)::int n from public.correo_recibido");
  await db.exec(readFileSync(join(RAIZ, "supabase", "42-correo-entrante.sql"), "utf8"));
  assert.deepEqual((await db.query("select count(*)::int n from public.correo_recibido")).rows, antes.rows);
  const regla = await db.query(`select pg_get_constraintdef(oid) as def from pg_constraint where conname = 'archivo_origen_check'`);
  for (const origen of ["manual", "enlace", "entrada", "correo"]) assert.ok(regla.rows[0].def.includes(`'${origen}'`), origen);
});
