// E6 / M3: lectura con confianza por campo y su corrección (supabase/31-lectura-de-documentos.sql y
// 32-correccion-de-lectura.sql), probadas en un Postgres en memoria (PGlite) con todos los scripts de supabase/.
// Revisa: quién puede corregir (rol y despacho), que la corrección quede con autor y fecha y en la bitácora,
// el cierre de periodo (script 22), que el XML no se corrija y que una lectura "por confirmar" se confirme.
//
// Requiere @electric-sql/pglite (dependencia de desarrollo). Si no está instalado, estas pruebas se omiten.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const RAIZ = process.env.RAIZ_PROYECTO ?? join(dirname(fileURLToPath(import.meta.url)), "..");
const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const omitir = PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)";

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const A = { despacho: id(1), admin: id(11), contador: id(12), auxiliar: id(13), cliente: id(21), rfc: "AAA010101AAA" };
const B = { despacho: id(2), contador: id(112), cliente: id(121), rfc: "BBB010101BBB" };
const ARCHIVO = { pdf: id(31), imagen: id(32), xml: id(33), cerrado: id(34) };
const UUID = (n) => `AAAAAAAA-0000-4000-8000-${String(n).padStart(12, "0")}`;

let db;
const leer = (nombre) => readFileSync(join(RAIZ, "supabase", nombre), "utf8");

async function preparar() {
  db = new PGlite();
  await db.exec(readFileSync(join(RAIZ, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  for (const f of readdirSync(join(RAIZ, "supabase")).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(leer(f));
  }
  for (const d of [A, B]) {
    await db.exec(`
      insert into public.despacho (id, nombre, rfc) values ('${d.despacho}', 'Despacho ${d.rfc}', '${d.rfc}');
      insert into auth.users (id, email) values ('${d.contador}', 'contador@${d.rfc}.mx');
      insert into public.usuario (id, despacho_id, nombre, correo, rol)
        values ('${d.contador}', '${d.despacho}', 'Contadora ${d.rfc}', 'contador@${d.rfc}.mx', 'contador');
      insert into public.clientes (id, despacho_id, razon_social, rfc, creado_por)
        values ('${d.cliente}', '${d.despacho}', 'Cliente ${d.rfc}', '${d.rfc}', '${d.contador}');
    `);
  }
  await db.exec(`
    insert into auth.users (id, email) values ('${A.admin}', 'admin@a.mx'), ('${A.auxiliar}', 'auxiliar@a.mx');
    insert into public.usuario (id, despacho_id, nombre, correo, rol) values
      ('${A.admin}', '${A.despacho}', 'Admin A', 'admin@a.mx', 'administrador'),
      ('${A.auxiliar}', '${A.despacho}', 'Auxiliar A', 'auxiliar@a.mx', 'auxiliar');
  `);
  // H1 (si existe): cada contador y auxiliar atiende a todos los clientes de su despacho.
  await db.exec(`do $$ begin
    if to_regclass('public.usuario_cliente') is not null then
      insert into public.usuario_cliente (usuario_id, cliente_id)
      select u.id, c.id from public.usuario u join public.clientes c on c.despacho_id = u.despacho_id
      where u.rol in ('contador', 'auxiliar') on conflict do nothing;
    end if;
  end $$`);
  const tipos = { pdf: "pdf", imagen: "imagen", xml: "xml", cerrado: "pdf" };
  for (const [clave, archivo] of Object.entries(ARCHIVO)) {
    await db.exec(`insert into public.archivo (id, cliente_id, tipo, huella_sha256, ruta_original, estado)
      values ('${archivo}', '${A.cliente}', '${tipos[clave]}', '${archivo.replace(/-/g, "").padEnd(64, "0")}', '${A.cliente}/${archivo}/f.${tipos[clave]}', 'leyendo')`);
  }
}

// Como el servidor con la clave de servicio.
async function servidor(fn) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', '', false)");
  await db.exec("set role service_role");
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
  }
}

async function como(usuario, fn) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [usuario]);
  await db.exec("set role authenticated");
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
  }
}

// Código de error de la base, o null si la sentencia pasó.
async function codigo(fn) {
  try {
    await fn();
    return null;
  } catch (e) {
    return e.code ?? "error";
  }
}

