// E2, E8 y E9 en la base (scripts 27 y 28), con un Postgres en memoria (PGlite) como la prueba de G1.
// - E2 (RF-12): una nota de crédito muestra su relación; al llegar la original, el vínculo se completa.
// - E8 (RF-17, RN-04): el XML reemplaza la factura leída del PDF; el PDF queda como documento vinculado.
// - E9 (RF-06): el historial de un archivo trae recibido, leyendo y el estado final, con su hora.
// Las facturas salen de leerCfdi sobre los XML del conjunto de referencia (M1) y se guardan con la función real
// public.guardar_factura, en los mismos pasos que src/app/clientes/[clienteId]/acciones.ts.
// Requiere @electric-sql/pglite (dependencia de desarrollo). Si no está instalado, estas pruebas se omiten.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { leerCfdi } from "../src/lib/cfdi.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const omitir = PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)";

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const D = { despacho: id(1), admin: id(11), contador: id(12), cliente: id(21), otroCliente: id(22) };
const xml = (nombre) => readFileSync(join(RAIZ, "pruebas", "conjunto-referencia", "xml", nombre), "utf8");
const ORIGINAL = leerCfdi(xml("01-ingreso-simple.xml")); // la emite el cliente CEJ190312AB1
const NOTA = leerCfdi(xml("20-nota-credito.xml")); // egreso que relaciona (01) a la original
const SUSTITUTA = leerCfdi(xml("22-sustitucion.xml")); // relaciona (04) un UUID escrito en minúsculas en el XML
const SUSTITUIDA = leerCfdi(xml("53-cancelada-con-relacion.xml"));

let db;
let consecutivo = 100;

async function preparar() {
  db = new PGlite();
  await db.exec(readFileSync(join(RAIZ, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  const dir = join(RAIZ, "supabase");
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [D.admin]);
  await db.exec(`
    insert into public.despacho (id, nombre, rfc) values ('${D.despacho}', 'Despacho', 'AAA010101AAA');
    insert into auth.users (id) values ('${D.admin}'), ('${D.contador}');
    insert into public.usuario (id, despacho_id, nombre, correo, rol) values
      ('${D.admin}', '${D.despacho}', 'Admin', 'a@x.mx', 'administrador'),
      ('${D.contador}', '${D.despacho}', 'Contador', 'c@x.mx', 'contador');
    insert into public.clientes (id, despacho_id, razon_social, rfc) values
      ('${D.cliente}', '${D.despacho}', 'Consultores Ejemplo SC', 'CEJ190312AB1'),
      ('${D.otroCliente}', '${D.despacho}', 'Industrias Ejemplo SA de CV', 'IEJ050505AB4');
  `);
  // H1 (script 33): el contador atiende a los dos clientes.
  await db.exec(`insert into public.usuario_cliente (usuario_id, cliente_id) values ('${D.contador}', '${D.cliente}'), ('${D.contador}', '${D.otroCliente}') on conflict do nothing`).catch(() => {});
}

// Como el servidor con la clave de servicio (salta RLS), o como una persona con sesión.
async function como(rol, fn) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [rol === "service_role" ? "" : rol]);
  await db.exec(`set role ${rol === "service_role" ? "service_role" : "authenticated"}`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [D.admin]);
  }
}
const servidor = (fn) => como("service_role", fn);
const filas = async (sql, parametros = []) => (await db.query(sql, parametros)).rows;
const codigoDe = async (fn) => {
  try {
    await fn();
    return null;
  } catch (e) {
    return e.code ?? "error";
  }
};

// Alta del archivo como desde la ficha del cliente: la hace la persona con su sesión (estado "recibido").
async function subir(tipo, cliente = D.cliente) {
  const archivo = id(++consecutivo);
  await como(D.contador, () => db.query(
    `insert into public.archivo (id, cliente_id, tipo, huella_sha256, ruta_original) values ($1, $2, $3, $4, $5)`,
    [archivo, cliente, tipo, String(consecutivo).padStart(64, "0"), `${cliente}/${archivo}/factura.${tipo}`],
  ));
  return archivo;
}

