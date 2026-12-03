// D5 y L5. Eliminar los datos de un cliente y retención de cinco años (RF-50, RNF-14), contra la base.
// Carga los scripts de supabase/ en un Postgres en memoria (PGlite), como la prueba de G1, y comprueba que:
//   - una factura en retención no se borra, venga de quien venga;
//   - la eliminación solo la hace el administrador, con el RFC, después de exportar y, si hay retención, declarando
//     que es a solicitud del cliente con su motivo;
//   - borra todo lo del cliente (también tablas nuevas ligadas a sus facturas) y nada de otro cliente;
//   - deja constancia en la bitácora y las protecciones (bitácora inmutable, periodo cerrado) siguen para lo demás.
// Requiere @electric-sql/pglite (dependencia de desarrollo). Si no está instalado, estas pruebas se omiten.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { venceRetencion } from "../src/lib/retencion.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const omitir = PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)";

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const D = {
  despacho: id(1), otroDespacho: id(2),
  admin: id(11), contador: id(12), auxiliar: id(13), adminOtro: id(14),
  cliente: id(21), vecino: id(22),
  categoria: id(51), categoriaCliente: id(52),
};
const RFC = "CLI010101AAA";
const MOTIVO = "Terminó la relación con el despacho y pidió el borrado";
const ANIO = new Date().getUTCFullYear();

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

// Devuelve el código de error de la base, o null si la consulta pasó.
async function codigo(sql) {
  try {
    await db.query(sql);
    return null;
  } catch (e) {
    return e.code ?? String(e.message);
  }
}

const cuenta = async (sql) => (await db.query(`select count(*)::int n from ${sql}`)).rows[0].n;
const eliminar = (cliente, rfc, solicitud, motivo) =>
  `select public.eliminar_datos_cliente('${cliente}', '${rfc}', ${solicitud}, ${motivo === null ? "null" : `'${motivo}'`}) as r`;

// Una factura con su archivo, un concepto y un impuesto. `n` distingue los ids.
async function factura(n, cliente, emitido, { estado = "por_revisar", fuente = "xml" } = {}) {
  const [archivo, fac, concepto] = [id(1000 + n), id(2000 + n), id(3000 + n)];
  await db.exec(`
    insert into public.archivo (id, cliente_id, tipo, huella_sha256, ruta_original, estado, subido_por)
      values ('${archivo}', '${cliente}', 'xml', '${String(n).padStart(64, "0")}', '${cliente}/${archivo}/f${n}.xml', 'por_revisar', '${D.admin}');
    insert into public.factura (id, archivo_id, cliente_id, uuid_fiscal, tipo_comprobante, relacion, rfc_emisor, rfc_receptor,
      uso_cfdi, subtotal, total, estado_sat, fecha_consulta_sat, emitido_en, timbrado_en, fuente)
      values ('${fac}', '${archivo}', '${cliente}', 'UUID-${n}', 'I', 'recibida', 'XAXX010101000', '${RFC}', 'G03', 100, 116,
        'vigente', now(), '${emitido}', '${emitido}', '${fuente}');
    insert into public.concepto (id, factura_id, clave_prod_serv, descripcion, cantidad, importe, categoria_id)
      values ('${concepto}', '${fac}', '01010101', 'Concepto ${n}', 1, 100, '${D.categoria}');
    insert into public.impuesto (concepto_id, tipo, impuesto, tasa, importe) values ('${concepto}', 'trasladado', 'IVA', 0.16, 16);
  `);
  if (estado !== "por_revisar") await db.exec(`update public.factura set estado_revision = '${estado}' where id = '${fac}'`);
  return fac;
}

// La exportación completa que exige la eliminación, como la registra la ruta de exportación.
const exportar = (cliente, usuario = D.admin) =>
  como(usuario, "authenticated", () =>
    db.exec(`insert into public.bitacora (accion, detalle) values ('exporto', '{"tipo": "datos_cliente", "cliente_id": "${cliente}", "completa": true}')`));