const factura = (n, extra = {}) => JSON.stringify({
  uuid_fiscal: UUID(n), tipo_comprobante: "I", relacion: "recibida", rfc_emisor: "XAXX010101000", nombre_emisor: "Emisor",
  rfc_receptor: A.rfc, nombre_receptor: null, uso_cfdi: "G03", forma_pago: "03", metodo_pago: "PUE",
  subtotal: "100.00", total: "116.00", moneda: "MXN", emitido_en: "2026-10-15T12:00:00-06:00", timbrado_en: "2026-10-15T12:00:00-06:00",
  ...extra,
});
const CONCEPTOS = JSON.stringify([{ clave_prod_serv: "01010101", descripcion: "Concepto", cantidad: "1", unidad: null, importe: "100.00", objeto_impuesto: "02",
  impuestos: [{ tipo: "trasladado", impuesto: "IVA", tasa: 0.16, importe: "16.00" }] }]);
const guardar = (archivo, n, extra) =>
  servidor(() => db.query("select public.guardar_factura($1, $2::jsonb, $3::jsonb) as id", [archivo, factura(n, extra), CONCEPTOS]));
const corregir = (usuario, archivo, campo, valor, motivo = null) =>
  codigo(() => como(usuario, () => db.query("select public.corregir_lectura($1, $2, $3, $4)", [archivo, campo, valor, motivo])));
const fila = async (sql, parametros = []) => (await db.query(sql, parametros)).rows[0];

test("E5/M3: guardar_factura acepta imágenes y deja la lectura por OCR 'por confirmar'", { skip: omitir }, async () => {
  await preparar();
  await guardar(ARCHIVO.pdf, 1, { estado_revision: "por_confirmar" });
  await guardar(ARCHIVO.imagen, 2, { estado_revision: "por_confirmar" });
  await guardar(ARCHIVO.xml, 3, { estado_revision: "por_confirmar" }); // un XML nunca queda por confirmar
  await guardar(ARCHIVO.cerrado, 4);
  const estados = (await db.query("select a.tipo, f.fuente, f.estado_revision from public.factura f join public.archivo a on a.id = f.archivo_id order by f.uuid_fiscal")).rows;
  assert.deepEqual(estados, [
    { tipo: "pdf", fuente: "pdf", estado_revision: "por_confirmar" },
    { tipo: "imagen", fuente: "pdf", estado_revision: "por_confirmar" },
    { tipo: "xml", fuente: "xml", estado_revision: "por_revisar" },
    { tipo: "pdf", fuente: "pdf", estado_revision: "por_revisar" },
  ]);
});

test("E6: la lectura la escribe el servidor; el despacho la lee y otro despacho no", { skip: omitir }, async () => {
  const campos = { total: { valor: "116.00", confianza: 62, motivo: "el OCR no está seguro de este dato" }, uuid_fiscal: { valor: UUID(1), confianza: 96 } };
  await servidor(() => db.query(
    "insert into public.lectura_documento (archivo_id, origen, campos, por_confirmar) values ($1, 'ocr', $2::jsonb, 'Leída por OCR')",
    [ARCHIVO.pdf, JSON.stringify(campos)]));
  assert.equal((await como(A.auxiliar, () => db.query("select origen from public.lectura_documento"))).rows.length, 1);
  assert.equal((await como(B.contador, () => db.query("select origen from public.lectura_documento"))).rows.length, 0);
  assert.equal(await codigo(() => como(A.contador, () => db.query(
    "insert into public.lectura_documento (archivo_id, origen) values ($1, 'ocr')", [ARCHIVO.imagen]))), "42501");
  assert.equal(await codigo(() => como(A.contador, () => db.query("update public.lectura_documento set campos = '{}'"))), "42501");
});

test("E6: solo el administrador o el contador del despacho corrigen", { skip: omitir }, async () => {
  assert.equal(await corregir(A.auxiliar, ARCHIVO.pdf, "total", "120.00"), "CL001");
  assert.equal(await corregir(B.contador, ARCHIVO.pdf, "total", "120.00"), "CL002");
  assert.equal((await fila("select total from public.factura where archivo_id = $1", [ARCHIVO.pdf])).total, "116.00");
  assert.equal((await fila("select count(*)::int as n from public.correccion_lectura")).n, 0);
});

