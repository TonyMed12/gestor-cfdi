// C9 y L7 en la base (PGlite, como G1): supabase/29-tipo-de-cambio.sql y supabase/30-complementos-de-pago.sql.
//   - C9: la vista ppd_sin_complemento marca las facturas PPD sin complemento de pago; el aviso desaparece cuando
//     llega el complemento (también si llegó antes que la factura); permisos por rol y por despacho.
//   - L7: el tipo de cambio se guarda por factura y, en un periodo cerrado, no cambia sin motivo en la bitácora.
// Carga los scripts 01 a 30 (los de otros paquetes, con número mayor, no hacen falta aquí).
//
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
const uuid = (n) => `AAAAAAAA-0000-4000-8000-${String(n).padStart(12, "0")}`; // folios fiscales, en mayúsculas
const D = {
  despacho: id(1), admin: id(11), contador: id(12), auxiliar: id(13), uno: id(21), dos: id(22),
  otroDespacho: id(2), adminOtro: id(14), clienteOtro: id(23),
};

let db;
let n = 100;

// Inserta una factura (con su archivo) como lo haría el servidor. Devuelve su id.
async function factura({ cliente = D.uno, folio, tipo = "I", metodo = "PPD", estado = "por_revisar", sat = "vigente", moneda = "MXN", fecha = "2026-10-15T12:00:00Z" }) {
  n++;
  const f = id(1000 + n);
  const a = id(2000 + n);
  await db.exec(`
    insert into public.archivo (id, cliente_id, tipo, huella_sha256, ruta_original, estado)
      values ('${a}', '${cliente}', 'xml', '${String(n).padStart(64, "0")}', '${cliente}/${a}/f.xml', 'por_revisar');
    insert into public.factura (id, archivo_id, cliente_id, uuid_fiscal, tipo_comprobante, relacion, rfc_emisor, rfc_receptor,
      uso_cfdi, metodo_pago, subtotal, total, moneda, estado_sat, fecha_consulta_sat, estado_revision, motivo_exclusion, emitido_en, timbrado_en)
      values ('${f}', '${a}', '${cliente}', '${folio}', '${tipo}', 'emitida', 'AAA010101AAA', 'XAXX010101000', 'G03',
        ${metodo ? `'${metodo}'` : "null"}, 100, 116, '${moneda}', ${sat ? `'${sat}'` : "null"}, now(), '${estado}',
        ${estado === "excluido" ? "'Motivo de prueba'" : "null"}, '${fecha}', '${fecha}');`);
  return f;
}

const pago = (complemento, folio, orden = 0) =>
  `insert into public.pago_documento (factura_id, orden, uuid_documento, num_parcialidad, imp_pagado, imp_saldo_insoluto)
     values ('${complemento}', ${orden}, '${folio}', 1, 116, 0)`;

async function como(usuario, fn) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [usuario ?? ""]);
  await db.exec(`set role ${usuario ? "authenticated" : "anon"}`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
  }
}

// Intenta una sentencia: filas afectadas (o leídas), o el código de error de la base.
async function intentar(sql) {
  try {
    const r = await db.query(sql);
    return r.rows.length > 0 ? r.rows.length : (r.affectedRows ?? 0);
  } catch (e) {
    return `error ${e.code ?? ""}`.trim();
  }
}

// Folios de las facturas PPD sin complemento que ve un usuario (o el servidor, sin usuario).
const sinComplemento = async (usuario = D.contador) =>
  (await como(usuario, () => db.query("select uuid_fiscal from public.ppd_sin_complemento order by uuid_fiscal"))).rows.map((r) => r.uuid_fiscal);

