// J2. Recibir facturas por un correo dedicado a cada cliente (RF-01, RF-03): reglas de src/lib/correo.ts.
// La base y el almacenamiento se simulan en memoria (simular()). La subida simulada aplica las mismas reglas que la
// real (src/app/clientes/[clienteId]/acciones.ts): tipo de archivo, CFDI válido y RFC del cliente como emisor o receptor.
// Las tablas y sus permisos se prueban aparte con Postgres en memoria: pruebas/correo-sql.test.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { zipSync } from "fflate";
import { clasificar } from "../src/lib/archivos.ts";
import { leerCfdi } from "../src/lib/cfdi.ts";
import {
  aliasDeDestinatarios, buzonCorreo, configCorreo, correoDeFormulario, correoDeJson, direccionDeAlias, esAlias,
  excedeLimites, generarAlias, idDeMensaje, MAX_ADJUNTOS_CORREO, recibirCorreo, secretoCoincide, secretoDeLaPeticion,
} from "../src/lib/correo.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const XML = new Uint8Array(readFileSync(join(RAIZ, "pruebas", "conjunto-resumen", "xml", "03-papeleria.xml")));
const FACTURA = leerCfdi(new TextDecoder().decode(XML));
const BUZON = { dominio: "facturas.despacho.mx", buzon: "facturas" };
const SECRETO = "s3creto-de-prueba-con-mas-de-24-caracteres";
const encabezados = (h) => ({ get: (n) => h[n] ?? null });
const b64 = (bytes) => Buffer.from(bytes).toString("base64");
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

// Base y almacenamiento en memoria: clientes con su alias, correos registrados, repositorio por cliente y bitácora.
function simular() {
  const base = { alias: new Map(), registros: [], repositorio: new Map(), bitacora: [] };
  const cliente = (id, rfc, activo = true) => {
    const alias = generarAlias();
    base.alias.set(alias, { id, despachoId: "despacho-1", rfc, razonSocial: `Cliente ${id}`, activo });
    base.repositorio.set(id, []);
    return direccionDeAlias(alias, BUZON);
  };
  const deps = {
    buscarCliente: async (alias) => base.alias.get(alias) ?? null,
    reservar: async (c, datos) => {
      if (base.registros.some((r) => r.clienteId === c.id && r.mensajeId === datos.mensajeId)) return null; // llave única
      base.registros.push({ id: String(base.registros.length + 1), clienteId: c.id, ...datos, estado: "procesando" });
      return base.registros.at(-1).id;
    },
    revisarZip: async (_c, nombre) => (nombre.includes("virus") ? "Rechazado por seguridad" : null),
    guardar: async (c, nombre, bytes) => {
      const clase = clasificar(nombre, bytes);
      if ("error" in clase) return { texto: clase.error, bien: false };
      const archivos = base.repositorio.get(c.id);
      if (clase.tipo !== "xml") {
        archivos.push({ nombre, tipo: clase.tipo, origen: "correo" });
        return { texto: "Guardado para revisión", bien: true };
      }
      const leido = leerCfdi(new TextDecoder().decode(bytes));
      if ("error" in leido) return { texto: leido.error, bien: false };
      const { rfc_emisor: emisor, rfc_receptor: receptor, uuid_fiscal: uuid } = leido.factura;
      if (![emisor, receptor].includes(c.rfc)) {
        return { texto: `El RFC del cliente (${c.rfc}) no es el emisor (${emisor}) ni el receptor (${receptor}) de la factura`, bien: false };
      }
      if (archivos.some((a) => a.uuid === uuid)) return { texto: "Ya está en el repositorio", bien: false };
      archivos.push({ nombre, tipo: "xml", origen: "correo", uuid });
      return { texto: "Leído y guardado", bien: true };
    },
    cerrar: async (id, estado, motivo, adjuntos) => {
      Object.assign(base.registros.find((r) => r.id === id), { estado, motivo, adjuntos });
    },
    bitacora: async (c, detalle) => { base.bitacora.push({ despacho: c.despachoId, ...detalle }); },
  };
  return { base, cliente, deps };
}

