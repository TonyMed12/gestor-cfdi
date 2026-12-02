// D5. Exportación de todos los datos de un cliente (RF-50): el ZIP por partes y lo que lleva cada archivo.
// La ruta (src/app/clientes/[clienteId]/datos/exportar/route.ts) usa estas mismas funciones leyendo la base por lotes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { XMLValidator } from "fast-xml-parser";
import { strFromU8, unzipSync } from "fflate";
import {
  ENCABEZADO_ARCHIVOS, ENCABEZADO_CONCEPTOS, ENCABEZADO_FACTURAS, anioDeEmision, convieneComprimir, filaArchivo,
  filaFactura, filasACsv, filasConceptos, inicioCsv, leeme, libroFacturas, nombreEnZip, nombreZip, rutaEnZip,
} from "../src/lib/exportar-cliente.ts";
import { crearZip } from "../src/lib/zip-flujo.ts";

const factura = (cambios = {}) => ({
  uuid: "AAAAAAAA-0000-0000-0000-000000000001",
  emitidoEn: "2026-10-15T18:00:00Z",
  timbradoEn: "2026-10-15T18:05:00Z",
  periodo: "2026-10",
  estadoPeriodo: "cerrado",
  tipoComprobante: "I",
  relacion: "recibida",
  rfcEmisor: "AAA010101AAA",
  nombreEmisor: "Papelería Ñandú, S.A.",
  rfcReceptor: "CLI010101AAA",
  nombreReceptor: "Cliente",
  usoCfdi: "G03",
  formaPago: "03",
  metodoPago: "PUE",
  moneda: "MXN",
  subtotal: 1500,
  total: 1640,
  estadoSat: "vigente",
  fechaConsultaSat: "2026-10-16T12:00:00Z",
  estadoRevision: "clasificado",
  motivoExclusion: null,
  deducible: null,
  fuente: "xml",
  archivo: "archivos/2026-10/abcdef12-f.xml",
  conceptos: [
    {
      claveProdServ: "14111500", descripcion: "Hojas", cantidad: 2.5, unidad: "H87", importe: 1000, objetoImpuesto: "02",
      categoria: "Papelería", impuestos: [{ tipo: "trasladado", impuesto: "IVA", tasa: 0.16, importe: 160 }],
    },
    {
      claveProdServ: "80101500", descripcion: "=Asesoría", cantidad: 1, unidad: null, importe: 500, objetoImpuesto: "02",
      categoria: null,
      impuestos: [
        { tipo: "trasladado", impuesto: "IVA", tasa: 0.16, importe: 80 },
        { tipo: "retenido", impuesto: "ISR", tasa: 0.1, importe: 50 },
        { tipo: "retenido", impuesto: "IVA", tasa: 0.1067, importe: 50 },
      ],
    },
  ],
  ...cambios,
});

// Lee todo un flujo a un solo arreglo de bytes.
async function leerFlujo(flujo) {
  const partes = [];
  for await (const parte of flujo) partes.push(parte);
  const todo = new Uint8Array(partes.reduce((s, p) => s + p.byteLength, 0));
  let pos = 0;
  for (const p of partes) {
    todo.set(p, pos);
    pos += p.byteLength;
  }
  return todo;
}

test("D5: una fila por factura, con sus impuestos sumados, su retención y su archivo original", () => {
  const fila = filaFactura(factura());
  assert.equal(fila.length, ENCABEZADO_FACTURAS.length);
  const dato = (titulo) => fila[ENCABEZADO_FACTURAS.indexOf(titulo)];
  assert.equal(dato("Folio fiscal"), "AAAAAAAA-0000-0000-0000-000000000001");
  assert.equal(dato("Fecha de emisión"), "2026-10-15");
  assert.equal(dato("Estado del periodo"), "Cerrado");
  assert.equal(dato("Ingreso o gasto"), "Gasto");
  assert.equal(dato("IVA trasladado"), 240);
  assert.equal(dato("ISR retenido"), 50);
  assert.equal(dato("IVA retenido"), 50);
  assert.equal(dato("Total"), 1640);
  assert.equal(dato("Revisión"), "Aprobada");
  assert.equal(dato("Deducible"), "Según la categoría");
  assert.equal(dato("Categorías"), "Papelería; Sin categoría");
  assert.equal(dato("Conservar hasta"), "2032-04-30");
  assert.equal(dato("Archivo original"), "archivos/2026-10/abcdef12-f.xml");
});