async function preparar() {
  db = new PGlite();
  await db.exec(readFileSync(join(RAIZ, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  const dir = join(RAIZ, "supabase");
  const scripts = readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && Number(f.slice(0, 2)) <= 30).sort();
  for (const f of scripts) await db.exec(readFileSync(join(dir, f), "utf8"));
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [D.admin]);
  await db.exec(`
    insert into public.despacho (id, nombre, rfc) values ('${D.despacho}', 'Despacho', 'AAA010101AAA'), ('${D.otroDespacho}', 'Otro', 'BBB010101BBB');
    insert into auth.users (id) values ('${D.admin}'), ('${D.contador}'), ('${D.auxiliar}'), ('${D.adminOtro}');
    insert into public.usuario (id, despacho_id, nombre, correo, rol) values
      ('${D.admin}', '${D.despacho}', 'Admin', 'a@x.mx', 'administrador'),
      ('${D.contador}', '${D.despacho}', 'Contador', 'c@x.mx', 'contador'),
      ('${D.auxiliar}', '${D.despacho}', 'Auxiliar', 'x@x.mx', 'auxiliar'),
      ('${D.adminOtro}', '${D.otroDespacho}', 'Admin otro', 'o@x.mx', 'administrador');
    insert into public.clientes (id, despacho_id, razon_social, rfc) values
      ('${D.uno}', '${D.despacho}', 'Cliente uno', 'AAA010101AAA'), ('${D.dos}', '${D.despacho}', 'Cliente dos', 'CCC010101CCC'),
      ('${D.clienteOtro}', '${D.otroDespacho}', 'Cliente de otro despacho', 'BBB010101BBB');
  `);
  await db.query("select set_config('request.jwt.claim.sub', '', false)");
}

test("C9 y L7: los scripts 29 y 30 se pueden volver a ejecutar sin problema", { skip: omitir }, async () => {
  await preparar();
  for (const f of ["29-tipo-de-cambio.sql", "30-complementos-de-pago.sql", "29-tipo-de-cambio.sql", "30-complementos-de-pago.sql"]) {
    await db.exec(readFileSync(join(RAIZ, "supabase", f), "utf8"));
  }
});

test("C9: una factura PPD sin complemento aparece en la vista y desaparece cuando llega el complemento", { skip: omitir }, async () => {
  await factura({ folio: uuid(1) });
  assert.deepEqual(await sinComplemento(), [uuid(1)]);
  // Llega el complemento de pago (tipo P) con su documento relacionado.
  const complemento = await factura({ folio: uuid(901), tipo: "P", metodo: null, moneda: "XXX" });
  assert.deepEqual(await sinComplemento(), [uuid(1)], "el complemento sin documentos todavía no quita el aviso");
  await db.exec(pago(complemento, uuid(1)));
  assert.deepEqual(await sinComplemento(), []);
});

test("C9: si el complemento llegó antes que la factura, la factura nunca aparece como faltante", { skip: omitir }, async () => {
  const complemento = await factura({ folio: uuid(902), tipo: "P", metodo: null, moneda: "XXX" });
  await db.exec(pago(complemento, uuid(2)));
  await factura({ folio: uuid(2) });
  assert.deepEqual(await sinComplemento(), []);
});

test("C9: solo cuentan las PPD de ingreso que siguen vigentes y no están excluidas", { skip: omitir }, async () => {
  await factura({ folio: uuid(3), metodo: "PUE" });
  await factura({ folio: uuid(4), metodo: null });
  await factura({ folio: uuid(5), tipo: "E" }); // nota de crédito
  await factura({ folio: uuid(6), sat: "cancelada" });
  await factura({ folio: uuid(7), estado: "excluido" });
  await factura({ folio: uuid(8), sat: null }); // PPD sin consultar al SAT: sí cuenta
  await factura({ folio: uuid(9), estado: "clasificado" }); // PPD aprobada: sí cuenta
  assert.deepEqual(await sinComplemento(), [uuid(8), uuid(9)]);
});

test("C9: un complemento cancelado o del repositorio de otro cliente no quita el aviso", { skip: omitir }, async () => {
  // Estado inicial: 8 y 9 sin complemento.
  const cancelado = await factura({ folio: uuid(903), tipo: "P", metodo: null, moneda: "XXX", sat: "cancelada" });
  await db.exec(pago(cancelado, uuid(8)));
  const deOtroCliente = await factura({ cliente: D.dos, folio: uuid(904), tipo: "P", metodo: null, moneda: "XXX" });
  await db.exec(pago(deOtroCliente, uuid(9)));
  assert.deepEqual(await sinComplemento(), [uuid(8), uuid(9)]);
  // Un complemento vigente del mismo cliente sí lo quita; un complemento con varios documentos quita los dos.
  const bueno = await factura({ folio: uuid(905), tipo: "P", metodo: null, moneda: "XXX" });
  await db.exec(`${pago(bueno, uuid(8), 0)}; ${pago(bueno, uuid(9), 1)}`);
  assert.deepEqual(await sinComplemento(), []);
  // Si ese complemento se cancela después ante el SAT, el aviso vuelve.
  await db.exec(`update public.factura set estado_sat = 'cancelada' where id = '${bueno}'`);
  assert.deepEqual(await sinComplemento(), [uuid(8), uuid(9)]);
  // Y si se borra el complemento, sus documentos se van con él.
  await db.exec(`update public.factura set estado_sat = 'vigente' where id = '${bueno}'`);
  assert.deepEqual(await sinComplemento(), []);
  await db.exec(`delete from public.factura where id = '${bueno}'`);
  assert.equal((await db.query(`select count(*)::int n from public.pago_documento where factura_id = '${bueno}'`)).rows[0].n, 0);
  assert.deepEqual(await sinComplemento(), [uuid(8), uuid(9)]);
});

test("C9: permisos: el despacho ve lo suyo; solo administrador y contador escriben; otro despacho y sin sesión, nada", { skip: omitir }, async () => {
  const complemento = (await db.query(`select id from public.factura where uuid_fiscal = '${uuid(901)}'`)).rows[0].id;
  const total = (await db.query("select count(*)::int n from public.pago_documento")).rows[0].n;
  assert.ok(total > 0);
  // Ver: los tres roles del despacho ven los documentos y la vista.
  for (const usuario of [D.admin, D.contador, D.auxiliar]) {
    assert.equal(await como(usuario, () => intentar("select 1 from public.pago_documento")), total);
    assert.deepEqual(await sinComplemento(usuario), [uuid(8), uuid(9)]);
  }
  // Otro despacho y sin sesión: no ven nada, ni en la tabla ni en la vista.
  for (const usuario of [D.adminOtro, null]) {
    const filas = await como(usuario, () => intentar("select 1 from public.pago_documento"));
    assert.ok(filas === 0 || String(filas).startsWith("error"), `vio ${filas}`);
    const vista = await como(usuario, () => intentar("select 1 from public.ppd_sin_complemento"));
    assert.ok(vista === 0 || String(vista).startsWith("error"), `vio ${vista} en la vista`);
  }
  // Crear: el auxiliar no; el contador sí; el administrador de otro despacho no puede apuntar a una factura ajena.
  assert.match(String(await como(D.auxiliar, () => intentar(pago(complemento, uuid(8), 5)))), /^error/);
  assert.match(String(await como(D.adminOtro, () => intentar(pago(complemento, uuid(8), 6)))), /^error/);
  assert.match(String(await como(null, () => intentar(pago(complemento, uuid(8), 7)))), /^error/);
  assert.equal(await como(D.contador, () => intentar(pago(complemento, uuid(8), 8))), 1);
  assert.deepEqual(await sinComplemento(), [uuid(9)]);
  // Nadie edita (no hay política de edición); borrar: el auxiliar y el otro despacho no; el contador sí.
  for (const usuario of [D.admin, D.contador, D.auxiliar, D.adminOtro]) {
    assert.equal(await como(usuario, () => intentar(`update public.pago_documento set uuid_documento = 'X' where orden = 8`)), 0);
  }
  for (const usuario of [D.auxiliar, D.adminOtro]) {
    assert.equal(await como(usuario, () => intentar(`delete from public.pago_documento where orden = 8`)), 0);
  }
  assert.equal(await como(D.contador, () => intentar(`delete from public.pago_documento where orden = 8`)), 1);
  assert.deepEqual(await sinComplemento(), [uuid(8), uuid(9)]);
});

test("L7: el tipo de cambio se guarda por factura y debe ser positivo", { skip: omitir }, async () => {
  const f = await factura({ folio: uuid(50), metodo: "PUE", moneda: "USD" });
  const leer = async () => (await db.query(`select tipo_cambio::float8 as tc, tipo_cambio_origen as origen from public.factura where id = '${f}'`)).rows[0];
  assert.deepEqual(await leer(), { tc: null, origen: null }); // las facturas guardadas antes quedan sin tipo de cambio
  assert.equal(await como(D.contador, () => intentar(`update public.factura set tipo_cambio = 18.5032, tipo_cambio_origen = 'xml' where id = '${f}'`)), 1);
  assert.deepEqual(await leer(), { tc: 18.5032, origen: "xml" });
  assert.match(String(await intentar(`update public.factura set tipo_cambio = 0 where id = '${f}'`)), /^error/);
  assert.match(String(await intentar(`update public.factura set tipo_cambio = -1 where id = '${f}'`)), /^error/);
  assert.match(String(await intentar(`update public.factura set tipo_cambio_origen = 'otro' where id = '${f}'`)), /^error/);
  // El auxiliar no cambia facturas (RLS del script 04): tampoco el tipo de cambio.
  assert.equal(await como(D.auxiliar, () => intentar(`update public.factura set tipo_cambio = 20 where id = '${f}'`)), 0);
  assert.equal(await como(D.adminOtro, () => intentar(`update public.factura set tipo_cambio = 20 where id = '${f}'`)), 0);
  assert.deepEqual(await leer(), { tc: 18.5032, origen: "xml" });
});

test("L7: en un periodo cerrado, el tipo de cambio de una factura aprobada no cambia sin motivo (D4)", { skip: omitir }, async () => {
  // Un periodo aparte (enero de 2026) con una factura aprobada en dólares sin tipo de cambio y otra por revisar.
  const aprobada = await factura({ folio: uuid(60), metodo: "PUE", moneda: "USD", estado: "clasificado", fecha: "2026-01-15T12:00:00Z" });
  const periodo = (await db.query(`select periodo_id from public.factura where id = '${aprobada}'`)).rows[0].periodo_id;
  assert.ok(periodo, "la factura debe tener periodo (script 20)");
  assert.equal(await como(D.contador, () => intentar(`update public.periodo set estado = 'cerrado' where id = '${periodo}'`)), 1);
  const cambiar = (factura, tc, usuario = D.contador) =>
    como(usuario, () => intentar(`update public.factura set tipo_cambio = ${tc}, tipo_cambio_origen = 'manual' where id = '${factura}'`));

  // Sin motivo: la base lo rechaza con el mismo error que los demás cambios de un periodo cerrado.
  assert.equal(await cambiar(aprobada, 17.25), "error PC001");
  // Con el motivo en la bitácora (lo escribe la aplicación antes del cambio): se permite.
  await como(D.contador, () => db.query(
    `insert into public.bitacora (factura_id, accion, detalle) values ($1, 'corrigio', $2)`,
    [aprobada, JSON.stringify({ tipo_cambio: 17.25, motivo_periodo_cerrado: "Faltaba el tipo de cambio del DOF" })],
  ));
  assert.equal(await cambiar(aprobada, 17.25), 1);
  // El motivo es de quien lo escribió: otra persona del despacho necesita el suyo.
  assert.equal(await cambiar(aprobada, 17.3, D.admin), "error PC001");
  // Guardar el mismo valor no es un cambio.
  assert.equal(await cambiar(aprobada, 17.25, D.admin), 1);
  // Una factura nueva que llega a ese periodo cerrado (por revisar) sí recibe su tipo de cambio: aún no está en el resumen.
  const nueva = await factura({ folio: uuid(61), metodo: "PUE", moneda: "USD", fecha: "2026-01-20T12:00:00Z" });
  assert.equal((await db.query(`select periodo_id from public.factura where id = '${nueva}'`)).rows[0].periodo_id, periodo);
  assert.equal(await cambiar(nueva, 17.4), 1);
  // En un periodo abierto, una factura aprobada cambia sin motivo (queda en la bitácora por la aplicación).
  const abierta = await factura({ folio: uuid(62), metodo: "PUE", moneda: "USD", estado: "clasificado", fecha: "2026-03-15T12:00:00Z" });
  assert.equal(await cambiar(abierta, 18), 1);
});