const correo = (para, extra = {}) => ({
  mensajeId: "<mensaje-1@proveedor.mx>",
  remitente: "Proveedor Demo <cobranza@proveedor.mx>",
  destinatarios: [para],
  asunto: "Factura de octubre",
  adjuntos: [{ nombre: "factura.xml", tipo: "application/xml", bytes: XML }],
  ...extra,
});

test("J2: el XML de prueba es un CFDI válido (si no, las pruebas no probarían nada)", () => {
  assert.ok(!("error" in FACTURA), FACTURA.error);
  assert.equal(FACTURA.factura.rfc_receptor, "CEJ190312AB1");
});

test("J2: la dirección de cada cliente es facturas+<alias>@<dominio>, con un alias al azar de 16 caracteres", () => {
  const alias = new Set(Array.from({ length: 200 }, generarAlias));
  assert.equal(alias.size, 200, "los alias no se repiten");
  for (const a of alias) assert.ok(esAlias(a), a);
  const uno = [...alias][0];
  assert.equal(direccionDeAlias(uno, BUZON), `facturas+${uno}@facturas.despacho.mx`);
  assert.equal(esAlias("abc"), false);
  assert.equal(esAlias("ABCDEFGHJKMNPQRS"), false);
  assert.equal(esAlias("abcdefghjkmnpqr1"), false, "sin 0, 1, i, l, o");
});

test("J2: de los destinatarios solo cuentan las direcciones de clientes de este sistema", () => {
  const a = generarAlias();
  const b = generarAlias();
  const destinatarios = [
    `Contabilidad <FACTURAS+${a.toUpperCase()}@Facturas.Despacho.MX>, otro@proveedor.mx`,
    `facturas+${b}@facturas.despacho.mx`,
    `facturas+${a}@facturas.despacho.mx`, // repetida
    `facturas+${a}@otro-dominio.mx`,
    `ventas+${b}@facturas.despacho.mx`,
    "facturas+corto@facturas.despacho.mx",
    "facturas@facturas.despacho.mx",
  ];
  assert.deepEqual(aliasDeDestinatarios(destinatarios, BUZON), [a, b]);
  assert.deepEqual(aliasDeDestinatarios(["nadie@ejemplo.mx"], BUZON), []);
});

test("J2: la configuración sale de las variables de entorno; sin dominio o con un secreto corto, queda desactivado", () => {
  assert.equal(configCorreo({}), null);
  assert.equal(configCorreo({ CORREO_ENTRANTE_DOMINIO: "facturas.despacho.mx", CORREO_ENTRANTE_SECRETO: "corto" }), null);
  assert.equal(configCorreo({ CORREO_ENTRANTE_DOMINIO: "sin-punto", CORREO_ENTRANTE_SECRETO: SECRETO }), null);
  assert.deepEqual(
    configCorreo({ CORREO_ENTRANTE_DOMINIO: " Facturas.Despacho.MX ", CORREO_ENTRANTE_SECRETO: SECRETO }),
    { dominio: "facturas.despacho.mx", buzon: "facturas", secreto: SECRETO },
  );
  assert.deepEqual(
    buzonCorreo({ CORREO_ENTRANTE_DOMINIO: "inbound.postmarkapp.com", CORREO_ENTRANTE_BUZON: "a1b2c3" }),
    { dominio: "inbound.postmarkapp.com", buzon: "a1b2c3" },
  );
});

