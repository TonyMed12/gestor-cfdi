// E3 (RF-02, S1-09): un ZIP con varias facturas se abre y cada archivo se procesa por separado; los que no
// sirven se reportan con su motivo y no detienen a los demás.
// La pantalla (SubirArchivos.tsx) hace: extraerZip → por cada archivo, clasificar → guardar → leer el XML.
// Aquí se prueba ese mismo camino con las funciones que usa, sin navegador ni base.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { strToU8, zipSync } from "fflate";
import { clasificar, extraerZip } from "../src/lib/archivos.ts";
import { leerCfdi } from "../src/lib/cfdi.ts";

const carpeta = new URL("./conjunto-referencia/xml/", import.meta.url);
const cincoXml = readdirSync(carpeta).filter((n) => n.endsWith(".xml")).slice(0, 5)
  .map((n) => ({ nombre: n, bytes: new Uint8Array(readFileSync(new URL(n, carpeta))) }));
const zipDe = (entradas, opciones = {}) => zipSync(Object.fromEntries(entradas.map((e) => [e.nombre, e.bytes])), opciones);
const PDF = strToU8("%PDF-1.4\n%%EOF\n");

// Lo que hace la pantalla con un ZIP: una fila por archivo, con su resultado.
function procesarZip(bytes) {
  const zip = extraerZip(bytes);
  if ("error" in zip) return { error: zip.error };
  const filas = zip.rechazados.map((r) => ({ nombre: r.nombre, bien: false, texto: r.motivo }));
  for (const a of zip.archivos) {
    const clase = clasificar(a.nombre, a.bytes);
    if ("error" in clase) filas.push({ nombre: a.nombre, bien: false, texto: clase.error });
    else if (clase.tipo !== "xml") filas.push({ nombre: a.nombre, bien: true, texto: `Guardado (${clase.tipo})` });
    else {
      const leido = leerCfdi(new TextDecoder().decode(a.bytes));
      filas.push("error" in leido ? { nombre: a.nombre, bien: false, texto: leido.error } : { nombre: a.nombre, bien: true, texto: leido.factura.uuid_fiscal });
    }
  }
  return { filas };
}

test("un ZIP con cinco XML da cinco archivos, cada uno leído por separado", () => {
  const zip = extraerZip(zipDe(cincoXml));
  assert.equal(zip.error, undefined);
  assert.equal(zip.archivos.length, 5);
  assert.deepEqual(zip.rechazados, []);
  assert.deepEqual(zip.archivos.map((a) => a.nombre).sort(), cincoXml.map((x) => x.nombre).sort());
  for (const a of zip.archivos) assert.deepEqual(a.bytes, cincoXml.find((x) => x.nombre === a.nombre).bytes);

  const { filas } = procesarZip(zipDe(cincoXml));
  assert.equal(filas.filter((f) => f.bien).length, 5);
  assert.equal(new Set(filas.map((f) => f.texto)).size, 5, "cinco UUID distintos");
});

test("los no válidos se reportan con su motivo y los válidos siguen", () => {
  const { filas } = procesarZip(zipDe([
    ...cincoXml,
    { nombre: "notas.txt", bytes: strToU8("hola") },
    { nombre: "vacio.xml", bytes: new Uint8Array(0) },
    { nombre: "falso.xml", bytes: strToU8("esto no es xml") },
    { nombre: "otro.xml", bytes: strToU8("<catalogo/>") },
    { nombre: "factura.pdf", bytes: PDF },
  ]));
  const de = (nombre) => filas.find((f) => f.nombre === nombre);
  assert.equal(filas.length, 10);
  assert.equal(filas.filter((f) => f.bien).length, 6); // cinco XML y el PDF
  assert.equal(de("notas.txt").texto, "Tipo no permitido (solo XML, PDF, JPG, PNG o ZIP)");
  assert.equal(de("vacio.xml").texto, "El archivo está vacío");
  assert.equal(de("falso.xml").texto, "El contenido no corresponde a su extensión");
  assert.equal(de("otro.xml").texto, "No es un CFDI: no tiene el nodo Comprobante");
});