test("D5: una fila por concepto; la cantidad no se redondea", () => {
  const filas = filasConceptos(factura());
  assert.equal(filas.length, 2);
  assert.ok(filas.every((f) => f.length === ENCABEZADO_CONCEPTOS.length));
  assert.equal(filas[0][ENCABEZADO_CONCEPTOS.indexOf("Cantidad")], "2.5");
  assert.equal(filas[1][ENCABEZADO_CONCEPTOS.indexOf("Categoría")], "Sin categoría");
  assert.equal(filas[1][ENCABEZADO_CONCEPTOS.indexOf("ISR retenido")], 50);
});

test("D5: el CSV por partes es un solo CSV válido, con BOM una sola vez y sin fórmulas", () => {
  const csv = inicioCsv(ENCABEZADO_CONCEPTOS) + filasACsv(filasConceptos(factura())) + filasACsv([]) + filasACsv(filasConceptos(factura()));
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.equal(csv.indexOf("﻿", 1), -1);
  const lineas = csv.trimEnd().split("\r\n");
  assert.equal(lineas.length, 5);
  assert.match(lineas[2], /,'=Asesoría,/); // un texto que empieza con = no se interpreta como fórmula
});

test("D5: el Excel de un año abre: dos hojas con XML válido", () => {
  const archivos = unzipSync(libroFacturas([factura(), factura({ uuid: "B", nombreEmisor: "<Cía> & \"hijos\"" })]));
  const hojas = Object.keys(archivos).filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  assert.equal(hojas.length, 2);
  for (const [nombre, bytes] of Object.entries(archivos)) {
    if (nombre.endsWith(".xml") || nombre.endsWith(".rels")) {
      assert.equal(XMLValidator.validate(strFromU8(bytes)), true, nombre);
    }
  }
  assert.match(strFromU8(archivos["xl/workbook.xml"]), /Facturas/);
  assert.match(strFromU8(archivos["xl/workbook.xml"]), /Conceptos/);
  assert.equal(anioDeEmision("2027-01-01T03:00:00Z"), "2026"); // 31 de diciembre a las 21:00, hora del centro
});

test("D5: cada archivo original tiene una ruta segura y única dentro del ZIP", () => {
  const a = { id: "abcdef12-0000-4000-8000-000000000001", rutaOriginal: "cliente/abcdef12/factura enero.xml", recibidoEn: "2026-02-01T03:00:00Z" };
  assert.equal(rutaEnZip(a), "archivos/2026-01/abcdef12-factura enero.xml");
  assert.notEqual(rutaEnZip(a), rutaEnZip({ ...a, id: "99999999-0000-4000-8000-000000000001" }));
  assert.equal(nombreEnZip("..\\..\\windows\\sys:tem?.xml"), "sys_tem_.xml");
  assert.equal(nombreEnZip("../../.oculto"), "_oculto");
  assert.equal(nombreEnZip(""), "archivo");
  assert.equal(convieneComprimir("xml"), true);
  assert.equal(convieneComprimir("pdf"), false);
  const completo = { ...a, tipo: "xml", estado: "clasificado", origen: "enlace", huella: "h", motivoError: null };
  assert.equal(filaArchivo(completo, true).length, ENCABEZADO_ARCHIVOS.length);
  assert.equal(filaArchivo(completo, false).at(-1), "No se pudo leer del almacenamiento");
});

test("D5: el LEEME dice qué hay, cuánto y qué archivos faltaron", () => {
  const texto = leeme({
    cliente: { razonSocial: "Cliente, S.A.", rfc: "CLI010101AAA" }, despacho: "Despacho", exportadoPor: "Ana",
    generado: new Date("2026-12-01T18:00:00Z"), facturas: 12, conceptos: 30, periodos: ["2026-10", "2026-11"],
    archivos: 14, archivosFaltantes: ["archivos/2026-10/abcdef12-x.pdf"], conBitacora: false,
  });
  assert.match(texto, /Cliente, S\.A\. \(RFC CLI010101AAA\)/);
  assert.match(texto, /12 factura\(s\)/);
  assert.match(texto, /13 de 14 archivo\(s\) originales/);
  assert.match(texto, /2026-10, 2026-11/);
  assert.match(texto, /no se pudieron leer del almacenamiento \(1\)/);
  assert.match(texto, /abcdef12-x\.pdf/);
  assert.match(texto, /La bitácora no se incluye/);
  assert.equal(nombreZip("cli-010101/aaa", new Date("2026-12-02T03:00:00Z")), "datos-CLI010101AAA-2026-12-01.zip");
});

test("D5: el ZIP por partes se abre y trae cada archivo completo, comprimido o no", async () => {
  const zip = crearZip();
  const grande = new Uint8Array(3 * 1024 * 1024).map((_, i) => i % 251);
  const escribir = (async () => {
    const csv = zip.abrir("facturas/facturas.csv");
    await csv.escribir(inicioCsv(["A", "B"]));
    for (let i = 0; i < 50; i++) await csv.escribir(filasACsv([[`fila ${i}`, i]]));
    await csv.cerrar();
    await zip.archivo("archivos/2026-10/a.pdf", grande, { comprimir: false });
    await zip.archivo("vacio.txt", "");
    await zip.archivo("LEEME.txt", "Hola, ñandú");
    await zip.terminar();
  })();
  const [bytes] = await Promise.all([leerFlujo(zip.flujo), escribir]);
  assert.equal(bytes.byteLength, zip.bytesEscritos());
  const archivos = unzipSync(bytes);
  assert.deepEqual(Object.keys(archivos).sort(), ["LEEME.txt", "archivos/2026-10/a.pdf", "facturas/facturas.csv", "vacio.txt"]);
  assert.equal(strFromU8(archivos["LEEME.txt"]), "Hola, ñandú");
  assert.equal(archivos["vacio.txt"].byteLength, 0);
  assert.deepEqual(archivos["archivos/2026-10/a.pdf"], grande);
  assert.equal(strFromU8(archivos["facturas/facturas.csv"]).trimEnd().split("\r\n").length, 51);
});

test("D5: el ZIP no deja entrar dos archivos con el mismo nombre", async () => {
  const zip = crearZip();
  await zip.archivo("a.txt", "1");
  await assert.rejects(() => zip.archivo("a.txt", "2"), /Nombre repetido/);
});

test("D5: el ZIP frena al que escribe hasta que alguien lee (no se acumula todo en memoria)", async () => {
  const zip = crearZip();
  let escritos = 0;
  const escribir = (async () => {
    for (let i = 0; i < 12; i++) {
      await zip.archivo(`archivos/${i}.bin`, new Uint8Array(2 * 1024 * 1024), { comprimir: false });
      escritos += 1;
    }
    await zip.terminar();
  })();
  await new Promise((r) => setTimeout(r, 50));
  // 24 MB por escribir y nadie leyendo: se detuvo cerca del tope de 8 MB en cola.
  assert.ok(escritos < 12, `escribió ${escritos} archivos sin que nadie leyera`);
  assert.ok(zip.bytesEscritos() < 14 * 1024 * 1024, `acumuló ${zip.bytesEscritos()} bytes`);
  const [bytes] = await Promise.all([leerFlujo(zip.flujo), escribir]);
  assert.equal(Object.keys(unzipSync(bytes)).length, 12);
});

test("D5: si la exportación falla a medias, la descarga se corta con error (no llega un ZIP que parezca completo)", async () => {
  const zip = crearZip();
  await zip.archivo("a.txt", "1");
  zip.fallar(new Error("se cayó la base"));
  await assert.rejects(() => leerFlujo(zip.flujo), /se cayó la base/);
});