test("E6: la corrección cambia la factura y queda con autor, fecha y en la bitácora", { skip: omitir }, async () => {
  assert.equal(await corregir(A.contador, ARCHIVO.pdf, "total", "120.00"), null);
  assert.equal((await fila("select total from public.factura where archivo_id = $1", [ARCHIVO.pdf])).total, "120.00");

  const c = await fila("select campo, valor_anterior, valor_nuevo, corregido_por, corregido_en from public.correccion_lectura where archivo_id = $1", [ARCHIVO.pdf]);
  assert.deepEqual([c.campo, c.valor_anterior, c.valor_nuevo, c.corregido_por], ["total", "116.00", "120.00", A.contador]);
  assert.ok(Date.now() - new Date(c.corregido_en).getTime() < 60_000);

  const b = await fila("select accion, usuario_id, detalle from public.bitacora b join public.factura f on f.id = b.factura_id where f.archivo_id = $1", [ARCHIVO.pdf]);
  assert.equal(b.accion, "corrigio");
  assert.equal(b.usuario_id, A.contador);
  assert.deepEqual([b.detalle.campo, b.detalle.anterior, b.detalle.nuevo], ["total", "116.00", "120.00"]);

  // En la lectura, el campo deja de estar en duda: confianza 100, con quién y cuándo; los demás campos no cambian.
  const l = (await fila("select campos from public.lectura_documento where archivo_id = $1", [ARCHIVO.pdf])).campos;
  assert.equal(l.total.valor, "120.00");
  assert.equal(l.total.confianza, 100);
  assert.equal(l.total.motivo, undefined);
  assert.deepEqual([l.total.corregido.por, l.total.corregido.nombre, l.total.corregido.anterior], [A.contador, `Contadora ${A.rfc}`, "116.00"]);
  assert.ok(l.total.corregido.en);
  assert.equal(l.uuid_fiscal.confianza, 96);

  // El administrador también corrige; un archivo sin fila de lectura la crea.
  assert.equal(await corregir(A.admin, ARCHIVO.imagen, "nombre_emisor", "  Emisor Corregido SA  "), null);
  assert.equal((await fila("select nombre_emisor from public.factura where archivo_id = $1", [ARCHIVO.imagen])).nombre_emisor, "Emisor Corregido SA");
  assert.equal((await fila("select campos -> 'nombre_emisor' ->> 'confianza' as c from public.lectura_documento where archivo_id = $1", [ARCHIVO.imagen])).c, "100");
});

test("E6: valores no válidos, facturas de XML y RFC que sacan al cliente se rechazan sin dejar rastro", { skip: omitir }, async () => {
  const antes = (await fila("select count(*)::int as n from public.bitacora")).n;
  for (const [campo, valor] of [
    ["uuid_fiscal", "no-es-uuid"], ["rfc_emisor", "123"], ["total", "12,5"], ["total", ""], ["emitido_en", "ayer"],
    ["tipo_comprobante", "X"], ["metodo_pago", "ABC"], ["estado_revision", "clasificado"], ["cliente_id", B.cliente],
  ]) {
    assert.equal(await corregir(A.contador, ARCHIVO.pdf, campo, valor), "CL004", `${campo} = ${valor}`);
  }
  assert.equal(await corregir(A.contador, ARCHIVO.xml, "total", "1.00"), "CL003");
  // El cliente es el receptor: si el RFC del receptor cambia a otro, el cliente ya no aparece en su propia factura.
  assert.equal(await corregir(A.contador, ARCHIVO.pdf, "rfc_receptor", "CCC010101CCC"), "CL005");
  assert.equal((await fila("select rfc_receptor from public.factura where archivo_id = $1", [ARCHIVO.pdf])).rfc_receptor, A.rfc);
  // Un UUID que ya tiene otra factura del cliente choca con la regla de UUID único (RN-02).
  assert.equal(await corregir(A.contador, ARCHIVO.pdf, "uuid_fiscal", UUID(2)), "23505");
  assert.equal((await fila("select count(*)::int as n from public.bitacora")).n, antes);

  // Al corregir el emisor al RFC del cliente (y el receptor a otro), la factura pasa de recibida a emitida.
  assert.equal(await corregir(A.contador, ARCHIVO.pdf, "rfc_emisor", A.rfc.toLowerCase()), null);
  assert.equal(await corregir(A.contador, ARCHIVO.pdf, "rfc_receptor", "CCC010101CCC"), null);
  const f = await fila("select rfc_emisor, rfc_receptor, relacion from public.factura where archivo_id = $1", [ARCHIVO.pdf]);
  assert.deepEqual(f, { rfc_emisor: A.rfc, rfc_receptor: "CCC010101CCC", relacion: "emitida" });
});