test("J2: el secreto del webhook se compara completo y puede venir en cabecera, Authorization o la URL", () => {
  assert.equal(secretoCoincide(SECRETO, SECRETO), true);
  assert.equal(secretoCoincide(`${SECRETO}x`, SECRETO), false);
  assert.equal(secretoCoincide(SECRETO.slice(0, -1), SECRETO), false);
  assert.equal(secretoCoincide("", SECRETO), false);
  assert.equal(secretoCoincide(null, SECRETO), false);
  assert.equal(secretoCoincide("", ""), false);
  const url = "https://app.mx/api/correo/entrante";
  assert.equal(secretoDeLaPeticion(encabezados({ "x-correo-secreto": SECRETO }), url), SECRETO);
  assert.equal(secretoDeLaPeticion(encabezados({ authorization: `Bearer ${SECRETO}` }), url), SECRETO);
  assert.equal(secretoDeLaPeticion(encabezados({ authorization: `Basic ${b64(Buffer.from(`correo:${SECRETO}`))}` }), url), SECRETO);
  assert.equal(secretoDeLaPeticion(encabezados({}), `${url}?proveedor=sendgrid&secreto=${SECRETO}`), SECRETO);
  assert.equal(secretoDeLaPeticion(encabezados({}), url), null);
});

test("J2: los adaptadores de cada proveedor entregan el mismo correo normalizado", async () => {
  const para = `facturas+${generarAlias()}@facturas.despacho.mx`;
  const esperado = {
    mensajeId: "<id-1@proveedor.mx>", remitente: "cobranza@proveedor.mx", destinatarios: [para], asunto: "Factura",
    adjuntos: [{ nombre: "factura.xml", tipo: "application/xml", bytes: XML, enLinea: false }],
  };
  const comparar = (leido, nombre) => {
    assert.ok(!("error" in leido), `${nombre}: ${leido.error}`);
    assert.equal(leido.mensajeId, esperado.mensajeId, nombre);
    assert.ok(leido.remitente.includes("cobranza@proveedor.mx"), nombre);
    assert.ok(leido.destinatarios.includes(para), nombre);
    assert.equal(leido.asunto, "Factura", nombre);
    assert.equal(leido.adjuntos.length, 1, nombre);
    assert.equal(leido.adjuntos[0].nombre, "factura.xml", nombre);
    assert.equal(leido.adjuntos[0].enLinea, false, nombre);
    assert.deepEqual(Buffer.from(leido.adjuntos[0].bytes), Buffer.from(XML), nombre);
  };

  // Genérico (JSON).
  comparar(correoDeJson({
    mensajeId: "<id-1@proveedor.mx>", remitente: "cobranza@proveedor.mx", destinatarios: [para], asunto: "Factura",
    adjuntos: [{ nombre: "factura.xml", tipo: "application/xml", contenidoBase64: b64(XML) }],
  }), "genérico");

  // Postmark (JSON); el logotipo de la firma viene con ContentID.
  const postmark = correoDeJson({
    MessageID: "<id-1@proveedor.mx>", From: "Cobranza <cobranza@proveedor.mx>", FromFull: { Email: "cobranza@proveedor.mx" },
    To: para, ToFull: [{ Email: para, MailboxHash: "x" }], Subject: "Factura", OriginalRecipient: para,
    Attachments: [
      { Name: "factura.xml", Content: b64(XML), ContentType: "application/xml", ContentLength: XML.length },
      { Name: "logo.png", Content: b64(PNG), ContentType: "image/png", ContentID: "logo@firma" },
    ],
  });
  assert.equal(postmark.adjuntos[1].enLinea, true);
  postmark.adjuntos.pop();
  comparar(postmark, "Postmark");

  // SendGrid Inbound Parse (multipart).
  const sendgrid = new FormData();
  sendgrid.set("headers", "Received: by mx.sendgrid.net\nMessage-ID: <id-1@proveedor.mx>\nSubject: Factura\n");
  sendgrid.set("to", `Despacho <${para}>`);
  sendgrid.set("from", "Cobranza <cobranza@proveedor.mx>");
  sendgrid.set("subject", "Factura");
  sendgrid.set("envelope", JSON.stringify({ to: [para], from: "cobranza@proveedor.mx" }));
  sendgrid.set("attachments", "1");
  sendgrid.set("attachment-info", JSON.stringify({ attachment1: { filename: "factura.xml", name: "factura.xml", type: "application/xml" } }));
  sendgrid.set("attachment1", new File([XML], "blob", { type: "application/octet-stream" }));
  comparar(await correoDeFormulario(sendgrid), "SendGrid");

  // Mailgun (multipart).
  const mailgun = new FormData();
  mailgun.set("recipient", para);
  mailgun.set("sender", "cobranza@proveedor.mx");
  mailgun.set("from", "Cobranza <cobranza@proveedor.mx>");
  mailgun.set("subject", "Factura");
  mailgun.set("Message-Id", "<id-1@proveedor.mx>");
  mailgun.set("attachment-count", "1");
  mailgun.set("attachment-1", new File([XML], "factura.xml", { type: "application/xml" }));
  comparar(await correoDeFormulario(mailgun), "Mailgun");

  // Lo que no se entiende se rechaza con su motivo.
  assert.ok("error" in correoDeJson([]));
  assert.ok("error" in correoDeJson({ remitente: "a@b.mx" }), "sin destinatarios");
  assert.ok("error" in (await correoDeFormulario(new FormData())));
  assert.ok("error" in correoDeJson({}, "sendgrid"));
});

