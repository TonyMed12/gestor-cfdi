// E5 y E7 (RF-14, RF-16): lectura por OCR de PDF escaneados e imágenes, de punta a punta (convertir la página en
// imagen, prepararla, tesseract, leer la factura y dar la confianza de cada campo).
//
// Son lentas (varios segundos por documento y mucha CPU), así que NO corren en la suite normal (npm test):
//   PRUEBAS_OCR=1 node --test pruebas/ocr.test.mjs          (PowerShell: $env:PRUEBAS_OCR=1; node --test pruebas/ocr.test.mjs)
//
// Los escaneos son SINTÉTICOS: PDF de prueba convertidos en imagen, con defectos simulados (pruebas/precision).
// No sustituyen la medición con escaneos reales (M3, pruebas/precision/LEEME.md).
import assert from "node:assert/strict";
import { test } from "node:test";
import { PDFDocument } from "pdf-lib";
import { generarPdf } from "./pdf-sinteticos/generar.mjs";
import { DEFECTOS } from "./precision/degradar.mjs";

const omitir = process.env.PRUEBAS_OCR ? false : "lenta: se corre con PRUEBAS_OCR=1";
const defecto = (nombre) => DEFECTOS.find((d) => d.nombre === nombre);

// La página 1 del PDF de prueba como imagen en grises, con el defecto pedido.
async function escaneo(diseno, semilla, nombreDefecto = "limpio") {
  const { paginasDePdf } = await import("../src/lib/ocr-motor.ts");
  const pdf = await generarPdf(diseno, semilla);
  const paginas = (await paginasDePdf(pdf.bytes)).map((g, i) => defecto(nombreDefecto).aplicar(g, 11 + i));
  return { paginas, d: pdf.datos };
}

// Un PDF "escaneado": cada página es solo una imagen, sin capa de texto.
async function pdfEscaneado(paginas) {
  const { grisAPng } = await import("../src/lib/ocr-motor.ts");
  const doc = await PDFDocument.create();
  for (const g of paginas) {
    const imagen = await doc.embedPng(await grisAPng(g));
    doc.addPage([612, 792]).drawImage(imagen, { x: 0, y: 0, width: 612, height: 792 });
  }
  return doc.save();
}

function revisarClaves(doc, d) {
  assert.ok(doc.cfdi, `no se leyó como factura: ${doc.motivo}`);
  const f = doc.cfdi.factura;
  assert.equal(f.uuid_fiscal, d.uuid);
  assert.equal(f.rfc_emisor, d.emisor.rfc);
  assert.equal(f.rfc_receptor, d.receptor.rfc);
  assert.equal(Number(f.total), d.total);
}

test("E5: un PDF escaneado legible (sin capa de texto) se lee por OCR con UUID, RFC y total", { skip: omitir }, async () => {
  const { leerDocumento } = await import("../src/lib/leer-documento.ts");
  const { leerTextoPdf, esTextoUtil } = await import("../src/lib/pdf-texto.ts");
  const { paginas, d } = await escaneo("dos-columnas", 1039);
  const bytes = await pdfEscaneado(paginas);
  assert.equal(esTextoUtil(await leerTextoPdf(bytes)), false, "el PDF de prueba no debe traer texto");

  const doc = await leerDocumento(bytes, "pdf");
  assert.equal(doc.origen, "ocr");
  revisarClaves(doc, d);
  assert.equal(doc.calidad.suficiente, true);
  // Cada campo trae su confianza, y la lectura por OCR queda por confirmar mientras no se mida con escaneos reales (M3).
  for (const campo of ["uuid_fiscal", "rfc_emisor", "rfc_receptor", "total"]) {
    assert.equal(typeof doc.campos[campo].confianza, "number", campo);
  }
  assert.ok(doc.campos.total.confianza >= 85, "el total cuadra con subtotal e IVA");
  assert.match(doc.porConfirmar, /OCR/);
});

test("E5: una imagen (PNG) de una factura se lee igual", { skip: omitir }, async () => {
  const { leerDocumento } = await import("../src/lib/leer-documento.ts");
  const { grisAPng } = await import("../src/lib/ocr-motor.ts");
  const { paginas, d } = await escaneo("otro-orden", 1038);
  const doc = await leerDocumento(new Uint8Array(await grisAPng(paginas[0])), "imagen");
  assert.equal(doc.origen, "ocr");
  revisarClaves(doc, d);
});

