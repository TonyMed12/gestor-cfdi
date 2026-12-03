import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { camposSat, consultarEstadoSat, expresionSat, interpretarEstado } from "../src/lib/sat.ts";

const respuesta = (estado) =>
  `<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><ConsultaResponse xmlns="http://tempuri.org/"><ConsultaResult xmlns:a="http://x">` +
  `<a:CodigoEstatus>S - Comprobante obtenido satisfactoriamente.</a:CodigoEstatus><a:Estado>${estado}</a:Estado></ConsultaResult></ConsultaResponse></s:Body></s:Envelope>`;

test("arma la expresión como el código QR: total con 10 enteros y 6 decimales y 8 caracteres del sello", () => {
  const e = expresionSat({ uuid: "U", rfcEmisor: "AAA010101AAA", rfcReceptor: "BBB010101BBB", total: "9977.96", sello: "abcdefghijklmnopqrst12345678" });
  assert.equal(e, "?id=U&re=AAA010101AAA&rr=BBB010101BBB&tt=0000009977.960000&fe=12345678");
});

test("arma bien totales enteros, con muchos decimales y sin sello", () => {
  const base = { uuid: "U", rfcEmisor: "A", rfcReceptor: "B", sello: null };
  assert.match(expresionSat({ ...base, total: "100" }), /tt=0000000100\.000000$/);
  assert.match(expresionSat({ ...base, total: "1.123456789" }), /tt=0000000001\.123456$/);
  assert.doesNotMatch(expresionSat({ ...base, total: "1" }), /fe=/);
});

test("interpreta los tres estados del SAT", () => {
  assert.equal(interpretarEstado(respuesta("Vigente")), "vigente");
  assert.equal(interpretarEstado(respuesta("Cancelado")), "cancelada");
  assert.equal(interpretarEstado(respuesta("No Encontrado")), "no_encontrada");
});

test("una respuesta rara o vacía no se confunde con un estado", () => {
  assert.equal(interpretarEstado(respuesta("Otra cosa")), null);
  assert.equal(interpretarEstado(""), null);
  assert.equal(interpretarEstado("<html>Error 500</html>"), null);
});

// F1. Consulta automática y reintentos, con un SAT simulado (servidor local que contesta como el servicio del SAT).
// - SAT apagado (no contesta, contesta con error o con una página de mantenimiento): se intenta tres veces y la
//   factura queda sin consultar (estado y fecha vacíos).
// - SAT activo: el estado queda guardado con la fecha de la consulta (también en la base: PGlite con los scripts).
const FACTURA = { uuid: "6B3F0F0E-1111-4222-8333-444455556666", rfcEmisor: "AAA010101AAA", rfcReceptor: "ÑBB&010101BB1", total: "116.00", sello: "x".repeat(40) };
const RAPIDO = { esperaMs: 5, tiempoMs: 300 };

// Levanta el SAT simulado; `responder(n)` decide qué contesta en la petición número n.
async function satSimulado(responder) {
  const recibidas = [];
  const servidor = createServer((req, res) => {
    let cuerpo = "";
    req.setEncoding("utf8");
    req.on("data", (d) => (cuerpo += d));
    req.on("end", () => {
      recibidas.push({ cuerpo, accion: req.headers.soapaction });
      const r = responder(recibidas.length);
      if (r === "colgar") return req.socket.destroy();
      if (r === "callar") return; // nunca contesta: se agota el tiempo
      res.writeHead(r.status ?? 200, { "Content-Type": "text/xml; charset=utf-8" });
      res.end(r.texto);
    });
  });
  await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
  return {
    url: `http://127.0.0.1:${servidor.address().port}/ConsultaCFDIService.svc`,
    recibidas,
    cerrar: () => new Promise((ok) => { servidor.closeAllConnections(); servidor.close(ok); }),
  };
}

