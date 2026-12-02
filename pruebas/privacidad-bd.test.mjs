// L4. Consentimiento del aviso de privacidad y registro de solicitudes ARCO, contra la base
// (supabase/40-privacidad-y-arco.sql). Carga los scripts en un Postgres en memoria (PGlite), como la prueba de G1.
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
const D = { despacho: id(1), otro: id(2), admin: id(11), contador: id(12), auxiliar: id(13), adminOtro: id(14), cliente: id(21), clienteOtro: id(22) };

let db;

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
// Filas afectadas (o leídas), o el código de error de la base.
async function intentar(sql) {
  try {
    const r = await db.query(sql);
    return r.rows.length > 0 ? r.rows.length : (r.affectedRows ?? 0);
  } catch (e) {
    return e.code ?? "error";
  }
}
const una = async (sql) => (await db.query(sql)).rows[0];

async function preparar() {
  db = new PGlite();
  await db.exec(readFileSync(join(RAIZ, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  const dir = join(RAIZ, "supabase");
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [D.admin]);
  await db.exec(`
    insert into public.despacho (id, nombre, rfc) values ('${D.despacho}', 'Despacho', 'AAA010101AAA'), ('${D.otro}', 'Otro', 'BBB010101BBB');
    insert into auth.users (id) values ('${D.admin}'), ('${D.contador}'), ('${D.auxiliar}'), ('${D.adminOtro}');
    insert into public.usuario (id, despacho_id, nombre, correo, rol) values
      ('${D.admin}', '${D.despacho}', 'Admin', 'a@x.mx', 'administrador'),
      ('${D.contador}', '${D.despacho}', 'Contador', 'c@x.mx', 'contador'),
      ('${D.auxiliar}', '${D.despacho}', 'Auxiliar', 'x@x.mx', 'auxiliar'),
      ('${D.adminOtro}', '${D.otro}', 'Admin de otro', 'o@x.mx', 'administrador');
    insert into public.clientes (id, despacho_id, razon_social, rfc) values
      ('${D.cliente}', '${D.despacho}', 'Cliente anterior', 'CLI010101AAA'), ('${D.clienteOtro}', '${D.otro}', 'Cliente de otro', 'OTR010101AAA');
  `);
  await db.query("select set_config('request.jwt.claim.sub', '', false)");
}

test("L4: al crear el cliente se guarda qué versión del aviso aceptó, cuándo y quién lo registró", { skip: omitir }, async () => {
  await preparar();
  // Como lo hace el formulario: solo manda la versión. Intenta además inventar la fecha y la persona.
  const creado = await como(D.contador, "authenticated", () => intentar(`
    insert into public.clientes (razon_social, rfc, aviso_version, aviso_aceptado_en, aviso_aceptado_por)
    values ('Cliente nuevo', 'NUE010101AAA', '2026-12-borrador-1', '2020-01-01', '${D.admin}')`));
  assert.equal(creado, 1);
  const fila = await una(`select aviso_version, aviso_aceptado_en, aviso_aceptado_por from public.clientes where rfc = 'NUE010101AAA'`);
  assert.equal(fila.aviso_version, "2026-12-borrador-1");
  assert.equal(fila.aviso_aceptado_por, D.contador, "queda quien está en sesión, no quien se mande");
  assert.ok(Math.abs(new Date(fila.aviso_aceptado_en).getTime() - Date.now()) < 60_000, "la fecha la pone la base");
});

test("L4: un cliente sin aceptación no tiene fecha ni persona; editar otros datos no cambia la aceptación", { skip: omitir }, async () => {
  const anterior = await una(`select aviso_version, aviso_aceptado_en, aviso_aceptado_por from public.clientes where id = '${D.cliente}'`);
  assert.deepEqual(anterior, { aviso_version: null, aviso_aceptado_en: null, aviso_aceptado_por: null });
  // No se puede fingir una aceptación sin versión.
  await como(D.contador, "authenticated", () => intentar(`update public.clientes set aviso_aceptado_en = now(), aviso_aceptado_por = '${D.admin}' where id = '${D.cliente}'`));
  assert.deepEqual(await una(`select aviso_aceptado_en, aviso_aceptado_por from public.clientes where id = '${D.cliente}'`), { aviso_aceptado_en: null, aviso_aceptado_por: null });

  const antes = await una(`select aviso_aceptado_en, aviso_aceptado_por from public.clientes where rfc = 'NUE010101AAA'`);
  await como(D.admin, "authenticated", () => intentar(`update public.clientes set razon_social = 'Cliente nuevo, S.A.', aviso_aceptado_en = '2020-01-01' where rfc = 'NUE010101AAA'`));
  assert.deepEqual(await una(`select aviso_aceptado_en, aviso_aceptado_por from public.clientes where rfc = 'NUE010101AAA'`), antes);

  // Aceptar una versión nueva sí cambia quién y cuándo.
  await como(D.admin, "authenticated", () => intentar(`update public.clientes set aviso_version = '2027-01' where rfc = 'NUE010101AAA'`));
  const nueva = await una(`select aviso_version, aviso_aceptado_por from public.clientes where rfc = 'NUE010101AAA'`);
  assert.deepEqual(nueva, { aviso_version: "2027-01", aviso_aceptado_por: D.admin });
});

const alta = (extra = "") => `insert into public.solicitud_arco (titular, tipo, descripcion, recibida_el, fecha_limite${extra ? ", cliente_id" : ""})
  values ('Juana Pérez', 'acceso', 'Quiere copia de sus datos', '2026-12-01', '2026-12-30'${extra})`;

test("L4: solo el administrador registra y consulta las solicitudes ARCO, y solo las de su despacho", { skip: omitir }, async () => {
  assert.equal(await como(D.contador, "authenticated", () => intentar(alta())), "42501");
  assert.equal(await como(D.auxiliar, "authenticated", () => intentar(alta())), "42501");
  assert.equal(await como(null, "anon", () => intentar(alta())), "42501");
  assert.equal(await como(D.admin, "authenticated", () => intentar(alta(`, '${D.clienteOtro}'`))), "42501", "con un cliente de otro despacho");
  assert.equal(await como(D.admin, "authenticated", () => intentar(alta(`, '${D.cliente}'`))), 1);

  const fila = await una("select despacho_id, registrada_por, estado from public.solicitud_arco");
  assert.deepEqual(fila, { despacho_id: D.despacho, registrada_por: D.admin, estado: "recibida" });

  const leer = "select 1 from public.solicitud_arco";
  assert.equal(await como(D.admin, "authenticated", () => intentar(leer)), 1);
  for (const [usuario, rol] of [[D.contador, "authenticated"], [D.auxiliar, "authenticated"], [D.adminOtro, "authenticated"], [null, "anon"]]) {
    assert.equal(await como(usuario, rol, () => intentar(leer)), 0, `${usuario ?? "sin sesión"} ve solicitudes`);
    assert.equal(await como(usuario, rol, () => intentar(`update public.solicitud_arco set estado = 'en_proceso'`)), 0);
  }
});

test("L4: la solicitud se resuelve con resolución y fecha; resuelta ya no cambia ni se borra", { skip: omitir }, async () => {
  const comoAdmin = (sql) => como(D.admin, "authenticated", () => intentar(sql));
  assert.equal(await comoAdmin(`update public.solicitud_arco set estado = 'en_proceso'`), 1);
  // La fecha de recepción, la fecha límite y el tipo no se cambian después.
  await comoAdmin(`update public.solicitud_arco set fecha_limite = '2027-06-01', recibida_el = '2026-12-15', tipo = 'oposicion'`);
  assert.deepEqual(
    await una("select recibida_el::text, fecha_limite::text, tipo from public.solicitud_arco"),
    { recibida_el: "2026-12-01", fecha_limite: "2026-12-30", tipo: "acceso" },
  );
  assert.equal(await comoAdmin(`update public.solicitud_arco set estado = 'procedente'`), "23514", "resolver sin resolución ni fecha");
  assert.equal(await comoAdmin(`update public.solicitud_arco set estado = 'procedente', resolucion = 'Se entregó copia de sus datos', respondida_el = '2026-12-10'`), 1);
  assert.equal(await comoAdmin(`update public.solicitud_arco set resolucion = 'Otra cosa'`), "AR001");
  assert.equal(await comoAdmin(`delete from public.solicitud_arco`), "42501");
  assert.equal((await una("select count(*)::int n from public.solicitud_arco")).n, 1);
});
