// I2. Aviso al cliente de faltantes e ilegibles: texto claro, sin notas internas (RN-08), enlaces y envío.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  enlaceMailto, enlaceWhatsapp, enviarAviso, ilegibleParaCliente, LARGO_MAXIMO_ENLACE, recortarParaEnlace, redactarAviso,
} from "../src/lib/avisos.ts";

const archivo = (extra = {}) => ({
  id: "a1", tipo: "xml", estado: "error", motivo_error: "Faltan datos del comprobante: Total", ruta_original: "cli/a1/factura enero.xml",
  recibido_en: "2026-11-20T15:00:00Z", tieneFactura: false, ...extra,
});
const faltante = (n) => ({
  tipo: "pdf_sin_xml", clienteId: "c1", facturaId: `f${n}`, archivoId: `a${n}`, uuid: `UUID-${n}`,
  motivo: "NOTA INTERNA: se leyó del PDF", paraCliente: `Factura de Proveedor ${n} por $100.00 del 1 de noviembre de 2026 (folio fiscal UUID-${n}): tenemos el PDF, falta el archivo XML.`,
  fecha: "2026-11-01",
});

test("un archivo con error de lectura va en el aviso, sin el motivo interno", () => {
  const i = ilegibleParaCliente(archivo());
  assert.equal(i.paraCliente, "Archivo \"factura enero.xml\" (recibido el 20/11/2026): no se pudo leer como factura (CFDI).");
  assert.doesNotMatch(i.paraCliente, /Faltan datos del comprobante/);
});

test("cada tipo de problema se explica en palabras del cliente", () => {
  const texto = (extra) => ilegibleParaCliente(archivo(extra))?.paraCliente ?? null;
  assert.match(texto({ motivo_error: "El RFC del cliente (AAA) no es el emisor (BBB) ni el receptor (CCC) de la factura" }), /el RFC de la factura no coincide con el tuyo/);
  assert.doesNotMatch(texto({ motivo_error: "El RFC del cliente (AAA) no es el emisor (BBB) ni el receptor (CCC) de la factura" }), /BBB|CCC/);
  assert.match(texto({ motivo_error: "No se pudo abrir el archivo para leerlo" }), /dañado o incompleto/);
  assert.match(texto({ tipo: "pdf", estado: "por_revisar", motivo_error: null }), /no pudimos leer los datos de la factura en el PDF/);
  assert.match(texto({ tipo: "imagen", estado: "por_revisar", motivo_error: null }), /en la foto/);
  assert.match(texto({ tipo: "pdf", motivo_error: "No se pudo guardar la factura leída del PDF" }), /no se pudo leer\.$/);
});

test("no van en el aviso: archivos con factura, errores internos y archivos en proceso", () => {
  assert.equal(ilegibleParaCliente(archivo({ tieneFactura: true, motivo_error: "Cancelada ante el SAT" })), null);
  assert.equal(ilegibleParaCliente(archivo({ motivo_error: "Reemplazado por el XML de la misma factura" })), null);
  assert.equal(ilegibleParaCliente(archivo({ motivo_error: "Esta factura ya está en el repositorio de este cliente (mismo UUID fiscal)" })), null);
  assert.equal(ilegibleParaCliente(archivo({ motivo_error: "Ya está en el repositorio como XML de esta factura" })), null);
  assert.equal(ilegibleParaCliente(archivo({ estado: "recibido", motivo_error: null })), null);
  assert.equal(ilegibleParaCliente(archivo({ estado: "por_revisar", tipo: "xml", motivo_error: null })), null);
});

test("el aviso lista faltantes e ilegibles en lenguaje claro y sin notas internas (RN-08)", () => {
  const aviso = redactarAviso({
    despacho: "Despacho Ruiz", cliente: "Ferretería La Paz SA",
    faltantes: [faltante(1), faltante(2)], ilegibles: [ilegibleParaCliente(archivo())],
  });
  assert.equal(aviso.asunto, "Despacho Ruiz: necesitamos 3 documentos de Ferretería La Paz SA");
  assert.deepEqual({ f: aviso.faltantes, i: aviso.ilegibles }, { f: 2, i: 1 });
  assert.equal(aviso.texto, [
    "Hola, Ferretería La Paz SA:",
    "",
    "Te escribimos de Despacho Ruiz. Al revisar tus facturas encontramos documentos que necesitamos para completar tu contabilidad.",
    "",
    "Nos faltan 2 facturas:",
    "1. Factura de Proveedor 1 por $100.00 del 1 de noviembre de 2026 (folio fiscal UUID-1): tenemos el PDF, falta el archivo XML.",
    "2. Factura de Proveedor 2 por $100.00 del 1 de noviembre de 2026 (folio fiscal UUID-2): tenemos el PDF, falta el archivo XML.",
    "",
    "No pudimos leer 1 archivo que nos enviaste:",
    "1. Archivo \"factura enero.xml\" (recibido el 20/11/2026): no se pudo leer como factura (CFDI).",
    "",
    "¿Qué necesitamos? El archivo XML de cada factura (es el que te envía quien la emite, junto con el PDF). Puedes mandarlo por el medio de siempre.",
    "",
    "Gracias.",
    "Despacho Ruiz",
  ].join("\n"));
  assert.doesNotMatch(aviso.texto, /NOTA INTERNA|Faltan datos del comprobante|categor|sugerencia|deducible/i);
});