async function preparar() {
  db = new PGlite();
  await db.exec(readFileSync(join(RAIZ, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  const dir = join(RAIZ, "supabase");
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [D.admin]);
  await db.exec(`
    insert into public.despacho (id, nombre, rfc) values ('${D.despacho}', 'Despacho', 'AAA010101AAA'), ('${D.otroDespacho}', 'Otro', 'BBB010101BBB');
    insert into auth.users (id) values ('${D.admin}'), ('${D.contador}'), ('${D.auxiliar}'), ('${D.adminOtro}');
    insert into public.usuario (id, despacho_id, nombre, correo, rol) values
      ('${D.admin}', '${D.despacho}', 'Admin', 'a@x.mx', 'administrador'),
      ('${D.contador}', '${D.despacho}', 'Contador', 'c@x.mx', 'contador'),
      ('${D.auxiliar}', '${D.despacho}', 'Auxiliar', 'x@x.mx', 'auxiliar'),
      ('${D.adminOtro}', '${D.otroDespacho}', 'Admin de otro', 'o@x.mx', 'administrador');
    insert into public.clientes (id, despacho_id, razon_social, rfc) values
      ('${D.cliente}', '${D.despacho}', 'Cliente que se va', '${RFC}'),
      ('${D.vecino}', '${D.despacho}', 'Cliente que se queda', 'VEC010101AAA');
    insert into public.categoria (id, despacho_id, nombre) values ('${D.categoria}', '${D.despacho}', 'Gastos generales');
    insert into public.categoria (id, despacho_id, cliente_id, nombre) values ('${D.categoriaCliente}', '${D.despacho}', '${D.cliente}', 'Propia del cliente');
    insert into public.regla (cliente_id, condicion, categoria_id, creada_por) values ('${D.cliente}', '{"emisor_rfc": "XAXX010101000"}', '${D.categoriaCliente}', '${D.admin}');
    insert into public.enlace_acceso (cliente_id, token, vence_en) values ('${D.cliente}', 'tok', now() + interval '1 day');
  `);
  await db.exec("insert into public.usuario_cliente (usuario_id, cliente_id) select u.id, c.id from public.usuario u join public.clientes c on c.despacho_id = u.despacho_id where u.rol in ('contador', 'auxiliar') on conflict do nothing"); // H1: en esta prueba cada contador y auxiliar atiende a todos los clientes de su despacho
  await db.query("select set_config('request.jwt.claim.sub', '', false)");
}

test("L5: la fecha de vencimiento de retención de la base es la misma que muestra la aplicación", { skip: omitir }, async () => {
  await preparar();
  for (const emitido of ["2026-01-01T05:59:59Z", "2026-01-01T06:00:00Z", "2026-10-15T18:00:00Z", "2027-01-01T03:00:00Z", "2020-02-29T12:00:00Z"]) {
    const { rows } = await db.query("select public.vence_retencion($1::timestamptz)::text as v", [emitido]);
    assert.equal(rows[0].v, venceRetencion(emitido), emitido);
  }
  // Una factura del 31 de diciembre de 2026 a las 21:00 (hora del centro) es de 2026: vence el 30 de abril de 2032.
  assert.equal(venceRetencion("2027-01-01T03:00:00Z"), "2032-04-30");
});

test("L5: una factura en retención no se borra, venga de quien venga; una vencida sí", { skip: omitir }, async () => {
  assert.equal(await cuenta("public.clientes"), 2, "no se cargaron los datos de prueba");
  const reciente = await factura(1, D.vecino, `${ANIO}-03-10T12:00:00Z`);
  const vencida = await factura(2, D.vecino, `${ANIO - 7}-03-10T12:00:00Z`);
  const dePdf = await factura(3, D.vecino, `${ANIO}-03-11T12:00:00Z`, { fuente: "pdf" });

  const borrar = (f) => `delete from public.factura where id = '${f}'`;
  assert.equal(await como(D.admin, "authenticated", () => codigo(borrar(reciente))), "RT001");
  assert.equal(await como(null, "service_role", () => codigo(borrar(reciente))), "RT001");
  assert.equal(await codigo(borrar(reciente)), "RT001", "ni el dueño de la tabla, sin quitar antes la protección");
  // El contador no borra facturas (RLS): no hay error, pero tampoco la borra.
  await como(D.contador, "authenticated", () => codigo(borrar(reciente)));
  assert.equal(await cuenta(`public.factura where id = '${reciente}'`), 1);

  // Vencida la retención, el administrador sí puede borrarla (script 04), y el PDF se reemplaza por su XML (RN-04).
  assert.equal(await como(D.admin, "authenticated", () => codigo(borrar(vencida))), null);
  assert.equal(await cuenta(`public.factura where id = '${vencida}'`), 0);
  assert.equal(await como(null, "service_role", () => codigo(borrar(dePdf))), null);
  assert.equal(await cuenta(`public.factura where id = '${dePdf}'`), 0);
});

test("D5: la eliminación exige administrador, RFC, exportación previa y, con retención, la solicitud del cliente", { skip: omitir }, async () => {
  // El cliente que se va: una factura aprobada en un periodo cerrado, una por revisar en otro mes y una antigua.
  const aprobada = await factura(11, D.cliente, `${ANIO}-01-15T12:00:00Z`, { estado: "clasificado" });
  await factura(12, D.cliente, `${ANIO}-02-15T12:00:00Z`);
  await factura(13, D.cliente, `${ANIO - 8}-02-15T12:00:00Z`, { estado: "clasificado" });
  await db.exec(`update public.periodo set estado = 'cerrado' where cliente_id = '${D.cliente}' and mes_anio = '${ANIO}-01'`);
  // Lo que ya estaba en la bitácora sobre sus facturas.
  await como(D.contador, "authenticated", () =>
    db.exec(`insert into public.bitacora (factura_id, accion, detalle) values ('${aprobada}', 'aprobo', '{"conceptos_corregidos": 0}')`));
  // Tablas nuevas de otras tareas, ligadas a la factura y al cliente sin "on delete cascade".
  await db.exec(`
    create table public.prueba_pago (id serial primary key, factura_id uuid not null references public.factura (id), monto numeric);
    create table public.prueba_pago_detalle (id serial primary key, pago_id integer not null references public.prueba_pago (id));
    create table public.prueba_asignacion (usuario_id uuid references public.usuario (id), cliente_id uuid not null references public.clientes (id));
    insert into public.prueba_pago (factura_id, monto) values ('${aprobada}', 50), ('${id(2001)}', 10);
    insert into public.prueba_pago_detalle (pago_id) select id from public.prueba_pago;
    insert into public.prueba_asignacion values ('${D.contador}', '${D.cliente}'), ('${D.contador}', '${D.vecino}');
  `);

  const antes = await cuenta("public.factura");
  const intento = (usuario, rol, sql) => como(usuario, rol, () => codigo(sql));
  const bien = eliminar(D.cliente, RFC, true, MOTIVO);

  assert.equal(await intento(D.contador, "authenticated", bien), "ED001", "contador");
  assert.equal(await intento(D.auxiliar, "authenticated", bien), "ED001", "auxiliar");
  assert.equal(await intento(null, "service_role", bien), "ED001", "la clave de servicio, sin una persona en sesión");
  assert.match(String(await intento(null, "anon", bien)), /^(42501|ED001)$/, "sin sesión");
  assert.equal(await intento(D.adminOtro, "authenticated", bien), "ED002", "administrador de otro despacho");
  assert.equal(await intento(D.admin, "authenticated", eliminar(D.cliente, "VEC010101AAA", true, MOTIVO)), "ED003", "RFC de otro cliente");
  assert.equal(await intento(D.admin, "authenticated", bien), "ED004", "sin exportar antes");

  // Una exportación de otro despacho no cuenta, ni una que no terminó.
  await exportar(D.cliente, D.adminOtro);
  await como(D.admin, "authenticated", () =>
    db.exec(`insert into public.bitacora (accion, detalle) values ('exporto', '{"tipo": "datos_cliente", "cliente_id": "${D.cliente}", "completa": false}')`));
  assert.equal(await intento(D.admin, "authenticated", bien), "ED004", "exportación ajena o incompleta");

  await exportar(D.cliente);
  // Con facturas en retención hay que declarar que lo pide el cliente, con su motivo.
  assert.equal(await intento(D.admin, "authenticated", eliminar(D.cliente, RFC, false, MOTIVO)), "RT002");
  assert.equal(await intento(D.admin, "authenticated", eliminar(D.cliente, RFC, true, null)), "RT002");
  assert.equal(await intento(D.admin, "authenticated", eliminar(D.cliente, RFC, true, "corto")), "RT002");

  // Si llega un archivo después de exportar, hay que exportar de nuevo.
  await factura(14, D.cliente, `${ANIO}-02-16T12:00:00Z`);
  await db.exec(`update public.archivo set recibido_en = now() + interval '1 second' where id = '${id(1014)}'`);
  assert.equal(await intento(D.admin, "authenticated", bien), "ED005");

  // Ningún intento fallido borró ni dejó marcas.
  assert.equal(await cuenta("public.factura"), antes + 1);
  assert.equal(await cuenta("public.eliminacion_cliente"), 0);
});

test("D5: nadie se salta la función: ni marcando una eliminación a mano ni borrando directo", { skip: omitir }, async () => {
  const marca = `insert into public.eliminacion_cliente (despacho_id, cliente_id, rfc, razon_social, solicitado_por, a_solicitud_del_cliente,
    exportado_en, facturas_en_retencion, conteos, transaccion)
    values ('${D.despacho}', '${D.cliente}', '${RFC}', 'x', '${D.admin}', true, now(), 0, '{}', txid_current())`;
  assert.equal(await como(D.admin, "authenticated", () => codigo(marca)), "42501");
  assert.equal(await como(null, "service_role", () => codigo(marca)), "42501");
  assert.equal(await como(D.admin, "authenticated", () => codigo(`select public.eliminacion_en_curso('${D.cliente}')`)), "42501");
  assert.equal(await como(D.admin, "authenticated", () => codigo(`select public.borrar_dependientes('public.clientes'::regclass, 'true', 0)`)), "42501");
  // Directo: la factura aprobada del periodo cerrado, el periodo cerrado y el cliente.
  assert.match(await como(D.admin, "authenticated", () => codigo(`delete from public.factura where id = '${id(2011)}'`)) ?? "", /^(RT001|PC001)$/);
  assert.equal(await como(D.admin, "authenticated", () => codigo(`delete from public.periodo where cliente_id = '${D.cliente}' and estado = 'cerrado'`)), "PC003");
  assert.equal(await como(D.admin, "authenticated", () => codigo(`delete from public.clientes where id = '${D.cliente}'`)), "23503");
});

test("D5: la eliminación borra todo lo del cliente, nada de los demás, y deja constancia en la bitácora", { skip: omitir }, async () => {
  const bitacoraAntes = (await db.query("select * from public.bitacora order by ocurrido_en, id")).rows;
  const vecino = {
    facturas: await cuenta(`public.factura where cliente_id = '${D.vecino}'`),
    archivos: await cuenta(`public.archivo where cliente_id = '${D.vecino}'`),
  };
  const cerradasAprobadas = await cuenta(
    `public.factura f join public.periodo p on p.id = f.periodo_id where f.cliente_id = '${D.cliente}' and f.estado_revision = 'clasificado' and p.estado = 'cerrado'`);
  assert.equal(cerradasAprobadas, 1);

  // El archivo que llegó después de la exportación anterior ya entra en la nueva.
  await db.exec(`update public.archivo set recibido_en = now() - interval '1 minute' where id = '${id(1014)}'`);
  await exportar(D.cliente);
  const r = await como(D.admin, "authenticated", async () => (await db.query(eliminar(D.cliente, RFC, true, MOTIVO))).rows[0].r);

  // Devuelve qué borró y las rutas de los archivos originales, para borrarlos del almacenamiento.
  assert.equal(r.conteos.facturas, 4);
  assert.equal(r.conteos.archivos, 4);
  assert.equal(r.conteos.periodos_cerrados, 1);
  assert.equal(r.rutas.length, 4);
  assert.ok(r.rutas.every((ruta) => ruta.startsWith(`${D.cliente}/`)));

  // No queda nada del cliente…
  for (const [tabla, condicion] of [
    ["clientes", `id = '${D.cliente}'`], ["archivo", `cliente_id = '${D.cliente}'`], ["factura", `cliente_id = '${D.cliente}'`],
    ["periodo", `cliente_id = '${D.cliente}'`], ["categoria", `cliente_id = '${D.cliente}'`], ["regla", `cliente_id = '${D.cliente}'`],
    ["prueba_asignacion", `cliente_id = '${D.cliente}'`],
  ]) {
    assert.equal(await cuenta(`public.${tabla} where ${condicion}`), 0, tabla);
  }
  assert.equal(await cuenta("public.concepto k where not exists (select 1 from public.factura f where f.id = k.factura_id)"), 0);
  // …ni en las tablas nuevas ligadas a sus facturas; lo del otro cliente sigue.
  assert.equal(await cuenta("public.prueba_pago"), 1);
  assert.equal(await cuenta("public.prueba_pago_detalle"), 1);
  assert.equal(await cuenta("public.prueba_asignacion"), 1);
  assert.equal(await cuenta(`public.factura where cliente_id = '${D.vecino}'`), vecino.facturas);
  assert.equal(await cuenta(`public.archivo where cliente_id = '${D.vecino}'`), vecino.archivos);
  assert.equal(await cuenta(`public.categoria where id = '${D.categoria}'`), 1);

  // La bitácora anterior sigue completa: mismas filas, mismo contenido; solo se soltó el vínculo a las facturas borradas.
  const despues = new Map((await db.query("select * from public.bitacora")).rows.map((f) => [f.id, f]));
  for (const fila of bitacoraAntes) {
    const ahora = despues.get(fila.id);
    assert.ok(ahora, "se borró un registro de la bitácora");
    assert.deepEqual({ ...ahora, factura_id: null }, { ...fila, factura_id: null });
    if (fila.factura_id) assert.equal(ahora.factura_id, null);
  }

  // Constancia: quién, cuándo, qué cliente, por qué y cuánto. La lee el administrador como cualquier registro.
  const constancias = await como(D.admin, "authenticated", async () =>
    (await db.query(`select b.*, u.nombre from public.bitacora b join public.usuario u on u.id = b.usuario_id
      where b.accion = 'elimino_cliente' and b.detalle ->> 'tipo' = 'eliminacion_cliente'`)).rows);
  assert.equal(constancias.length, 1);
  const c = constancias[0];
  assert.equal(c.usuario_id, D.admin);
  assert.equal(c.nombre, "Admin");
  assert.ok(Math.abs(new Date(c.ocurrido_en).getTime() - Date.now()) < 60_000);
  assert.equal(c.detalle.rfc, RFC);
  assert.equal(c.detalle.razon_social, "Cliente que se va");
  assert.equal(c.detalle.a_solicitud_del_cliente, true);
  assert.equal(c.detalle.motivo, MOTIVO);
  assert.equal(c.detalle.facturas_en_retencion, 3);
  assert.equal(c.detalle.conteos.facturas, 4);
  // Y por cada factura aprobada de un periodo cerrado, su motivo con el folio fiscal (RN-07).
  const motivos = (await db.query(`select detalle from public.bitacora where detalle ->> 'tipo' = 'factura_periodo_cerrado'`)).rows;
  assert.equal(motivos.length, 1);
  assert.equal(motivos[0].detalle.uuid_fiscal, "UUID-11");
  assert.match(motivos[0].detalle.motivo_periodo_cerrado, /Eliminación de los datos del cliente/);

  // El registro de la eliminación: datos borrados, con los archivos pendientes de borrar del almacenamiento.
  const registro = (await db.query("select * from public.eliminacion_cliente")).rows;
  assert.equal(registro.length, 1);
  assert.equal(registro[0].estado, "datos_borrados");
  assert.equal(registro[0].rutas_pendientes.length, 4);
  assert.equal(await como(D.contador, "authenticated", () => cuenta("public.eliminacion_cliente")), 0, "solo el administrador lo consulta");
  assert.equal(await como(D.adminOtro, "authenticated", () => cuenta("public.eliminacion_cliente")), 0, "y solo el de su despacho");

  // La aplicación confirma que borró los archivos: queda terminada.
  const confirmar = `select public.confirmar_archivos_eliminados('${r.eliminacion_id}', 4)`;
  assert.equal(await como(D.contador, "authenticated", () => codigo(confirmar)), "ED001");
  assert.equal(await como(D.adminOtro, "authenticated", () => codigo(confirmar)), "ED002");
  assert.equal(await como(D.admin, "authenticated", () => codigo(confirmar)), null);
  const fin = (await db.query("select estado, archivos_borrados, rutas_pendientes from public.eliminacion_cliente")).rows[0];
  assert.deepEqual(fin, { estado: "terminada", archivos_borrados: 4, rutas_pendientes: null });
});

test("D5: después de eliminar, las protecciones siguen igual para todo lo demás", { skip: omitir }, async () => {
  // La marca de la eliminación ya no vale: era solo de aquella transacción.
  const fac = await factura(31, D.vecino, `${ANIO}-05-10T12:00:00Z`, { estado: "clasificado" });
  await como(D.admin, "authenticated", () =>
    db.exec(`insert into public.bitacora (factura_id, accion, detalle) values ('${fac}', 'aprobo', '{"conceptos_corregidos": 0}')`));
  await db.exec(`update public.periodo set estado = 'cerrado' where cliente_id = '${D.vecino}' and mes_anio = '${ANIO}-05'`);

  for (const [usuario, rol] of [[D.admin, "authenticated"], [null, "service_role"]]) {
    assert.match(await como(usuario, rol, () => codigo(`delete from public.factura where id = '${fac}'`)) ?? "", /^(RT001|PC001)$/);
    assert.match(String(await como(usuario, rol, () => codigo(`update public.bitacora set factura_id = null where factura_id = '${fac}'`))), /^(BT001|42501)$/);
    assert.match(String(await como(usuario, rol, () => codigo(`delete from public.bitacora`))), /^(BT001|42501)$/);
  }
  // Ni el dueño de la tabla suelta el vínculo de una factura que sigue existiendo, ni cambia otra cosa.
  assert.equal(await codigo(`update public.bitacora set factura_id = null where factura_id = '${fac}'`), "BT001");
  assert.equal(await codigo(`update public.bitacora set factura_id = null, detalle = '{}' where factura_id is not null`), "BT001");
  assert.equal(await codigo(`update public.bitacora set detalle = '{}'`), "BT001");
  assert.equal(await codigo(`delete from public.periodo where cliente_id = '${D.vecino}' and estado = 'cerrado'`), "PC003");
  assert.equal(await cuenta(`public.bitacora where factura_id = '${fac}'`), 1);
});

test("D5: la cuenta del portal del cliente se borra con él, salvo que tenga registros en la bitácora", { skip: omitir }, async (t) => {
  const hayPortal = await cuenta("information_schema.columns where table_schema = 'public' and table_name = 'usuario' and column_name = 'cliente_id'");
  if (!hayPortal) return t.skip("sin el portal del cliente (script 35)");
  const [conRegistros, sinRegistros, u1, u2] = [id(23), id(24), id(15), id(16)];
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [D.admin]);
  await db.exec(`
    insert into public.clientes (id, despacho_id, razon_social, rfc) values
      ('${conRegistros}', '${D.despacho}', 'Con portal y bitácora', 'POR010101AAA'), ('${sinRegistros}', '${D.despacho}', 'Con portal', 'POR020202AAA');
    insert into auth.users (id) values ('${u1}'), ('${u2}');
    insert into public.usuario (id, despacho_id, nombre, correo, rol, cliente_id) values
      ('${u1}', '${D.despacho}', 'Portal 1', 'p1@x.mx', 'cliente', '${conRegistros}'),
      ('${u2}', '${D.despacho}', 'Portal 2', 'p2@x.mx', 'cliente', '${sinRegistros}');
  `);
  await db.query("select set_config('request.jwt.claim.sub', '', false)");
  // Sin sesión (como el servidor): el registro queda a nombre de la cuenta del portal.
  await db.exec(`insert into public.bitacora (usuario_id, accion, detalle) values ('${u1}', 'subio', '{"archivo": "x.xml"}')`);
  await exportar(conRegistros);
  await exportar(sinRegistros);

  // Fuera de una eliminación, nadie le quita el autor a un registro (ni de una cuenta del portal ni de nadie).
  assert.equal(await codigo(`update public.bitacora set usuario_id = null where usuario_id = '${u1}'`), "BT001");
  assert.equal(await codigo(`update public.bitacora set usuario_id = null where usuario_id = '${D.contador}'`), "BT001");

  const r = await como(D.admin, "authenticated", async () => (await db.query(eliminar(conRegistros, "POR010101AAA", true, MOTIVO))).rows[0].r);
  assert.deepEqual(r.cuentas_portal, [u1], "devuelve la cuenta para borrar también su acceso");
  assert.equal(await cuenta(`public.clientes where id = '${conRegistros}'`), 0);
  assert.equal(await cuenta(`public.usuario where id = '${u1}'`), 0, "la cuenta del portal se va con el cliente");
  // Su registro sigue en la bitácora, sin autor, y la constancia guarda el nombre de la cuenta.
  const suyo = (await db.query(`select usuario_id, detalle from public.bitacora where detalle ->> 'archivo' = 'x.xml'`)).rows;
  assert.deepEqual(suyo, [{ usuario_id: null, detalle: { archivo: "x.xml" } }]);
  const constancia = (await db.query(`select detalle from public.bitacora
    where detalle ->> 'tipo' = 'eliminacion_cliente' and detalle ->> 'cliente_id' = '${conRegistros}'`)).rows[0];
  assert.deepEqual(constancia.detalle.cuentas_portal, ["Portal 1"]);
  // Los registros del personal del despacho conservan a su autor.
  assert.ok(await cuenta(`public.bitacora where usuario_id = '${D.contador}'`) > 0);

  assert.equal(await como(D.admin, "authenticated", () => codigo(eliminar(sinRegistros, "POR020202AAA", true, MOTIVO))), null);
  assert.equal(await cuenta(`public.usuario where id = '${u2}'`), 0);
});

test("D5: si hay datos ligados que no se borran por esta vía, la eliminación se detiene sin borrar nada", { skip: omitir }, async () => {
  // Un usuario ligado al cliente con una llave que bloquea: la función no borra usuarios.
  await db.exec(`alter table public.usuario add column prueba_cliente uuid references public.clientes (id);
    update public.usuario set prueba_cliente = '${D.vecino}' where id = '${D.auxiliar}'`);
  await exportar(D.vecino);
  const antes = await cuenta(`public.factura where cliente_id = '${D.vecino}'`);
  assert.equal(await como(D.admin, "authenticated", () => codigo(eliminar(D.vecino, "VEC010101AAA", true, MOTIVO))), "ED006");
  assert.equal(await cuenta(`public.factura where cliente_id = '${D.vecino}'`), antes);
  assert.equal(await cuenta(`public.clientes where id = '${D.vecino}'`), 1);
  assert.equal(await cuenta(`public.usuario where id = '${D.auxiliar}'`), 1);
  assert.equal(await cuenta("public.eliminacion_cliente where estado = 'en_curso'"), 0);
});