const payload = (leido, rfcCliente = "CEJ190312AB1") => JSON.stringify({
  ...leido.factura, sello: undefined,
  relacion: leido.factura.rfc_emisor === rfcCliente ? "emitida" : "recibida",
  motivo_exclusion: leido.exclusion, estado_sat: null, fecha_consulta_sat: null,
});
const guardarFactura = (archivo, leido, rfcCliente) => servidor(() => db.query(
  "select public.guardar_factura($1, $2::jsonb, $3::jsonb) as id", [archivo, payload(leido, rfcCliente), JSON.stringify(leido.conceptos)],
));

// Los pasos de leerXml / guardarFacturaDePdf: reservar ("leyendo"), guardar y, si el folio ya estaba leído de un PDF,
// reemplazarlo y volver a guardar. Devuelve el id de la factura. La aplicación además escribe sus filas de historial.
async function leer(archivo, leido, { cliente = D.cliente, rfc = "CEJ190312AB1", motivoApp } = {}) {
  await como(D.contador, () => db.query("update public.archivo set estado = 'leyendo' where id = $1 and estado = 'recibido'", [archivo]));
  await servidor(() => db.query("insert into public.archivo_historial (archivo_id, estado) values ($1, 'leyendo')", [archivo]));
  let codigo = await codigoDe(() => guardarFactura(archivo, leido, rfc));
  if (codigo === "23505") {
    const [{ pdf }] = await servidor(() => filas("select public.reemplazar_lectura_pdf($1, $2, $3) as pdf", [cliente, leido.factura.uuid_fiscal, archivo]));
    if (pdf) codigo = await codigoDe(() => guardarFactura(archivo, leido, rfc));
  }
  if (codigo) {
    await servidor(() => db.query("update public.archivo set estado = 'error', motivo_error = $2 where id = $1", [archivo, `No se guardó (${codigo})`]));
    await servidor(() => db.query("insert into public.archivo_historial (archivo_id, estado, motivo) values ($1, 'error', $2)", [archivo, `No se guardó (${codigo})`]));
    return { codigo };
  }
  const [{ id: factura }] = await filas("select id from public.factura where archivo_id = $1", [archivo]);
  if (leido.factura.relacionados.length > 0) {
    await servidor(async () => {
      for (const r of leido.factura.relacionados) {
        await db.query(
          `insert into public.factura_relacion (factura_id, tipo_relacion, uuid_relacionado) values ($1, $2, $3)
           on conflict (factura_id, tipo_relacion, uuid_relacionado) do update set tipo_relacion = excluded.tipo_relacion`,
          [factura, r.tipo_relacion, r.uuid],
        );
      }
    });
  }
  await servidor(() => db.query("insert into public.archivo_historial (archivo_id, estado, motivo) values ($1, 'por_revisar', $2)", [archivo, motivoApp ?? null]));
  return { factura };
}

const relacionesDe = (factura) => filas(
  "select tipo_relacion, uuid_relacionado, factura_relacionada_id from public.factura_relacion where factura_id = $1 order by 1, 2", [factura]);
const historialDe = (archivo) => filas(
  "select estado::text as estado, motivo, ocurrido_en from public.archivo_historial where archivo_id = $1 order by ocurrido_en", [archivo]);

test("los XML de referencia que usa esta prueba se leen", () => {
  for (const leido of [ORIGINAL, NOTA, SUSTITUTA, SUSTITUIDA]) assert.equal(leido.error, undefined);
  assert.deepEqual(NOTA.factura.relacionados, [{ tipo_relacion: "01", uuid: ORIGINAL.factura.uuid_fiscal }]);
});

// ---------- E2 ----------

test("E2: la nota de crédito llega primero: muestra su relación como \"no está en el repositorio\"", { skip: omitir }, async () => {
  await preparar();
  const { factura } = await leer(await subir("xml"), NOTA);
  assert.deepEqual(await relacionesDe(factura), [
    { tipo_relacion: "01", uuid_relacionado: ORIGINAL.factura.uuid_fiscal, factura_relacionada_id: null },
  ]);
});

test("E2: al subir la original, el vínculo se completa solo", { skip: omitir }, async () => {
  const [{ id: nota }] = await filas("select id from public.factura where uuid_fiscal = $1", [NOTA.factura.uuid_fiscal]);
  const original = await leer(await subir("xml"), ORIGINAL);
  assert.equal((await relacionesDe(nota))[0].factura_relacionada_id, original.factura);
  // Y quien tiene sesión en el despacho lo ve (la página lee con la sesión de la persona).
  const vistas = await como(D.contador, () => filas("select factura_relacionada_id from public.factura_relacion where factura_id = $1", [nota]));
  assert.deepEqual(vistas, [{ factura_relacionada_id: original.factura }]);
});