test("singular, solo faltantes, y sin nada que pedir no hay aviso", () => {
  const aviso = redactarAviso({ despacho: "", cliente: "Ana", faltantes: [faltante(1)], ilegibles: [] });
  assert.match(aviso.asunto, /^tu despacho contable: necesitamos 1 documento de Ana$/);
  assert.match(aviso.texto, /Nos falta 1 factura:/);
  assert.doesNotMatch(aviso.texto, /No pudimos leer/);
  assert.equal(redactarAviso({ despacho: "D", cliente: "Ana", faltantes: [], ilegibles: [] }), null);
});

test("mailto: lleva asunto y texto codificados; el correo solo si es válido", () => {
  const aviso = { asunto: "Asunto & más", texto: "Línea 1\nLínea 2 ¿sí?" };
  assert.equal(enlaceMailto(aviso, "cliente@ejemplo.mx"), "mailto:cliente@ejemplo.mx?subject=Asunto%20%26%20m%C3%A1s&body=L%C3%ADnea%201%0AL%C3%ADnea%202%20%C2%BFs%C3%AD%3F");
  assert.ok(enlaceMailto(aviso).startsWith("mailto:?subject="));
  assert.ok(enlaceMailto(aviso, "a@b.mx?bcc=otro@x.mx").startsWith("mailto:?subject="), "no se cuelan parámetros por el correo");
});

test("WhatsApp: con 10 dígitos agrega la lada de México; sin teléfono deja elegir el contacto", () => {
  const aviso = { texto: "Hola ¿qué tal?" };
  assert.equal(enlaceWhatsapp(aviso, "(55) 1234-5678"), "https://wa.me/525512345678?text=Hola%20%C2%BFqu%C3%A9%20tal%3F");
  assert.ok(enlaceWhatsapp(aviso, "+52 1 55 1234 5678").startsWith("https://wa.me/5215512345678?"));
  assert.ok(enlaceWhatsapp(aviso).startsWith("https://wa.me/?text="));
  assert.ok(enlaceWhatsapp(aviso, "123").startsWith("https://wa.me/?text="));
});

test("un aviso muy largo se recorta en los enlaces por líneas completas y lo dice", () => {
  const largo = Array.from({ length: 200 }, (_, i) => `${i + 1}. Factura número ${i + 1} del proveedor`).join("\n");
  const corto = recortarParaEnlace(largo);
  assert.ok(corto.length <= LARGO_MAXIMO_ENLACE);
  assert.match(corto, /\n…\n\(La lista completa va en un mensaje aparte\.\)$/);
  assert.match(corto.split("\n").at(-3), /^\d+\. Factura número \d+ del proveedor$/);
  assert.equal(recortarParaEnlace("corto"), "corto");
});

test("enviarAviso sin proveedor: no se da por enviado y devuelve los enlaces para mandarlo a mano", async () => {
  const aviso = redactarAviso({ despacho: "D", cliente: "Ana", faltantes: [faltante(1)], ilegibles: [] });
  const r = await enviarAviso(aviso, { correo: "ana@x.mx", telefono: "5512345678" });
  assert.deepEqual({ e: r.enviado, m: r.medio }, { e: false, m: "manual" });
  assert.ok(r.mailto.startsWith("mailto:ana@x.mx?") && r.whatsapp.startsWith("https://wa.me/525512345678?"));
});

test("enviarAviso con un proveedor de correo (para conectarlo después): lo usa y reporta sus fallas", async () => {
  const aviso = redactarAviso({ despacho: "D", cliente: "Ana", faltantes: [faltante(1)], ilegibles: [] });
  const enviados = [];
  const proveedor = { enviar: async (m) => { enviados.push(m); return { ok: true }; } };
  const bien = await enviarAviso(aviso, { correo: "ana@x.mx" }, proveedor);
  assert.deepEqual({ e: bien.enviado, m: bien.medio }, { e: true, m: "proveedor" });
  assert.deepEqual(enviados, [{ para: "ana@x.mx", asunto: aviso.asunto, texto: aviso.texto }]);

  const sinCorreo = await enviarAviso(aviso, {}, proveedor);
  assert.equal(sinCorreo.enviado, false);
  assert.match(sinCorreo.error, /no tiene correo/);
  const falla = await enviarAviso(aviso, { correo: "ana@x.mx" }, { enviar: async () => ({ ok: false, error: "Buzón lleno" }) });
  assert.deepEqual({ e: falla.enviado, x: falla.error }, { e: false, x: "Buzón lleno" });
  const caido = await enviarAviso(aviso, { correo: "ana@x.mx" }, { enviar: async () => { throw new Error("red"); } });
  assert.equal(caido.enviado, false);
  assert.match(caido.error, /no respondió/);
});
