// H1 (asignar clientes a cada contador), G2 (verificación en dos pasos), G8 (rol cliente) y la constancia de G3,
// del lado de la base: scripts 33, 34 y 35 cargados con todos los demás en un Postgres en memoria (PGlite, como G1).
// Se entra como cada persona y se intenta leer y escribir. Lo que deciden las pantallas está en acceso.test.mjs.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const omitir = PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)";

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
// Despacho A: dos clientes (uno y dos). Despacho B: otro despacho, para los cruces.
const A = {
  despacho: id(1), admin: id(11), contador: id(12), auxiliar: id(13), contador2: id(14), portal: id(15), portal2: id(16),
  uno: id(21), dos: id(22), categoria: id(71), categoriaDeDos: id(72), clave: "01010101",
};
const B = { despacho: id(2), admin: id(111), contador: id(112), cliente: id(121) };
const datosDe = (c, n) => ({ archivo: id(300 + n), archivo2: id(310 + n), factura: id(400 + n), concepto: id(500 + n), cliente: c });
const UNO = datosDe(A.uno, 1);
const DOS = datosDe(A.dos, 2);

let db;

async function cargarScripts(hasta = 99) {
  await db.exec(readFileSync(join(RAIZ, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  const dir = join(RAIZ, "supabase");
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99") && Number(f.slice(0, 2)) <= hasta).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
}

async function preparar() {
  db = new PGlite();
  await cargarScripts();
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [A.admin]);
  await db.exec(`
    insert into public.cat_clave_prod_serv (clave, descripcion) values ('${A.clave}', 'Prueba') on conflict do nothing;
    insert into public.despacho (id, nombre, rfc) values ('${A.despacho}', 'Despacho A', 'AAA010101AAA'), ('${B.despacho}', 'Despacho B', 'BBB010101BBB');
    insert into auth.users (id) values ('${A.admin}'), ('${A.contador}'), ('${A.auxiliar}'), ('${A.contador2}'), ('${A.portal}'), ('${A.portal2}'), ('${B.admin}'), ('${B.contador}');
    insert into public.usuario (id, despacho_id, nombre, correo, rol) values
      ('${A.admin}', '${A.despacho}', 'Admin', 'a@a.mx', 'administrador'),
      ('${A.contador}', '${A.despacho}', 'Contador', 'c@a.mx', 'contador'),
      ('${A.auxiliar}', '${A.despacho}', 'Auxiliar', 'x@a.mx', 'auxiliar'),
      ('${A.contador2}', '${A.despacho}', 'Contador dos', 'c2@a.mx', 'contador'),
      ('${B.admin}', '${B.despacho}', 'Admin B', 'a@b.mx', 'administrador'),
      ('${B.contador}', '${B.despacho}', 'Contador B', 'c@b.mx', 'contador');
    insert into public.clientes (id, despacho_id, razon_social, rfc, creado_por) values
      ('${A.uno}', '${A.despacho}', 'Cliente Uno', 'UNO010101AAA', '${A.admin}'),
      ('${A.dos}', '${A.despacho}', 'Cliente Dos', 'DOS010101AAA', '${A.admin}'),
      ('${B.cliente}', '${B.despacho}', 'Cliente de B', 'BBB010101BBB', '${B.admin}');
    insert into public.usuario (id, despacho_id, nombre, correo, rol, cliente_id) values
      ('${A.portal}', '${A.despacho}', 'Persona de Uno', 'p1@a.mx', 'cliente', '${A.uno}'),
      ('${A.portal2}', '${A.despacho}', 'Persona de Dos', 'p2@a.mx', 'cliente', '${A.dos}');
    insert into public.categoria (id, despacho_id, nombre) values ('${A.categoria}', '${A.despacho}', 'Papelería');
    insert into public.categoria (id, despacho_id, cliente_id, nombre) values ('${A.categoriaDeDos}', '${A.despacho}', '${A.dos}', 'Propia de Dos');
  `);
  for (const d of [UNO, DOS]) {
    const rfc = d === UNO ? "UNO010101AAA" : "DOS010101AAA";
    await db.exec(`
      insert into public.archivo (id, cliente_id, tipo, huella_sha256, ruta_original, estado, motivo_error) values
        ('${d.archivo}', '${d.cliente}', 'xml', '${d.archivo.replace(/-/g, "").padEnd(64, "0")}', '${d.cliente}/${d.archivo}/factura.xml', 'clasificado', null),
        ('${d.archivo2}', '${d.cliente}', 'pdf', '${d.archivo2.replace(/-/g, "").padEnd(64, "0")}', '${d.cliente}/${d.archivo2}/escaneo.pdf', 'error', 'No se pudo abrir el archivo para leerlo');
      insert into public.factura (id, archivo_id, cliente_id, uuid_fiscal, tipo_comprobante, relacion, rfc_emisor, rfc_receptor,
        uso_cfdi, subtotal, total, emitido_en, timbrado_en)
        values ('${d.factura}', '${d.archivo}', '${d.cliente}', '${d.factura}', 'I', 'recibida', 'XAXX010101000', '${rfc}', 'G03', 100, 116, '2026-10-15T12:00:00Z', '2026-10-15T12:00:00Z');
      insert into public.concepto (id, factura_id, clave_prod_serv, descripcion, cantidad, importe, categoria_id)
        values ('${d.concepto}', '${d.factura}', '${A.clave}', 'Concepto', 1, 100, '${A.categoria}');
      insert into public.impuesto (concepto_id, tipo, impuesto, tasa, importe) values ('${d.concepto}', 'trasladado', 'IVA', 0.16, 16);
      insert into public.sugerencia (factura_id, modelo, version_modelo, confianza, categoria_sugerida, explicacion)
        values ('${d.factura}', 'm', '1', 90, 'Papelería', 'Nota interna');
      insert into public.regla (cliente_id, condicion, categoria_id) values ('${d.cliente}', '{}', '${A.categoria}');
      insert into public.archivo_historial (archivo_id, estado) values ('${d.archivo}', 'clasificado');
      insert into public.clasificacion_historial (concepto_id, categoria_anterior, categoria_nueva) values ('${d.concepto}', null, 'Papelería');
      insert into public.factura_relacion (factura_id, tipo_relacion, uuid_relacionado) values ('${d.factura}', '01', 'X');
      insert into public.bitacora (factura_id, accion, detalle) values ('${d.factura}', 'aprobo', '{}');
      insert into storage.objects (bucket_id, name) values ('facturas', '${d.cliente}/${d.archivo}/factura.xml');
      insert into public.archivo_rechazado (cliente_id, origen, nombre, tamano, huella_sha256, regla, motivo)
        values ('${d.cliente}', 'enlace', 'eicar.xml', 68, '${"e".repeat(64)}', 'eicar', 'Rechazado por seguridad');
    `);
  }
  await db.exec(`insert into public.archivo_rechazado (cliente_id, origen, nombre, tamano, huella_sha256, regla, motivo)
    values ('${B.cliente}', 'enlace', 'de-b.xml', 68, '${"e".repeat(64)}', 'eicar', 'Rechazado por seguridad')`);
  await db.query("select set_config('request.jwt.claim.sub', '', false)");
}

// Ejecuta como una persona con sesión. `aal`: nivel de la sesión ("aal1" = solo contraseña, "aal2" = con segundo paso).
async function como(usuario, fn, aal = "aal1") {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [usuario ?? ""]);
  await db.query("select set_config('request.jwt.claims', $1, false)", [usuario ? JSON.stringify({ sub: usuario, aal }) : ""]);
  await db.exec(`set role ${usuario ? "authenticated" : "anon"}`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
    await db.query("select set_config('request.jwt.claims', '', false)");
  }
}

async function intentar(sql) {
  try {
    const r = await db.query(sql);
    return r.rows.length > 0 ? r.rows.length : (r.affectedRows ?? 0);
  } catch {
    return "error";
  }
}
const contar = (usuario, sql, aal) => como(usuario, () => intentar(sql), aal);
const sql = (texto) => db.exec(texto);

// Todo lo que cuelga de un cliente: cómo contar lo de ese cliente en cada tabla, vista o almacenamiento.
const DE_CLIENTE = (d) => ({
  "clientes": `select 1 from public.clientes where id = '${d.cliente}'`,
  "resumen_cliente": `select 1 from public.resumen_cliente where id = '${d.cliente}'`,
  "archivo": `select 1 from public.archivo where cliente_id = '${d.cliente}'`,
  "archivo_historial": `select 1 from public.archivo_historial where archivo_id = '${d.archivo}'`,
  "periodo": `select 1 from public.periodo where cliente_id = '${d.cliente}'`,
  "factura": `select 1 from public.factura where cliente_id = '${d.cliente}'`,
  "concepto": `select 1 from public.concepto where factura_id = '${d.factura}'`,
  "impuesto": `select 1 from public.impuesto where concepto_id = '${d.concepto}'`,
  "sugerencia": `select 1 from public.sugerencia where factura_id = '${d.factura}'`,
  "clasificacion_historial": `select 1 from public.clasificacion_historial where concepto_id = '${d.concepto}'`,
  "factura_relacion": `select 1 from public.factura_relacion where factura_id = '${d.factura}'`,
  "regla": `select 1 from public.regla where cliente_id = '${d.cliente}'`,
  "almacenamiento": `select 1 from storage.objects where name like '${d.cliente}/%'`,
});
const loQueVe = async (usuario, d, aal) => {
  const visto = [];
  for (const [tabla, consulta] of Object.entries(DE_CLIENTE(d))) {
    const n = await contar(usuario, consulta, aal);
    if (n !== 0 && n !== "error") visto.push(tabla);
  }
  return visto;
};
const TODO = Object.keys(DE_CLIENTE(UNO));

// ---------- H1 ----------

test("H1: los datos de prueba existen y el administrador ve a todos los clientes de su despacho", { skip: omitir }, async () => {
  await preparar();
  assert.deepEqual(await loQueVe(A.admin, UNO), TODO);
  assert.deepEqual(await loQueVe(A.admin, DOS), TODO);
  assert.equal(await contar(A.admin, "select 1 from public.clientes"), 2); // y ninguno de B
});

test("H1: un contador o auxiliar sin asignación no ve al cliente ni nada que cuelgue de él", { skip: omitir }, async () => {
  for (const persona of [A.contador, A.auxiliar, A.contador2]) {
    assert.deepEqual(await loQueVe(persona, UNO), [], persona);
    assert.deepEqual(await loQueVe(persona, DOS), [], persona);
    assert.equal(await contar(persona, "select 1 from public.clientes"), 0);
  }
  // Y las funciones que usan las políticas de otras tablas responden lo mismo.
  const r = await como(A.contador, async () => (await db.query(`select public.cliente_es_mio('${A.uno}') c,
    public.factura_es_mia('${UNO.factura}') f, public.concepto_es_mio('${UNO.concepto}') k, public.cliente_asignado('${A.uno}') a`)).rows[0]);
  assert.deepEqual(r, { c: false, f: false, k: false, a: false });
});

test("H1: al asignarlo, sí lo ve; solo ese cliente, y solo esa persona", { skip: omitir }, async () => {
  assert.equal(await contar(A.admin, `insert into public.usuario_cliente (usuario_id, cliente_id) values ('${A.contador}', '${A.uno}'), ('${A.auxiliar}', '${A.uno}')`), 2);
  for (const persona of [A.contador, A.auxiliar]) {
    assert.deepEqual(await loQueVe(persona, UNO), TODO, persona);
    assert.deepEqual(await loQueVe(persona, DOS), [], persona);
  }
  assert.deepEqual(await loQueVe(A.contador2, UNO), []);
  const r = await como(A.contador, async () => (await db.query(`select public.cliente_es_mio('${A.uno}') c,
    public.factura_es_mia('${UNO.factura}') f, public.concepto_es_mio('${UNO.concepto}') k, public.cliente_es_mio('${A.dos}') otro`)).rows[0]);
  assert.deepEqual(r, { c: true, f: true, k: true, otro: false });
  // La asignación quedó a nombre del administrador que la hizo.
  assert.equal((await db.query(`select asignado_por from public.usuario_cliente where usuario_id = '${A.contador}'`)).rows[0].asignado_por, A.admin);
});

test("H1: con el cliente asignado se trabaja normal; con el no asignado no se puede escribir", { skip: omitir }, async () => {
  const permitido = {
    "contador edita su cliente": [A.contador, `update public.clientes set razon_social = 'Cliente Uno SA' where id = '${A.uno}'`],
    "contador aprueba su factura": [A.contador, `update public.factura set estado_revision = 'clasificado' where id = '${UNO.factura}'`],
    "contador reclasifica un concepto": [A.contador, `update public.concepto set categoria_id = '${A.categoria}' where id = '${UNO.concepto}'`],
    "auxiliar registra un archivo": [A.auxiliar, `insert into public.archivo (cliente_id, tipo, huella_sha256, ruta_original) values ('${A.uno}', 'xml', '${"a".repeat(64)}', '${A.uno}/x/n.xml')`],
    "auxiliar sube el original": [A.auxiliar, `insert into storage.objects (bucket_id, name) values ('facturas', '${A.uno}/x/n.xml')`],
    "contador escribe en la bitácora de su factura": [A.contador, `insert into public.bitacora (factura_id, accion) values ('${UNO.factura}', 'corrigio')`],
  };
  for (const [que, [persona, consulta]] of Object.entries(permitido)) assert.equal(await contar(persona, consulta), 1, que);

  const prohibido = {
    "editar el cliente no asignado": [A.contador, `update public.clientes set razon_social = 'X' where id = '${A.dos}'`],
    "aprobar su factura": [A.contador, `update public.factura set estado_revision = 'clasificado' where id = '${DOS.factura}'`],
    "reclasificar su concepto": [A.contador, `update public.concepto set descripcion = 'X' where id = '${DOS.concepto}'`],
    "registrarle un archivo": [A.auxiliar, `insert into public.archivo (cliente_id, tipo, huella_sha256, ruta_original) values ('${A.dos}', 'xml', '${"b".repeat(64)}', '${A.dos}/x/n.xml')`],
    "subirle un archivo": [A.auxiliar, `insert into storage.objects (bucket_id, name) values ('facturas', '${A.dos}/x/n.xml')`],
    "crearle un periodo": [A.contador, `insert into public.periodo (cliente_id, mes_anio) values ('${A.dos}', '2020-01')`],
    "crearle una regla": [A.contador, `insert into public.regla (cliente_id, condicion, categoria_id) values ('${A.dos}', '{}', '${A.categoria}')`],
    "crearle una categoría propia": [A.contador, `insert into public.categoria (despacho_id, cliente_id, nombre) values ('${A.despacho}', '${A.dos}', 'Otra')`],
    "escribir en la bitácora de su factura": [A.contador, `insert into public.bitacora (factura_id, accion) values ('${DOS.factura}', 'corrigio')`],
    "pasar su factura al cliente no asignado": [A.contador, `update public.factura set cliente_id = '${A.dos}' where id = '${UNO.factura}'`],
    "borrar al cliente asignado (solo el administrador)": [A.contador, `delete from public.clientes where id = '${A.uno}'`],
  };
  const logrados = [];
  for (const [que, [persona, consulta]] of Object.entries(prohibido)) {
    const n = await contar(persona, consulta);
    if (n !== 0 && n !== "error") logrados.push(que);
  }
  assert.deepEqual(logrados, []);
});

test("H1: lo que es del despacho lo sigue viendo todo el personal; las categorías propias, solo quien atiende al cliente", { skip: omitir }, async () => {
  // Categoría del despacho: todos. Categoría propia del cliente Dos: el administrador sí; el contador (sin Dos), no.
  assert.equal(await contar(A.contador, `select 1 from public.categoria where id = '${A.categoria}'`), 1);
  assert.equal(await contar(A.contador, `select 1 from public.categoria where id = '${A.categoriaDeDos}'`), 0);
  assert.equal(await contar(A.admin, `select 1 from public.categoria where id = '${A.categoriaDeDos}'`), 1);
  // La bandeja «sin cliente» es del despacho.
  await sql(`insert into public.archivo (id, despacho_id, tipo, huella_sha256, ruta_original, estado, motivo_error, origen)
    values ('${id(399)}', '${A.despacho}', 'xml', '${"c".repeat(64)}', 'entrada/${A.despacho}/x/y.xml', 'error', 'Sin cliente', 'entrada')`);
  assert.equal(await contar(A.contador2, `select 1 from public.archivo where id = '${id(399)}'`), 1);
});

test("H1: solo el administrador asigna, y solo personas y clientes de su despacho", { skip: omitir }, async () => {
  const intentos = {
    "un contador se asigna un cliente": [A.contador, `insert into public.usuario_cliente (usuario_id, cliente_id) values ('${A.contador}', '${A.dos}')`],
    "un contador asigna a otro": [A.contador, `insert into public.usuario_cliente (usuario_id, cliente_id) values ('${A.contador2}', '${A.uno}')`],
    "un auxiliar se asigna": [A.auxiliar, `insert into public.usuario_cliente (usuario_id, cliente_id) values ('${A.auxiliar}', '${A.dos}')`],
    "un contador quita una asignación": [A.contador, `delete from public.usuario_cliente where usuario_id = '${A.auxiliar}'`],
    "un contador cambia una asignación": [A.contador, `update public.usuario_cliente set cliente_id = '${A.dos}' where usuario_id = '${A.contador}'`],
    "el administrador cambia una asignación (se quita y se crea)": [A.admin, `update public.usuario_cliente set cliente_id = '${A.dos}' where usuario_id = '${A.contador}'`],
    "el administrador asigna un cliente de otro despacho": [A.admin, `insert into public.usuario_cliente (usuario_id, cliente_id) values ('${A.contador}', '${B.cliente}')`],
    "el administrador asigna a una persona de otro despacho": [A.admin, `insert into public.usuario_cliente (usuario_id, cliente_id) values ('${B.contador}', '${A.uno}')`],
    "el administrador de B asigna en A": [B.admin, `insert into public.usuario_cliente (usuario_id, cliente_id) values ('${A.contador2}', '${A.uno}')`],
    "el administrador de B quita en A": [B.admin, `delete from public.usuario_cliente where cliente_id = '${A.uno}'`],
    "asignar a un administrador": [A.admin, `insert into public.usuario_cliente (usuario_id, cliente_id) values ('${A.admin}', '${A.uno}')`],
    "asignar a una cuenta del portal": [A.admin, `insert into public.usuario_cliente (usuario_id, cliente_id) values ('${A.portal}', '${A.uno}')`],
    "sin sesión": [null, `insert into public.usuario_cliente (usuario_id, cliente_id) values ('${A.contador}', '${A.dos}')`],
  };
  const antes = JSON.stringify((await db.query("select * from public.usuario_cliente order by 1, 2")).rows);
  const logrados = [];
  for (const [que, [persona, consulta]] of Object.entries(intentos)) {
    const n = await contar(persona, consulta);
    if (n !== 0 && n !== "error") logrados.push(que);
  }
  assert.deepEqual(logrados, []);
  assert.equal(JSON.stringify((await db.query("select * from public.usuario_cliente order by 1, 2")).rows), antes);
  // Ni con la clave de servicio se cruzan despachos: lo impide la base (AS001).
  await assert.rejects(sql(`insert into public.usuario_cliente (usuario_id, cliente_id) values ('${A.contador}', '${B.cliente}')`), /mismo despacho/);
  // Cada quien lee sus asignaciones; el administrador, las de su despacho; nadie, las de otro.
  assert.equal(await contar(A.contador, "select 1 from public.usuario_cliente"), 1);
  assert.equal(await contar(A.contador2, "select 1 from public.usuario_cliente"), 0);
  assert.equal(await contar(A.admin, "select 1 from public.usuario_cliente"), 2);
  assert.equal(await contar(B.admin, "select 1 from public.usuario_cliente"), 0);
});

test("H1: al quitar la asignación deja de verlo", { skip: omitir }, async () => {
  assert.equal(await contar(A.admin, `delete from public.usuario_cliente where usuario_id = '${A.auxiliar}' and cliente_id = '${A.uno}'`), 1);
  assert.deepEqual(await loQueVe(A.auxiliar, UNO), []);
  assert.deepEqual(await loQueVe(A.contador, UNO), TODO); // el otro sigue igual
});

test("H1: un cliente nuevo queda asignado al contador que lo crea; si lo crea el administrador, a nadie", { skip: omitir }, async () => {
  assert.equal(await contar(A.contador2, `insert into public.clientes (despacho_id, razon_social, rfc) values ('${A.despacho}', 'Nuevo del contador', 'NUE010101AAA')`), 1);
  assert.equal(await contar(A.contador2, "select 1 from public.clientes where rfc = 'NUE010101AAA'"), 1);
  assert.equal(await contar(A.contador, "select 1 from public.clientes where rfc = 'NUE010101AAA'"), 0);
  assert.equal(await contar(A.admin, "select 1 from public.clientes where rfc = 'NUE010101AAA'"), 1);
  assert.equal(await contar(A.admin, `insert into public.clientes (despacho_id, razon_social, rfc) values ('${A.despacho}', 'Nuevo del admin', 'ADM010101AAA')`), 1);
  assert.equal((await db.query("select count(*)::int n from public.usuario_cliente uc join public.clientes c on c.id = uc.cliente_id where c.rfc = 'ADM010101AAA'")).rows[0].n, 0);
  assert.equal(await contar(A.contador2, "select 1 from public.clientes where rfc = 'ADM010101AAA'"), 0);
});

test("H1: al ejecutar el script por primera vez nadie pierde acceso, y volver a ejecutarlo no deshace lo que quitó el administrador", { skip: omitir }, async () => {
  const otra = new PGlite();
  const anterior = db;
  db = otra;
  try {
    await cargarScripts(32); // la base como estaba antes de H1
    await db.exec(`
      insert into public.despacho (id, nombre, rfc) values ('${A.despacho}', 'A', 'AAA010101AAA'), ('${B.despacho}', 'B', 'BBB010101BBB');
      insert into auth.users (id) values ('${A.admin}'), ('${A.contador}'), ('${A.auxiliar}'), ('${B.contador}');
      insert into public.usuario (id, despacho_id, nombre, correo, rol) values
        ('${A.admin}', '${A.despacho}', 'Admin', 'a@a.mx', 'administrador'), ('${A.contador}', '${A.despacho}', 'Contador', 'c@a.mx', 'contador'),
        ('${A.auxiliar}', '${A.despacho}', 'Auxiliar', 'x@a.mx', 'auxiliar'), ('${B.contador}', '${B.despacho}', 'Contador B', 'c@b.mx', 'contador');
      insert into public.clientes (id, despacho_id, razon_social, rfc, creado_por) values
        ('${A.uno}', '${A.despacho}', 'Uno', 'UNO010101AAA', '${A.admin}'), ('${A.dos}', '${A.despacho}', 'Dos', 'DOS010101AAA', '${A.admin}'),
        ('${B.cliente}', '${B.despacho}', 'De B', 'BBB010101BBB', '${A.admin}');
    `);
    assert.equal(await contar(A.contador, "select 1 from public.clientes"), 2);
    const script = readFileSync(join(RAIZ, "supabase", "33-asignacion-de-clientes.sql"), "utf8");
    await db.exec(script);
    // Todos siguen viendo lo mismo: cada contador y auxiliar, todos los clientes de SU despacho (y ninguno de otro).
    assert.equal(await contar(A.contador, "select 1 from public.clientes"), 2);
    assert.equal(await contar(A.auxiliar, "select 1 from public.clientes"), 2);
    assert.equal(await contar(B.contador, "select 1 from public.clientes"), 1);
    assert.equal((await db.query("select count(*)::int n from public.usuario_cliente")).rows[0].n, 5);
    // El administrador quita una; ejecutar de nuevo el script no la regresa.
    await db.exec(`delete from public.usuario_cliente where usuario_id = '${A.contador}' and cliente_id = '${A.dos}'`);
    await db.exec(script);
    assert.equal((await db.query("select count(*)::int n from public.usuario_cliente")).rows[0].n, 4);
    assert.equal(await contar(A.contador, "select 1 from public.clientes"), 1);
  } finally {
    await otra.close();
    db = anterior;
  }
});

// ---------- G8 ----------

test("G8: la cuenta del portal no lee ni escribe ninguna tabla: ni clasificaciones, sugerencias, bitácora u otros clientes", { skip: omitir }, async () => {
  const tablas = (await db.query(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'v', 'm') and c.relname not like 'cat\\_%' order by 1`)).rows.map((r) => r.relname);
  assert.ok(tablas.includes("factura") && tablas.includes("sugerencia") && tablas.includes("bitacora") && tablas.includes("categoria"));
  const visto = [];
  for (const t of tablas) {
    const n = await contar(A.portal, `select 1 from public.${t}`);
    // Lo único que lee es su propia fila de usuario (la aplicación la necesita para saber su rol).
    if (n !== 0 && n !== "error" && !(t === "usuario" && n === 1)) visto.push(`${t}: ${n}`);
  }
  assert.deepEqual(visto, []);
  assert.equal(await contar(A.portal, "select 1 from storage.objects"), 0);
  const escrituras = {
    "aprobar una factura": `update public.factura set estado_revision = 'clasificado' where id = '${UNO.factura}'`,
    "registrar un archivo": `insert into public.archivo (cliente_id, tipo, huella_sha256, ruta_original) values ('${A.uno}', 'xml', '${"d".repeat(64)}', '${A.uno}/z/n.xml')`,
    "subir al almacenamiento": `insert into storage.objects (bucket_id, name) values ('facturas', '${A.uno}/z/n.xml')`,
    "escribir en la bitácora": `insert into public.bitacora (accion) values ('subio')`,
    "cambiar su rol": `update public.usuario set rol = 'administrador' where id = '${A.portal}'`,
    "cambiarse de cliente": `update public.usuario set cliente_id = '${A.dos}' where id = '${A.portal}'`,
    "asignarse un cliente": `insert into public.usuario_cliente (usuario_id, cliente_id) values ('${A.portal}', '${A.dos}')`,
    "crear una categoría": `insert into public.categoria (despacho_id, nombre) values ('${A.despacho}', 'X')`,
  };
  const logradas = [];
  for (const [que, consulta] of Object.entries(escrituras)) {
    const n = await contar(A.portal, consulta);
    if (n !== 0 && n !== "error") logradas.push(que);
  }
  assert.deepEqual(logradas, []);
  // Las funciones de apoyo del personal le contestan «no».
  const r = await como(A.portal, async () => (await db.query(`select public.mi_despacho() d, public.es_personal() p,
    public.cliente_es_mio('${A.uno}') c, public.factura_es_mia('${UNO.factura}') f`)).rows[0]);
  assert.deepEqual(r, { d: null, p: false, c: false, f: false });
});

test("G8: el portal entrega solo los archivos de SU cliente, con estado y motivo, sin datos internos", { skip: omitir }, async () => {
  const propio = await como(A.portal, async () => (await db.query("select * from public.portal_cliente()")).rows);
  assert.deepEqual(propio, [{ id: A.uno, razon_social: "Cliente Uno SA", rfc: "UNO010101AAA", activo: true }]);
  const archivos = await como(A.portal, async () => (await db.query("select * from public.portal_archivos() order by nombre")).rows);
  // Solo estas columnas: nada de categorías, sugerencias, importes, huellas ni rutas.
  assert.deepEqual(Object.keys(archivos[0]).sort(), ["estado", "id", "motivo", "nombre", "recibido_en", "tipo"]);
  assert.deepEqual(archivos.map((a) => [a.nombre, a.tipo, a.estado, a.motivo]), [
    ["escaneo.pdf", "pdf", "error", "No se pudo abrir el archivo para leerlo"],
    ["factura.xml", "xml", "listo", null], // «clasificado» (interno) sale como «listo»
    ["n.xml", "xml", "recibido", null], // el que registró el auxiliar en la prueba de H1
  ]);
  assert.ok(archivos.every((a) => [UNO.archivo, UNO.archivo2].includes(a.id) || a.nombre === "n.xml"));
  // «por revisar» también sale como «listo»: el cliente no distingue el avance de la revisión.
  await sql(`update public.archivo set estado = 'por_revisar' where id = '${UNO.archivo}'`);
  const estados = await como(A.portal, async () => (await db.query(`select estado from public.portal_archivos() where id = '${UNO.archivo}'`)).rows);
  assert.deepEqual(estados, [{ estado: "listo" }]);
  // La otra cuenta del portal ve lo de SU cliente, no lo de este.
  const deDos = await como(A.portal2, async () => (await db.query("select id from public.portal_archivos()")).rows.map((a) => a.id).sort());
  assert.deepEqual(deDos, [DOS.archivo, DOS.archivo2].sort());
  assert.equal((await como(A.portal2, async () => (await db.query("select razon_social from public.portal_cliente()")).rows))[0].razon_social, "Cliente Dos");
});

test("G8: al personal, a cuentas desactivadas y sin sesión, las funciones del portal no les contestan nada", { skip: omitir }, async () => {
  for (const persona of [A.admin, A.contador, A.auxiliar, B.admin]) {
    assert.equal(await contar(persona, "select 1 from public.portal_archivos()"), 0, persona);
    assert.equal(await contar(persona, "select 1 from public.portal_cliente()"), 0, persona);
  }
  assert.equal(await contar(null, "select 1 from public.portal_archivos()"), "error"); // sin sesión no hay permiso de ejecutarla
  await sql(`update public.usuario set activo = false where id = '${A.portal2}'`);
  assert.equal(await contar(A.portal2, "select 1 from public.portal_archivos()"), 0);
  assert.equal(await contar(A.portal2, "select 1 from public.portal_cliente()"), 0);
  await sql(`update public.usuario set activo = true where id = '${A.portal2}'`);
});

test("G8: una cuenta del portal pertenece a un cliente del mismo despacho; los demás roles no llevan cliente", { skip: omitir }, async () => {
  const nuevo = id(900);
  await sql(`insert into auth.users (id) values ('${nuevo}')`);
  const fila = (rol, cliente) => `insert into public.usuario (id, despacho_id, nombre, correo, rol, cliente_id)
    values ('${nuevo}', '${A.despacho}', 'N', 'n@a.mx', '${rol}', ${cliente ? `'${cliente}'` : "null"})`;
  assert.equal(await contar(A.admin, fila("cliente", null)), "error"); // rol cliente sin cliente
  assert.equal(await contar(A.admin, fila("contador", A.uno)), "error"); // otro rol con cliente
  assert.equal(await contar(A.admin, fila("cliente", B.cliente)), "error"); // cliente de otro despacho
  await assert.rejects(sql(fila("cliente", B.cliente)), /mismo despacho/); // ni con la clave de servicio
  assert.equal(await contar(A.contador, fila("cliente", A.uno)), "error"); // solo el administrador crea usuarios
  assert.equal(await contar(A.admin, fila("cliente", A.uno)), 1);
  assert.equal(await contar(nuevo, "select 1 from public.portal_cliente()"), 1);
  // Los archivos del portal se guardan con origen «portal».
  await sql(`insert into public.archivo (cliente_id, tipo, huella_sha256, ruta_original, origen) values ('${A.uno}', 'xml', '${"f".repeat(64)}', '${A.uno}/p/x.xml', 'portal')`);
  await assert.rejects(sql(`insert into public.archivo (cliente_id, tipo, huella_sha256, ruta_original, origen) values ('${A.uno}', 'xml', '${"9".repeat(64)}', '${A.uno}/q/x.xml', 'otro')`));
});

// ---------- G2 ----------

test("G2: si se le exige el segundo paso, con sesión de un solo paso la base no le deja leer ni escribir nada", { skip: omitir }, async () => {
  // Sin exigencia, la sesión de un paso trabaja normal.
  assert.deepEqual(await loQueVe(A.admin, UNO, "aal1"), TODO);
  assert.equal(await contar(A.admin, `update public.usuario set exigir_dos_pasos = true where id in ('${A.admin}', '${A.contador}', '${A.portal}')`, "aal1"), 3);

  for (const persona of [A.admin, A.contador]) {
    assert.deepEqual(await loQueVe(persona, UNO, "aal1"), [], persona);
    const tablas = ["clientes", "factura", "concepto", "categoria", "bitacora", "usuario_cliente", "archivo_rechazado", "regla_emisor", "clave_categoria", "despacho"];
    for (const t of tablas) assert.equal(await contar(persona, `select 1 from public.${t}`, "aal1"), 0, `${persona} ${t}`);
    // Solo su propia fila de usuario, para que la aplicación sepa mandarlo a verificar.
    assert.equal(await contar(persona, "select 1 from public.usuario", "aal1"), 1);
    const r = await como(persona, async () => (await db.query("select public.mi_despacho() d, public.mi_rol() r, public.es_personal() p, public.es_admin() a")).rows[0], "aal1");
    assert.deepEqual(r, { d: null, r: null, p: false, a: false });
  }
  const escrituras = {
    "dejar de exigírselo a sí mismo": [A.admin, `update public.usuario set exigir_dos_pasos = false where id = '${A.admin}'`],
    "crear un usuario": [A.admin, `insert into public.usuario (id, despacho_id, nombre, correo, rol) values ('${id(901)}', '${A.despacho}', 'X', 'x9@a.mx', 'administrador')`],
    "asignar clientes": [A.admin, `insert into public.usuario_cliente (usuario_id, cliente_id) values ('${A.contador2}', '${A.uno}')`],
    "aprobar una factura": [A.contador, `update public.factura set uso_cfdi = 'G01' where id = '${UNO.factura}'`],
    "escribir en la bitácora": [A.contador, `insert into public.bitacora (accion) values ('subio')`],
    "subir al almacenamiento": [A.contador, `insert into storage.objects (bucket_id, name) values ('facturas', '${A.uno}/w/n.xml')`],
  };
  const logradas = [];
  for (const [que, [persona, consulta]] of Object.entries(escrituras)) {
    const n = await contar(persona, consulta, "aal1");
    if (n !== 0 && n !== "error") logradas.push(que);
  }
  assert.deepEqual(logradas, []);
  // El portal también: con el segundo paso exigido y sin cumplir, no contesta.
  assert.equal(await contar(A.portal, "select 1 from public.portal_archivos()", "aal1"), 0);
  assert.equal(await contar(A.portal, "select 1 from public.portal_cliente()", "aal1"), 0);
});

test("G2: con el segundo paso cumplido (aal2) todo vuelve a funcionar; a quien no se le exige no le cambia nada", { skip: omitir }, async () => {
  assert.deepEqual(await loQueVe(A.admin, UNO, "aal2"), TODO);
  assert.deepEqual(await loQueVe(A.contador, UNO, "aal2"), TODO);
  assert.ok((await contar(A.portal, "select 1 from public.portal_archivos()", "aal2")) >= 3);
  assert.equal(await contar(A.admin, "select 1 from public.bitacora", "aal2") > 0, true);
  // Un nivel inventado o vacío no cuenta.
  for (const nivel of ["aal3", "", "AAL2"]) assert.deepEqual(await loQueVe(A.admin, UNO, nivel), [], nivel);
  // Al auxiliar no se le exige: su sesión de un paso sigue viendo la bandeja del despacho.
  assert.equal(await contar(A.auxiliar, `select 1 from public.archivo where id = '${id(399)}'`, "aal1"), 1);
  // Solo un administrador con el segundo paso cumplido lo deja de exigir.
  assert.equal(await contar(A.contador, `update public.usuario set exigir_dos_pasos = false where id = '${A.contador}'`, "aal2"), 0);
  assert.equal(await contar(A.admin, `update public.usuario set exigir_dos_pasos = false where id in ('${A.admin}', '${A.contador}', '${A.portal}')`, "aal2"), 3);
  assert.deepEqual(await loQueVe(A.admin, UNO, "aal1"), TODO);
});

// ---------- G3 ----------

test("G3: la constancia de archivos rechazados solo la lee el administrador de su despacho y nadie la escribe ni la borra", { skip: omitir }, async () => {
  // El despacho se tomó del cliente al registrar (lo que hace el servidor cuando solo conoce al cliente).
  assert.equal((await db.query(`select count(*)::int n from public.archivo_rechazado where despacho_id = '${A.despacho}'`)).rows[0].n, 2);
  assert.equal(await contar(A.admin, "select 1 from public.archivo_rechazado"), 2);
  assert.equal(await contar(B.admin, "select 1 from public.archivo_rechazado"), 1);
  for (const persona of [A.contador, A.auxiliar, A.portal, null]) {
    const n = await contar(persona, "select 1 from public.archivo_rechazado");
    assert.ok(n === 0 || n === "error", String(persona));
  }
  const logradas = [];
  for (const persona of [A.admin, A.contador, A.auxiliar, A.portal, null]) {
    for (const consulta of [
      `insert into public.archivo_rechazado (despacho_id, origen, nombre, tamano, huella_sha256, regla, motivo) values ('${A.despacho}', 'ficha', 'x', 1, '${"e".repeat(64)}', 'x', 'x')`,
      "update public.archivo_rechazado set motivo = 'otro'",
      "delete from public.archivo_rechazado",
    ]) {
      const n = await contar(persona, consulta);
      if (n !== 0 && n !== "error") logradas.push(`${persona}: ${consulta.slice(0, 20)}`);
    }
  }
  assert.deepEqual(logradas, []);
  assert.equal((await db.query("select count(*)::int n from public.archivo_rechazado")).rows[0].n, 3);
});