test("J2: un correo con un XML adjunto llega al repositorio del cliente correcto", async () => {
  const { base, cliente, deps } = simular();
  const deA = cliente("A", "CEJ190312AB1"); // receptor de la factura
  cliente("B", "PDE150101XY2"); // emisor: también es cliente, pero el correo no era para él
  const r = await recibirCorreo(correo(deA), BUZON, deps);

  assert.equal(r.length, 1);
  assert.equal(r[0].resultado, "recibido");
  assert.equal(r[0].clienteId, "A");
  assert.deepEqual(base.repositorio.get("A").map((a) => [a.nombre, a.origen]), [["factura.xml", "correo"]]);
  assert.deepEqual(base.repositorio.get("B"), [], "nada llega al repositorio de otro cliente");
  // Registro del correo, visible para el contador: remitente, asunto, estado y qué pasó con el adjunto.
  assert.equal(base.registros.length, 1);
  assert.deepEqual(
    { ...base.registros[0], adjuntos: base.registros[0].adjuntos.map((a) => [a.nombre, a.bien]) },
    {
      id: "1", clienteId: "A", mensajeId: "mensaje-1@proveedor.mx", remitente: "cobranza@proveedor.mx",
      asunto: "Factura de octubre", destinatario: deA, estado: "recibido", motivo: null, adjuntos: [["factura.xml", true]],
    },
  );
  // Bitácora con el remitente.
  assert.equal(base.bitacora.length, 1);
  assert.deepEqual(
    { ...base.bitacora[0], resultado: undefined },
    { despacho: "despacho-1", archivo: "factura.xml", resultado: undefined, origen: "correo", remitente: "cobranza@proveedor.mx", cliente_id: "A" },
  );
});

test("J2: un reintento del proveedor (mismo mensaje) no duplica nada", async () => {
  const { base, cliente, deps } = simular();
  const deA = cliente("A", "CEJ190312AB1");
  assert.equal((await recibirCorreo(correo(deA), BUZON, deps))[0].resultado, "recibido");
  assert.equal((await recibirCorreo(correo(deA), BUZON, deps))[0].resultado, "repetido");
  assert.equal(base.repositorio.get("A").length, 1);
  assert.equal(base.registros.length, 1);
  assert.equal(base.bitacora.length, 1);
  // Sin Message-ID, el identificador sale del contenido: el mismo correo da el mismo, otro correo da otro.
  const sinId = correo(deA, { mensajeId: null });
  assert.equal(idDeMensaje(sinId), idDeMensaje(correo(deA, { mensajeId: "" })));
  assert.notEqual(idDeMensaje(sinId), idDeMensaje(correo(deA, { mensajeId: null, asunto: "Otra factura" })));
  assert.match(idDeMensaje(sinId), /^sin-id:[0-9a-f]{64}$/);
});