test("E7: una foto torcida se endereza y se lee", { skip: omitir }, async () => {
  const { leerPaginasOcr } = await import("../src/lib/leer-documento.ts");
  const { paginas, d } = await escaneo("dos-columnas", 1039, "torcido-menos-7");
  const doc = await leerPaginasOcr(paginas);
  assert.ok(Math.abs(doc.calidad.inclinacion + 7) <= 0.5, `inclinación medida: ${doc.calidad.inclinacion}`);
  revisarClaves(doc, d);
});

test("E5/E7: un escaneo borroso no se lee como factura: queda por revisión con el motivo", { skip: omitir }, async () => {
  const { leerPaginasOcr } = await import("../src/lib/leer-documento.ts");
  const { paginas } = await escaneo("tabla", 1037, "borroso");
  const doc = await leerPaginasOcr(paginas);
  assert.equal(doc.cfdi, null);
  assert.equal(doc.calidad.suficiente, false);
  assert.deepEqual(doc.calidad.motivos, ["imagen borrosa"]);
  assert.match(doc.motivo, /imagen borrosa/);
});

test("E7: muy oscura y de resolución mínima también avisan con su motivo", { skip: omitir }, async () => {
  const { leerPaginasOcr } = await import("../src/lib/leer-documento.ts");
  const oscura = await leerPaginasOcr((await escaneo("tabla", 1037, "muy-oscuro")).paginas);
  assert.equal(oscura.cfdi, null);
  assert.match(oscura.motivo, /muy oscura/);
  const chica = await leerPaginasOcr((await escaneo("tabla", 1037, "resolucion-minima")).paginas);
  assert.equal(chica.cfdi, null);
  assert.match(chica.motivo, /resolución baja/);
});

test("E5: la votación del UUID entre relecturas y su confianza", async () => {
  const { votar, confianzaDeVoto, textoPorPosicion } = await import("../src/lib/ocr-motor.ts");
  assert.deepEqual(votar(["ABC1", "ABD1", "ABC1"]), { texto: "ABC1", iguales: 2 });
  assert.deepEqual(votar(["AB", "AB", "AB"]), { texto: "AB", iguales: 3 });
  assert.ok(confianzaDeVoto(4, 4) >= 85); // cuatro lecturas iguales: confianza alta
  assert.ok(confianzaDeVoto(3, 3) < 85); // con tres no basta: se marca
  assert.ok(confianzaDeVoto(5, 3) < 85); // discrepan dos: se marca
  assert.ok(confianzaDeVoto(1, 1) < 85); // una sola lectura: se marca
  // Renglones rearmados por posición: rótulo y valor de la misma altura quedan juntos, con tabulador entre columnas.
  const caja = (x0, y0, x1) => ({ x0, y0, x1, y1: y0 + 20 });
  const texto = textoPorPosicion([
    { texto: "Emisor:", caja: caja(0, 100, 80) }, { texto: "Receptor:", caja: caja(0, 140, 100) },
    { texto: "AAA010101AAA", caja: caja(300, 102, 480) }, { texto: "BBB010101BBB", caja: caja(300, 141, 480) },
    { texto: "RFC", caja: caja(90, 99, 130) },
  ]);
  assert.equal(texto, "Emisor: RFC\tAAA010101AAA\nReceptor:\tBBB010101BBB\n");
});

for (const veces of [1, 2, 3]) {
  test(`T23: una foto girada ${veces * 90}° se pone al derecho y se lee en menos de 60 s`, { skip: omitir }, async () => {
    const { girarCuartos } = await import("../src/lib/imagen.ts");
    const { leerPaginasOcr } = await import("../src/lib/leer-documento.ts");
    const { paginas, d } = await escaneo("dos-columnas", 1039);
    const inicio = Date.now();
    const doc = await leerPaginasOcr([girarCuartos(paginas[0], veces)]);
    assert.ok(Date.now() - inicio < 60_000);
    revisarClaves(doc, d);
  });
}