test("carpetas, subcarpetas y archivos de sistema de macOS: se usan los nombres sin ruta", () => {
  const zip = extraerZip(zipDe([
    { nombre: "octubre/", bytes: new Uint8Array(0) },
    { nombre: `octubre/${cincoXml[0].nombre}`, bytes: cincoXml[0].bytes },
    { nombre: `octubre\\emitidas\\${cincoXml[1].nombre}`, bytes: cincoXml[1].bytes },
    { nombre: `__MACOSX/octubre/._${cincoXml[0].nombre}`, bytes: strToU8("basura") },
  ]));
  assert.deepEqual(zip.archivos.map((a) => a.nombre).sort(), [cincoXml[0].nombre, cincoXml[1].nombre].sort());
  assert.deepEqual(zip.rechazados, []);
});

test("dos archivos con el mismo nombre en carpetas distintas: salen los dos", () => {
  const zip = extraerZip(zipDe([
    { nombre: "a/factura.xml", bytes: cincoXml[0].bytes },
    { nombre: "b/factura.xml", bytes: cincoXml[1].bytes },
  ]));
  assert.equal(zip.archivos.length, 2);
  assert.notDeepEqual(zip.archivos[0].bytes, zip.archivos[1].bytes);
});

// Busca el contenido de una entrada dentro del ZIP (después de su encabezado local) para alterarlo.
function posicionDeDatos(zip, nombre) {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const buscado = strToU8(nombre);
  for (let i = 0; i + 30 < zip.length; i++) {
    if (v.getUint32(i, true) !== 0x04034b50) continue;
    const largo = v.getUint16(i + 26, true);
    if (largo === buscado.length && buscado.every((b, k) => zip[i + 30 + k] === b)) return i + 30 + largo + v.getUint16(i + 28, true);
  }
  throw new Error(`No está ${nombre}`);
}

test("un archivo dañado dentro del ZIP (sin comprimir) se reporta y los otros cuatro salen", () => {
  const bytes = zipDe(cincoXml, { level: 0 });
  bytes[posicionDeDatos(bytes, cincoXml[2].nombre) + 100] ^= 0xff;
  const zip = extraerZip(bytes);
  assert.equal(zip.error, undefined);
  assert.equal(zip.archivos.length, 4);
  assert.deepEqual(zip.rechazados, [{ nombre: cincoXml[2].nombre, motivo: "Está dañado dentro del ZIP" }]);
});

test("un archivo comprimido dañado no tira el ZIP completo: se reporta y los otros cuatro salen", () => {
  const bytes = zipDe(cincoXml, { level: 6 });
  const inicio = posicionDeDatos(bytes, cincoXml[2].nombre);
  bytes.fill(0xff, inicio, inicio + 40); // el flujo comprimido deja de ser válido
  const zip = extraerZip(bytes);
  assert.equal(zip.error, undefined, zip.error);
  assert.equal(zip.archivos.length, 4);
  assert.deepEqual(zip.rechazados, [{ nombre: cincoXml[2].nombre, motivo: "Está dañado dentro del ZIP" }]);
});

test("un archivo de más de 20 MB dentro del ZIP se reporta sin descomprimirlo", () => {
  const zip = extraerZip(zipDe([...cincoXml, { nombre: "enorme.xml", bytes: new Uint8Array(21 * 1024 * 1024) }], { level: 1 }));
  assert.equal(zip.archivos.length, 5);
  assert.deepEqual(zip.rechazados, [{ nombre: "enorme.xml", motivo: "Pasa de 20 MB" }]);
});

test("lo que no es un ZIP, o uno con más de 500 archivos, se rechaza completo con su motivo", () => {
  assert.deepEqual(extraerZip(strToU8("esto no es un zip")), { error: "El ZIP está dañado o no se puede abrir" });
  const muchos = Array.from({ length: 501 }, (_, i) => ({ nombre: `f${i}.xml`, bytes: strToU8("<a/>") }));
  assert.deepEqual(extraerZip(zipDe(muchos, { level: 0 })), { error: "El ZIP tiene más de 500 archivos" });
});

test("un ZIP vacío no da archivos ni rechazados (la pantalla avisa que no contiene archivos)", () => {
  assert.deepEqual(extraerZip(zipSync({})), { archivos: [], rechazados: [] });
});