test("M3: confirmar la lectura pasa la factura de 'por confirmar' a 'por revisar'", { skip: omitir }, async () => {
  const confirmar = (usuario, archivo) => codigo(() => como(usuario, () => db.query("select public.confirmar_lectura($1)", [archivo])));
  assert.equal(await confirmar(A.auxiliar, ARCHIVO.pdf), "CL001");
  assert.equal(await confirmar(B.contador, ARCHIVO.pdf), "CL002");
  assert.equal((await fila("select estado_revision from public.factura where archivo_id = $1", [ARCHIVO.pdf])).estado_revision, "por_confirmar");
  assert.equal(await confirmar(A.contador, ARCHIVO.pdf), null);
  assert.equal((await fila("select estado_revision from public.factura where archivo_id = $1", [ARCHIVO.pdf])).estado_revision, "por_revisar");
  const l = await fila("select confirmada_por, confirmada_en from public.lectura_documento where archivo_id = $1", [ARCHIVO.pdf]);
  assert.equal(l.confirmada_por, A.contador);
  assert.ok(l.confirmada_en);
  const b = await fila("select count(*)::int as n from public.bitacora where detalle ->> 'lectura' = 'confirmada' and usuario_id = $1", [A.contador]);
  assert.equal(b.n, 1);
  assert.equal(await confirmar(A.contador, ARCHIVO.pdf), null); // repetir no hace nada
  assert.equal((await fila("select count(*)::int as n from public.bitacora where detalle ->> 'lectura' = 'confirmada'")).n, 1);
});

test("E6 + D4: en un periodo cerrado, corregir una factura aprobada exige motivo y queda en la bitácora", { skip: omitir }, async () => {
  const f = await fila("select id, periodo_id from public.factura where archivo_id = $1", [ARCHIVO.cerrado]);
  // Se aprueba la factura y se cierra su periodo (las demás facturas del mes se aprueban o excluyen para poder cerrar).
  await db.exec(`update public.factura set estado_revision = 'clasificado' where periodo_id = '${f.periodo_id}' and estado_revision in ('por_revisar', 'por_confirmar')`);
  await db.exec(`update public.periodo set estado = 'cerrado' where id = '${f.periodo_id}'`);

  assert.equal(await corregir(A.contador, ARCHIVO.cerrado, "total", "200.00"), "PC001");
  assert.equal(await corregir(A.contador, ARCHIVO.cerrado, "total", "200.00", "abc"), "PC001");
  assert.equal((await fila("select total from public.factura where id = $1", [f.id])).total, "116.00");
  assert.equal((await fila("select count(*)::int as n from public.bitacora where factura_id = $1", [f.id])).n, 0);

  assert.equal(await corregir(A.contador, ARCHIVO.cerrado, "total", "200.00", "El total del escaneo se leyó mal"), null);
  assert.equal((await fila("select total from public.factura where id = $1", [f.id])).total, "200.00");
  const b = await fila("select detalle from public.bitacora where factura_id = $1", [f.id]);
  assert.equal(b.detalle.motivo_periodo_cerrado, "El total del escaneo se leyó mal");
  assert.equal(b.detalle.campo, "total");
});

test("los scripts 31 y 32 se pueden volver a ejecutar", { skip: omitir }, async () => {
  const antes = (await fila("select count(*)::int as n from public.correccion_lectura")).n;
  await db.exec(leer("31-lectura-de-documentos.sql"));
  await db.exec(leer("32-correccion-de-lectura.sql"));
  await db.exec(leer("31-lectura-de-documentos.sql"));
  assert.equal((await fila("select count(*)::int as n from public.correccion_lectura")).n, antes);
  assert.equal((await fila("select count(*)::int as n from public.lectura_documento")).n > 0, true);
});