test("E2: si la original ya estaba, la relación nace enlazada (aunque el XML traiga el folio en minúsculas)", { skip: omitir }, async () => {
  const sustituida = await leer(await subir("xml"), SUSTITUIDA);
  assert.match(xml("22-sustitucion.xml"), /UUID="ab100099-/);
  const sustituta = await leer(await subir("xml"), SUSTITUTA);
  assert.deepEqual(await relacionesDe(sustituta.factura), [
    { tipo_relacion: "04", uuid_relacionado: SUSTITUIDA.factura.uuid_fiscal, factura_relacionada_id: sustituida.factura },
  ]);
});

test("E2: la misma factura en el repositorio de otro cliente no completa el vínculo de este", { skip: omitir }, async () => {
  await preparar();
  const { factura: nota } = await leer(await subir("xml"), NOTA);
  // La original también es del receptor (Industrias): entra a su repositorio como recibida.
  const ajena = await leer(await subir("xml", D.otroCliente), ORIGINAL, { cliente: D.otroCliente, rfc: "IEJ050505AB4" });
  assert.ok(ajena.factura);
  assert.equal((await relacionesDe(nota))[0].factura_relacionada_id, null);
});

test("E2: si la original se borra, la relación vuelve a \"no está en el repositorio\"", { skip: omitir }, async () => {
  await preparar();
  const original = await leer(await subir("pdf"), ORIGINAL); // leída de un PDF: se puede borrar (la reemplaza su XML)
  const { factura: nota } = await leer(await subir("xml"), NOTA);
  assert.equal((await relacionesDe(nota))[0].factura_relacionada_id, original.factura);
  await servidor(() => db.query("delete from public.factura where id = $1", [original.factura]));
  assert.equal((await relacionesDe(nota))[0].factura_relacionada_id, null);
});

// ---------- E9 ----------

test("E9: el historial trae recibido, leyendo y el estado final, en orden y con su hora", { skip: omitir }, async () => {
  await preparar();
  const archivo = await subir("xml"); // alta desde la ficha del cliente: antes no dejaba "recibido"
  await leer(archivo, ORIGINAL);
  const historial = await historialDe(archivo);
  assert.deepEqual(historial.map((h) => h.estado), ["recibido", "leyendo", "por_revisar"]);
  for (const h of historial) assert.ok(h.ocurrido_en instanceof Date && !Number.isNaN(h.ocurrido_en.getTime()));
  assert.ok(historial[0].ocurrido_en < historial[1].ocurrido_en && historial[1].ocurrido_en < historial[2].ocurrido_en);
  // La persona con sesión lo puede leer (RLS), que es como lo lee la página.
  const visto = await como(D.contador, () => historialDe(archivo));
  assert.equal(visto.length, 3);
});

test("E9: un archivo que falla deja el error con su motivo, una sola vez", { skip: omitir }, async () => {
  const repetido = await subir("xml");
  const r = await leer(repetido, ORIGINAL); // mismo folio fiscal: la base lo rechaza
  assert.equal(r.codigo, "23505");
  assert.deepEqual((await historialDe(repetido)).map((h) => [h.estado, h.motivo]), [
    ["recibido", null], ["leyendo", null], ["error", "No se guardó (23505)"],
  ]);
});

test("E9: reintentar la lectura y aprobar también quedan en el historial", { skip: omitir }, async () => {
  await preparar();
  const archivo = await subir("xml");
  await como(D.contador, () => db.query("update public.archivo set estado = 'leyendo' where id = $1", [archivo]));
  await como(D.contador, () => db.query("update public.archivo set estado = 'error', motivo_error = 'No se pudo abrir el archivo para leerlo' where id = $1", [archivo]));
  // reintentarLectura: el servidor lo regresa a "recibido" y se vuelve a leer; después se aprueba la factura.
  await servidor(() => db.query("update public.archivo set estado = 'recibido', motivo_error = null where id = $1", [archivo]));
  await leer(archivo, ORIGINAL);
  await servidor(() => db.query("update public.archivo set estado = 'clasificado' where id = $1", [archivo]));
  assert.deepEqual((await historialDe(archivo)).map((h) => [h.estado, h.motivo]), [
    ["recibido", null], ["leyendo", null], ["error", "No se pudo abrir el archivo para leerlo"],
    ["recibido", null], ["leyendo", null], ["por_revisar", null], ["clasificado", null],
  ]);
});

test("E9: el motivo que escribe la aplicación se conserva en la fila del estado", { skip: omitir }, async () => {
  await preparar();
  const pdf = await subir("pdf");
  await leer(pdf, ORIGINAL, { motivoApp: "Leída de PDF" });
  assert.deepEqual((await historialDe(pdf)).map((h) => [h.estado, h.motivo]), [
    ["recibido", null], ["leyendo", null], ["por_revisar", "Leída de PDF"],
  ]);
});

test("E9: un archivo sin cliente (bandeja de entrada) nace con su error y su motivo en el historial", { skip: omitir }, async () => {
  const archivo = id(++consecutivo);
  await servidor(() => db.query(
    `insert into public.archivo (id, despacho_id, subido_por, tipo, huella_sha256, ruta_original, origen, estado, motivo_error)
     values ($1, $2, $3, 'xml', $4, $5, 'entrada', 'error', 'Ningún cliente tiene el RFC XAXX010101000')`,
    [archivo, D.despacho, D.admin, "e".repeat(64), `entrada/${D.despacho}/${archivo}/x.xml`],
  ));
  assert.deepEqual((await historialDe(archivo)).map((h) => [h.estado, h.motivo]), [["error", "Ningún cliente tiene el RFC XAXX010101000"]]);
});

test("E9: volver a ejecutar el script 27 no duplica el historial y repone el \"recibido\" que falte", { skip: omitir }, async () => {
  const [{ archivo_id: archivo }] = await filas("select archivo_id from public.factura limit 1");
  await db.exec("alter table public.archivo_historial disable trigger user");
  await db.query("delete from public.archivo_historial where archivo_id = $1 and estado = 'recibido'", [archivo]);
  await db.exec("alter table public.archivo_historial enable trigger user");
  const cuenta = async () => (await filas("select count(*)::int as n from public.archivo_historial"))[0].n;
  assert.equal((await historialDe(archivo))[0].estado, "leyendo");
  await db.exec(readFileSync(join(RAIZ, "supabase", "27-relaciones-e-historial-automaticos.sql"), "utf8"));
  assert.equal((await historialDe(archivo))[0].estado, "recibido");
  const despues = await cuenta();
  await db.exec(readFileSync(join(RAIZ, "supabase", "27-relaciones-e-historial-automaticos.sql"), "utf8"));
  assert.equal(await cuenta(), despues);
  assert.equal((await filas("select count(*)::int as n from public.archivo a where not exists (select 1 from public.archivo_historial h where h.archivo_id = a.id and h.estado = 'recibido')"))[0].n, 0);
});

// ---------- E8 ----------

test("E8: subir el XML después del PDF reemplaza la factura; el PDF queda como documento vinculado", { skip: omitir }, async () => {
  await preparar();
  const pdf = await subir("pdf");
  const delPdf = await leer(pdf, ORIGINAL, { motivoApp: "Leída de PDF" });
  assert.equal((await filas("select fuente from public.factura where id = $1", [delPdf.factura]))[0].fuente, "pdf");
  // La factura del PDF ya tiene un movimiento en la bitácora y una nota de crédito que la relaciona.
  await como(D.contador, () => db.query("insert into public.bitacora (factura_id, accion, detalle) values ($1, 'corrigio', '{}')", [delPdf.factura]));
  const { factura: nota } = await leer(await subir("xml"), NOTA);

  const xmlArchivo = await subir("xml");
  const delXml = await leer(xmlArchivo, ORIGINAL);
  assert.ok(delXml.factura, `no se guardó: ${delXml.codigo}`);

  // Queda una sola factura con ese folio, la del XML, por revisar (nada automático queda firme).
  const facturas = await filas("select id, archivo_id, fuente, estado_revision::text as estado_revision from public.factura where uuid_fiscal = $1", [ORIGINAL.factura.uuid_fiscal]);
  assert.deepEqual(facturas, [{ id: delXml.factura, archivo_id: xmlArchivo, fuente: "xml", estado_revision: "por_revisar" }]);
  // El PDF no se borra ni queda "con error": queda ligado al XML.
  const [archivoPdf] = await filas("select estado::text as estado, motivo_error, reemplazado_por from public.archivo where id = $1", [pdf]);
  assert.deepEqual(archivoPdf, { estado: "clasificado", motivo_error: null, reemplazado_por: xmlArchivo });
  assert.deepEqual((await historialDe(pdf)).map((h) => [h.estado, h.motivo]), [
    ["recibido", null], ["leyendo", null], ["por_revisar", "Leída de PDF"],
    ["clasificado", "Reemplazado por el XML de la misma factura: queda como documento vinculado"],
  ]);
  assert.deepEqual((await historialDe(xmlArchivo)).map((h) => h.estado), ["recibido", "leyendo", "por_revisar"]);
  // E2: la nota de crédito ahora apunta a la factura del XML.
  assert.equal((await relacionesDe(nota))[0].factura_relacionada_id, delXml.factura);
  // La bitácora conserva el movimiento (sin la factura que ya no existe).
  assert.equal((await filas("select count(*)::int as n from public.bitacora where accion = 'corrigio'"))[0].n, 1);
});

test("E8: el mismo PDF no puede volver a entrar como archivo nuevo, y otro PDF del mismo folio no pisa al XML", { skip: omitir }, async () => {
  const [{ huella_sha256: huella }] = await filas("select huella_sha256 from public.archivo where reemplazado_por is not null");
  const codigo = await codigoDe(() => como(D.contador, () => db.query(
    `insert into public.archivo (id, cliente_id, tipo, huella_sha256, ruta_original) values ($3, $1, 'pdf', $2, $4)`, [D.cliente, huella, id(999), `${D.cliente}/${id(999)}/factura.pdf`])));
  assert.equal(codigo, "23505");
  const otroPdf = await subir("pdf");
  const r = await leer(otroPdf, ORIGINAL);
  assert.equal(r.codigo, "23505"); // RN-04: el XML prevalece sobre el PDF
  assert.equal((await filas("select fuente from public.factura where uuid_fiscal = $1", [ORIGINAL.factura.uuid_fiscal]))[0].fuente, "xml");
});

test("E8: sin lectura de PDF que reemplazar, un XML repetido sigue rechazado", { skip: omitir }, async () => {
  const r = await leer(await subir("xml"), ORIGINAL);
  assert.equal(r.codigo, "23505");
  assert.equal((await filas("select count(*)::int as n from public.factura where uuid_fiscal = $1", [ORIGINAL.factura.uuid_fiscal]))[0].n, 1);
});

test("E8: la función solo la usa el servidor, y no acepta archivos de otro cliente", { skip: omitir }, async () => {
  const [{ archivo_id: archivo }] = await filas("select archivo_id from public.factura where uuid_fiscal = $1", [ORIGINAL.factura.uuid_fiscal]);
  const llamar = (cliente) => db.query("select public.reemplazar_lectura_pdf($1, $2, $3)", [cliente, ORIGINAL.factura.uuid_fiscal, archivo]);
  assert.equal(await codigoDe(() => como(D.contador, () => llamar(D.cliente))), "42501");
  assert.equal(await codigoDe(() => como(D.admin, () => llamar(D.cliente))), "42501");
  assert.notEqual(await codigoDe(() => servidor(() => llamar(D.otroCliente))), null);
});

// Script 57: con la misma hora en varias filas, el historial no repite estados ni cambia el orden. Se fuerzan los
// empates en muchos archivos porque el desempate anterior era por id (aleatorio) y fallaba solo a veces.
test("E9: dos filas a la misma hora quedan en orden de llegada y sin repetirse", { skip: omitir }, async () => {
  await preparar();
  for (let i = 0; i < 20; i++) {
    const archivo = await subir("xml");
    await db.query("delete from public.archivo_historial where archivo_id = $1", [archivo]);
    for (const estado of ["recibido", "leyendo", "leyendo", "por_revisar"]) {
      await db.query("insert into public.archivo_historial (archivo_id, estado, ocurrido_en) values ($1, $2, '2026-01-01T00:00:00Z')", [archivo, estado]);
    }
    assert.deepEqual((await historialDe(archivo)).map((h) => h.estado), ["recibido", "leyendo", "por_revisar"]);
  }
});