test("J2: un correo a una dirección desconocida se descarta sin dejar rastro", async () => {
  const { base, cliente, deps } = simular();
  const deA = cliente("A", "CEJ190312AB1");
  const inventada = `facturas+${generarAlias()}@facturas.despacho.mx`;
  assert.deepEqual((await recibirCorreo(correo(inventada), BUZON, deps)).map((r) => r.resultado), ["desconocido"]);
  // Otro dominio, o sin alias: ni siquiera se busca.
  assert.deepEqual(await recibirCorreo(correo(deA.replace("facturas.despacho.mx", "otro.mx")), BUZON, deps), []);
  assert.deepEqual(await recibirCorreo(correo("facturas@facturas.despacho.mx"), BUZON, deps), []);
  // La dirección anterior, después de regenerarla, también es desconocida.
  base.alias.clear();
  assert.deepEqual((await recibirCorreo(correo(deA), BUZON, deps)).map((r) => r.resultado), ["desconocido"]);
  assert.equal(base.registros.length, 0);
  assert.equal(base.bitacora.length, 0);
  assert.deepEqual(base.repositorio.get("A"), []);
});

test("J2: rechazos con su motivo: cliente desactivado, límites, sin adjuntos y factura de otro RFC", async () => {
  const { base, cliente, deps } = simular();
  const inactivo = cliente("I", "CEJ190312AB1", false);
  const activo = cliente("A", "CEJ190312AB1");
  const ajeno = cliente("X", "XAXX010101000");
  const motivo = async (c) => {
    const [r] = await recibirCorreo(c, BUZON, deps);
    assert.equal(r.resultado, "rechazado");
    return r.motivo;
  };

  // H2: un cliente desactivado no recibe.
  assert.match(await motivo(correo(inactivo)), /desactivado/);
  assert.deepEqual(base.repositorio.get("I"), []);

  // Demasiados adjuntos.
  const muchos = Array.from({ length: MAX_ADJUNTOS_CORREO + 1 }, (_, i) => ({ nombre: `f${i}.xml`, tipo: "application/xml", bytes: XML }));
  assert.match(await motivo(correo(activo, { mensajeId: "muchos", adjuntos: muchos })), /21 adjuntos; el máximo es 20/);

  // Demasiado grande en total, y un archivo suelto de más de 20 MB.
  const pesado = (mb) => ({ nombre: "escaneo.pdf", tipo: "application/pdf", bytes: new Uint8Array(mb * 1024 * 1024) });
  assert.match(await motivo(correo(activo, { mensajeId: "pesado", adjuntos: [pesado(16), pesado(16)] })), /pasan de 30 MB/);
  assert.match(await motivo(correo(activo, { mensajeId: "grande", adjuntos: [pesado(21)] })), /escaneo\.pdf pasa de 20 MB/);
  assert.equal(excedeLimites(correo(activo)), null);

  // Sin adjuntos (o solo el logotipo de la firma).
  assert.match(await motivo(correo(activo, { mensajeId: "vacio", adjuntos: [] })), /no trae archivos adjuntos/);
  const logo = { nombre: "logo.png", tipo: "image/png", bytes: PNG, enLinea: true };
  assert.match(await motivo(correo(activo, { mensajeId: "logo", adjuntos: [logo] })), /no trae archivos adjuntos/);

  // Tipos que no son facturas.
  const nota = { nombre: "nota.docx", tipo: "application/msword", bytes: new Uint8Array([1, 2, 3]) };
  assert.match(await motivo(correo(activo, { mensajeId: "docx", adjuntos: [nota] })), /Ningún adjunto se pudo guardar/);
  assert.match(base.registros.at(-1).adjuntos[0].texto, /Tipo no permitido/);
  assert.deepEqual(base.repositorio.get("A"), [], "ningún rechazo guardó nada");

  // RN-03: la factura solo entra si el RFC del cliente es el emisor o el receptor.
  assert.match(await motivo(correo(ajeno)), /Ningún adjunto se pudo guardar/);
  assert.match(base.registros.at(-1).adjuntos[0].texto, /El RFC del cliente \(XAXX010101000\) no es el emisor/);
  assert.deepEqual(base.repositorio.get("X"), []);
  // Cada rechazo quedó registrado con su motivo, para que el contador lo vea.
  assert.ok(base.registros.every((r) => r.estado === "rechazado" && r.motivo));
});