test("F1: SAT activo → devuelve el estado en un solo intento y manda la expresión de la factura", async () => {
  const sat = await satSimulado(() => ({ texto: respuesta("Vigente") }));
  try {
    assert.equal(await consultarEstadoSat(FACTURA, { url: sat.url, ...RAPIDO }), "vigente");
    assert.equal(sat.recibidas.length, 1);
    assert.equal(sat.recibidas[0].accion, "http://tempuri.org/IConsultaCFDIService/Consulta");
    // El RFC con & viaja escapado dentro del XML; la Ñ, tal cual en UTF-8.
    assert.ok(
      sat.recibidas[0].cuerpo.includes("?id=6B3F0F0E-1111-4222-8333-444455556666&amp;re=AAA010101AAA&amp;rr=ÑBB&amp;010101BB1&amp;tt=0000000116.000000&amp;fe=xxxxxxxx<"),
      sat.recibidas[0].cuerpo,
    );
  } finally { await sat.cerrar(); }
});

test("F1: SAT activo → el estado se guarda con la fecha de la consulta", async () => {
  const sat = await satSimulado(() => ({ texto: respuesta("Cancelado") }));
  try {
    const estado = await consultarEstadoSat(FACTURA, { url: sat.url, ...RAPIDO });
    const ahora = new Date("2026-12-01T18:30:00.000Z");
    assert.deepEqual(camposSat(estado, ahora), { estado_sat: "cancelada", fecha_consulta_sat: "2026-12-01T18:30:00.000Z" });
  } finally { await sat.cerrar(); }
});

for (const [caso, responder] of [
  ["contesta con error 503", () => ({ status: 503, texto: "Service Unavailable" })],
  ["corta la conexión", () => "colgar"],
  ["no contesta (tiempo agotado)", () => "callar"],
  ["contesta una página de mantenimiento", () => ({ texto: "<html><body>Sitio en mantenimiento</body></html>" })],
]) {
  test(`F1: SAT apagado (${caso}) → reintenta tres veces y la factura queda sin consultar`, async () => {
    const sat = await satSimulado(responder);
    try {
      const estado = await consultarEstadoSat(FACTURA, { url: sat.url, ...RAPIDO });
      assert.equal(estado, null);
      assert.equal(sat.recibidas.length, 3, "deben ser exactamente tres intentos");
      assert.deepEqual(camposSat(estado), { estado_sat: null, fecha_consulta_sat: null });
    } finally { await sat.cerrar(); }
  });
}

test("F1: SAT apagado (nadie escucha en el puerto) → queda sin consultar", async () => {
  const sat = await satSimulado(() => ({ texto: "" }));
  await sat.cerrar();
  assert.equal(await consultarEstadoSat(FACTURA, { url: sat.url, ...RAPIDO }), null);
});

test("F1: si el SAT falla dos veces y contesta a la tercera, se usa esa respuesta", async () => {
  const sat = await satSimulado((n) => (n < 3 ? { status: 500, texto: "error" } : { texto: respuesta("Vigente") }));
  try {
    assert.equal(await consultarEstadoSat(FACTURA, { url: sat.url, ...RAPIDO }), "vigente");
    assert.equal(sat.recibidas.length, 3);
  } finally { await sat.cerrar(); }
});

test("F1: no reintenta cuando el SAT sí contestó: \"no encontrada\" o un código propio sin estado", async () => {
  const noEncontrado = await satSimulado(() => ({ texto: respuesta("No Encontrado") }));
  const invalida = await satSimulado(() => ({
    texto: `<s:Envelope><s:Body><ConsultaResult xmlns:a="http://x"><a:CodigoEstatus>N - 601: La expresión impresa proporcionada no es válida.</a:CodigoEstatus><a:Estado/></ConsultaResult></s:Body></s:Envelope>`,
  }));
  try {
    assert.equal(await consultarEstadoSat(FACTURA, { url: noEncontrado.url, ...RAPIDO }), "no_encontrada");
    assert.equal(noEncontrado.recibidas.length, 1);
    assert.equal(await consultarEstadoSat(FACTURA, { url: invalida.url, ...RAPIDO }), null);
    assert.equal(invalida.recibidas.length, 1);
  } finally { await noEncontrado.cerrar(); await invalida.cerrar(); }
});

test("F1: la espera entre intentos crece (1×, 2×) y no hay espera después del último", async () => {
  const sat = await satSimulado(() => ({ status: 500, texto: "" }));
  try {
    const inicio = Date.now();
    await consultarEstadoSat(FACTURA, { url: sat.url, esperaMs: 60, tiempoMs: 300 });
    const duracion = Date.now() - inicio;
    assert.ok(duracion >= 170, `tardó ${duracion} ms; se esperaban al menos 180 de espera`);
    assert.ok(duracion < 900, `tardó ${duracion} ms: no debe esperar después del último intento`);
  } finally { await sat.cerrar(); }
});