test("J2: ZIP, imágenes y varios adjuntos: cada archivo sigue su camino y el correo queda recibido o en parte", async () => {
  const { base, cliente, deps } = simular();
  const deA = cliente("A", "CEJ190312AB1");
  const zip = zipSync({ "facturas/factura.xml": XML, "leeme.txt": new Uint8Array([104, 111, 108, 97]) });
  const [r] = await recibirCorreo(correo(deA, {
    adjuntos: [
      { nombre: "octubre.zip", tipo: "application/zip", bytes: zip },
      { nombre: "ticket.png", tipo: "image/png", bytes: PNG },
      { nombre: "logo.png", tipo: "image/png", bytes: PNG, enLinea: true },
    ],
  }), BUZON, deps);
  assert.equal(r.resultado, "parcial");
  assert.deepEqual(r.adjuntos.map((a) => [a.nombre, a.bien]), [
    ["octubre.zip → factura.xml", true],
    ["octubre.zip → leeme.txt", false],
    ["ticket.png", true],
  ]);
  assert.deepEqual(base.repositorio.get("A").map((a) => a.nombre), ["factura.xml", "ticket.png"]);
  assert.equal(base.bitacora.length, 3);

  // G3: un ZIP que el revisor rechaza no se abre.
  const [malo] = await recibirCorreo(correo(deA, {
    mensajeId: "virus", adjuntos: [{ nombre: "virus.zip", tipo: "application/zip", bytes: zip }],
  }), BUZON, deps);
  assert.equal(malo.resultado, "rechazado");
  assert.deepEqual(malo.adjuntos, [{ nombre: "virus.zip", texto: "Rechazado por seguridad", bien: false }]);
  // Un ZIP dañado se informa, no rompe el correo.
  const [roto] = await recibirCorreo(correo(deA, {
    mensajeId: "roto", adjuntos: [{ nombre: "roto.zip", tipo: "application/zip", bytes: new Uint8Array([1, 2, 3, 4]) }],
  }), BUZON, deps);
  assert.equal(roto.resultado, "rechazado");
  assert.equal(base.repositorio.get("A").length, 2);
});

test("J2: un correo dirigido a las direcciones de dos clientes se procesa para cada uno, con la regla del RFC", async () => {
  const { base, cliente, deps } = simular();
  const receptor = cliente("A", "CEJ190312AB1");
  const emisor = cliente("B", "PDE150101XY2");
  const ajeno = cliente("X", "XAXX010101000");
  const r = await recibirCorreo(correo(receptor, { destinatarios: [receptor, `${emisor}, ${ajeno}`] }), BUZON, deps);
  assert.deepEqual(r.map((x) => [x.clienteId, x.resultado]), [["A", "recibido"], ["B", "recibido"], ["X", "rechazado"]]);
  assert.equal(base.repositorio.get("A").length, 1);
  assert.equal(base.repositorio.get("B").length, 1);
  assert.equal(base.repositorio.get("X").length, 0);
});

test("J2: si falla la base al buscar o registrar, el error sale para que el proveedor reintente", async () => {
  const { cliente, deps } = simular();
  const deA = cliente("A", "CEJ190312AB1");
  await assert.rejects(recibirCorreo(correo(deA), BUZON, { ...deps, reservar: async () => { throw new Error("sin base"); } }), /sin base/);
  // Un archivo que falla al guardarse no tumba el correo: queda anotado.
  const [r] = await recibirCorreo(correo(deA), BUZON, { ...deps, guardar: async () => { throw new Error("almacenamiento"); } });
  assert.equal(r.resultado, "rechazado");
  assert.equal(r.adjuntos[0].texto, "No se pudo procesar el archivo");
});