// En la base (PGlite con los scripts de supabase/): lo que hace el servidor al subir una factura.
// guardar_factura del script 18 no guarda el estado ante el SAT (defecto encontrado en F1); el servidor lo guarda
// después con camposSat. Si el SAT no respondió, no se guarda nada y la factura queda sin consultar.
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const idn = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test("F1: en la base, la factura queda con estado y fecha si el SAT respondió, y sin consultar si no", { skip: PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)" }, async () => {
  const db = new PGlite();
  await db.exec(readFileSync(join(RAIZ, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  const dir = join(RAIZ, "supabase");
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  const D = { despacho: idn(1), admin: idn(11), cliente: idn(21) };
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [D.admin]);
  await db.exec(`
    insert into public.despacho (id, nombre, rfc) values ('${D.despacho}', 'Despacho', 'DDD010101DDD');
    insert into auth.users (id) values ('${D.admin}');
    insert into public.usuario (id, despacho_id, nombre, correo, rol) values ('${D.admin}', '${D.despacho}', 'Admin', 'a@x.mx', 'administrador');
    insert into public.clientes (id, despacho_id, razon_social, rfc) values ('${D.cliente}', '${D.despacho}', 'Cliente', 'BBB010101BBB');
  `);
  await db.query("select set_config('request.jwt.claim.sub', '', false)");
  await db.exec("set role service_role"); // como el servidor, con la clave de servicio

  const subir = async (n, sat) => {
    const archivo = idn(100 + n);
    await db.exec(`insert into public.archivo (id, cliente_id, subido_por, tipo, huella_sha256, ruta_original, estado)
      values ('${archivo}', '${D.cliente}', '${D.admin}', 'xml', '${String(n).repeat(64)}', '${D.cliente}/${archivo}/f.xml', 'leyendo')`);
    const factura = {
      uuid_fiscal: idn(200 + n), tipo_comprobante: "I", relacion: "recibida", rfc_emisor: "AAA010101AAA", rfc_receptor: "BBB010101BBB",
      uso_cfdi: "G03", forma_pago: "03", metodo_pago: "PUE", subtotal: "100.00", total: "116.00", moneda: "MXN",
      emitido_en: "2026-11-15T12:00:00", timbrado_en: "2026-11-15T12:01:00", motivo_exclusion: null, ...camposSat(sat),
    };
    await db.query("select public.guardar_factura($1, $2::jsonb, '[]'::jsonb)", [archivo, JSON.stringify(factura)]);
    // Igual que src/app/clientes/[clienteId]/acciones.ts después de guardar.
    if (sat) {
      const c = camposSat(sat);
      await db.query("update public.factura set estado_sat = $1, fecha_consulta_sat = $2 where archivo_id = $3", [c.estado_sat, c.fecha_consulta_sat, archivo]);
    }
    return (await db.query("select estado_sat, fecha_consulta_sat, estado_revision from public.factura where archivo_id = $1", [archivo])).rows[0];
  };

  const activo = await satSimulado(() => ({ texto: respuesta("Vigente") }));
  const apagado = await satSimulado(() => ({ status: 503, texto: "" }));
  try {
    const antes = Date.now();
    const conSat = await subir(1, await consultarEstadoSat(FACTURA, { url: activo.url, ...RAPIDO }));
    assert.equal(conSat.estado_sat, "vigente");
    assert.ok(Math.abs(new Date(conSat.fecha_consulta_sat).getTime() - antes) < 60_000, "la fecha de la consulta es la de ahora");

    const sinSat = await subir(2, await consultarEstadoSat(FACTURA, { url: apagado.url, ...RAPIDO }));
    assert.equal(apagado.recibidas.length, 3);
    assert.deepEqual({ e: sinSat.estado_sat, f: sinSat.fecha_consulta_sat, r: sinSat.estado_revision }, { e: null, f: null, r: "por_revisar" });
  } finally { await activo.cerrar(); await apagado.cerrar(); await db.close(); }
});
