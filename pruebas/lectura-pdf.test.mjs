// E4 (RF-13): lectura de la representación impresa en PDF con diseños distintos y varios conceptos.
// Los PDF son SINTÉTICOS (pruebas/pdf-sinteticos/generar.mjs, hechos con pdf-lib): imitan variaciones de diseño,
// no salen de generadores reales. Con PDF reales pueden aparecer diseños que este lector todavía no cubre.
import assert from "node:assert/strict";
import { test } from "node:test";
import { leerDocumento } from "../src/lib/leer-documento.ts";
import { leerFacturaTexto, rfcConDigitoValido, repararRfc } from "../src/lib/lectura-factura.ts";
import { esTextoUtil, leerTextoPdf } from "../src/lib/pdf-texto.ts";
import { generarPdfs } from "./pdf-sinteticos/generar.mjs";

const pdfs = Object.fromEntries((await generarPdfs()).map((p) => [p.nombre, p]));
const leer = async (nombre) => ({ doc: await leerDocumento(pdfs[nombre].bytes, "pdf"), d: pdfs[nombre].datos });
const pendientes = (doc) => doc.pendientes.map((p) => p.campo).sort();

// Lo que todo diseño debe dar: UUID, RFC, importes, fechas y conceptos que suman el subtotal.
function revisarBase(doc, d, { timbrado = true } = {}) {
  assert.equal(doc.origen, "texto");
  assert.ok(doc.cfdi, doc.motivo ?? "");
  const f = doc.cfdi.factura;
  assert.equal(f.uuid_fiscal, d.uuid);
  assert.equal(f.rfc_emisor, d.emisor.rfc);
  assert.equal(f.rfc_receptor, d.receptor.rfc);
  assert.equal(Number(f.total), d.total);
  assert.equal(Number(f.subtotal), d.subtotal);
  assert.equal(f.emitido_en.slice(0, 16), d.fecha.slice(0, 16));
  if (timbrado) assert.equal(f.timbrado_en.slice(0, 16), d.timbrado.slice(0, 16));
  assert.equal(doc.cfdi.exclusion, null);
}

function revisarConceptos(doc, d) {
  const leidos = doc.cfdi.conceptos;
  assert.equal(leidos.length, d.conceptos.length);
  leidos.forEach((c, i) => {
    const e = d.conceptos[i];
    assert.equal(c.clave_prod_serv, e.clave, `clave del concepto ${i + 1}`);
    assert.equal(Number(c.importe), e.importe, `importe del concepto ${i + 1}`);
    assert.equal(Number(c.cantidad), e.cantidad, `cantidad del concepto ${i + 1}`);
    assert.equal(c.descripcion, e.descripcion, `descripción del concepto ${i + 1}`);
    const iva = c.impuestos.find((x) => x.impuesto === "IVA" && x.tipo === "trasladado");
    assert.equal(Number(iva?.importe ?? 0), e.iva, `IVA del concepto ${i + 1}`);
  });
}

test("E4: el conjunto tiene al menos cinco diseños y todos se leen", async () => {
  assert.ok(Object.keys(pdfs).length >= 5);
  for (const nombre of Object.keys(pdfs)) {
    const { doc, d } = await leer(nombre);
    assert.ok(doc.cfdi, `${nombre}: ${doc.motivo}`);
    assert.equal(doc.cfdi.factura.uuid_fiscal, d.uuid, nombre);
    assert.equal(Number(doc.cfdi.factura.total), d.total, nombre);
  }
});

test("E4: diseño en tabla con tres conceptos: todo se lee, nada queda pendiente", async () => {
  const { doc, d } = await leer("tabla");
  revisarBase(doc, d);
  revisarConceptos(doc, d);
  const f = doc.cfdi.factura;
  assert.deepEqual([f.nombre_emisor, f.nombre_receptor], [d.emisor.nombre, d.receptor.nombre]);
  assert.deepEqual([f.tipo_comprobante, f.uso_cfdi, f.forma_pago, f.metodo_pago, f.moneda], ["I", "G03", "03", "PUE", "MXN"]);
  assert.equal(f.sello, d.sello);
  assert.deepEqual(pendientes(doc), []);
  assert.equal(doc.porConfirmar, null);
  assert.ok(Object.values(doc.campos).every((c) => c.confianza >= 85), "todos los campos con confianza alta");
});

test("E4: etiquetas en otro orden (totales arriba, cliente antes que emisor, fechas dd/mm/aaaa, RFC del PAC)", async () => {
  const { doc, d } = await leer("otro-orden");
  revisarBase(doc, d);
  revisarConceptos(doc, d);
  const f = doc.cfdi.factura;
  assert.deepEqual([f.nombre_emisor, f.nombre_receptor], [d.emisor.nombre, d.receptor.nombre]);
  assert.equal(f.tipo_comprobante, "I"); // "Efecto del comprobante: Ingreso"
  assert.equal(f.regimen_receptor, "601");
  assert.notEqual(f.rfc_emisor, "SAT970701NN3"); // el RFC del proveedor de certificación no es parte
  assert.deepEqual(pendientes(doc), []);
});

test("E4: dos columnas (emisor y receptor lado a lado con el mismo rótulo \"RFC:\") y totales en tabla", async () => {
  const { doc, d } = await leer("dos-columnas");
  revisarBase(doc, d);
  revisarConceptos(doc, d);
  const f = doc.cfdi.factura;
  assert.deepEqual([f.nombre_emisor, f.nombre_receptor], [d.emisor.nombre, d.receptor.nombre]);
  assert.deepEqual(pendientes(doc), []);
  // El texto en el orden del PDF no separa las columnas: por eso existe la lectura por posición.
  assert.ok(esTextoUtil(await leerTextoPdf(pdfs["dos-columnas"].bytes)));
});

test("E4: conceptos en ficha con retenciones de ISR e IVA (honorarios)", async () => {
  const { doc, d } = await leer("ficha");
  revisarBase(doc, d);
  revisarConceptos(doc, d);
  const retenidos = doc.cfdi.conceptos[0].impuestos.filter((i) => i.tipo === "retenido");
  assert.deepEqual(retenidos.map((i) => [i.impuesto, Number(i.importe)]).sort(), [["ISR", d.retIsr], ["IVA", d.retIva]]);
  assert.deepEqual(pendientes(doc), []);
});

test("E4: varias páginas, 38 conceptos y tres a tasa 0", async () => {
  const { doc, d } = await leer("varias-paginas");
  revisarBase(doc, d);
  revisarConceptos(doc, d);
  assert.equal(doc.cfdi.conceptos.filter((c) => Number(c.impuestos[0].importe) === 0).length, 3);
  assert.deepEqual(pendientes(doc), []);
});

test("E4: con datos mínimos, lo que no aparece queda PENDIENTE y la factura por confirmar", async () => {
  const { doc, d } = await leer("minimo");
  revisarBase({ ...doc, cfdi: { ...doc.cfdi, factura: { ...doc.cfdi.factura, subtotal: String(d.subtotal) } } }, d, { timbrado: false });
  assert.deepEqual(pendientes(doc), [
    "conceptos", "forma_pago", "metodo_pago", "nombre_emisor", "nombre_receptor", "subtotal", "timbrado_en", "tipo_comprobante", "uso_cfdi",
  ]);
  for (const campo of ["subtotal", "tipo_comprobante", "uso_cfdi", "conceptos"]) {
    assert.equal(doc.campos[campo].pendiente, true, campo);
    assert.equal(doc.campos[campo].confianza, 0, campo);
    assert.ok(doc.campos[campo].motivo, campo);
  }
  assert.equal(doc.campos.uuid_fiscal.confianza, 99);
  assert.match(doc.cfdi.conceptos[0].descripcion, /^PENDIENTE/);
  assert.match(doc.porConfirmar, /No se pudo leer: /);
});

test("E4: el diseño original (el que ya se leía, un concepto) se sigue leyendo", async () => {
  const { doc, d } = await leer("original");
  revisarBase(doc, d);
  const c = doc.cfdi.conceptos[0];
  assert.deepEqual([c.clave_prod_serv, c.descripcion, Number(c.importe), c.unidad], [d.conceptos[0].clave, d.conceptos[0].descripcion, d.conceptos[0].importe, "PZA"]);
  assert.equal(doc.cfdi.factura.sello, d.sello);
  assert.equal(doc.cfdi.factura.nombre_emisor, d.emisor.nombre.toUpperCase());
});

test("E4: sin UUID, RFC, total o fecha no hay factura y se dice qué falta", () => {
  assert.match(leerFacturaTexto("Estado de cuenta\nSaldo 100.00").error, /folio fiscal/);
  const uuid = "Folio fiscal: 3F2504E0-4F89-11D3-9A0C-0305E82C3301";
  assert.match(leerFacturaTexto(uuid).error, /RFC/);
  assert.match(leerFacturaTexto(`${uuid}\nEmisor RFC AAA010101AAA\nReceptor RFC BBB010101BBB`).error, /total/);
  assert.match(leerFacturaTexto(`${uuid}\nEmisor RFC AAA010101AAA\nReceptor RFC BBB010101BBB\nTotal: 116.00`).error, /fecha/);
});

test("E4: importes que no cuadran y conceptos que no suman se avisan", () => {
  const base = "Folio fiscal: 3F2504E0-4F89-11D3-9A0C-0305E82C3301\nRFC emisor: AAA010101AAA\nRFC receptor: BBB010101BBB\nFecha de emisión: 2026-03-01T10:00:00\n";
  const noCuadra = leerFacturaTexto(`${base}Subtotal: 100.00\nIVA 16%: 16.00\nTotal: 126.00`);
  assert.equal(noCuadra.cuadra, false);
  const noSuman = leerFacturaTexto(`${base}80101500 Asesoría 1 90.00 90.00\nSubtotal: 100.00\nIVA 16%: 16.00\nTotal: 116.00`);
  assert.equal(noSuman.cuadra, true);
  assert.equal(noSuman.cfdi.exclusion, "Los conceptos no suman el subtotal");
});

test("E5: dígito verificador del RFC y reparación de lo que confunde el OCR", () => {
  assert.equal(rfcConDigitoValido("XAXX010101000"), true); // público en general
  assert.equal(rfcConDigitoValido("EKU9003173C9"), true); // RFC de pruebas del SAT
  assert.equal(rfcConDigitoValido("EKU9003173C8"), false);
  assert.equal(repararRfc("EKU9003173C9"), "EKU9003173C9");
  assert.equal(repararRfc("EKU9OO3173C9"), "EKU9003173C9"); // letras O en la fecha
  assert.equal(repararRfc("EKU90031730C9"), "EKU9003173C9"); // un carácter de más
  assert.equal(repararRfc("EKU9003173G9"), "EKU9003173C9"); // C leída como G: lo delata el dígito verificador
  assert.equal(repararRfc("Subtotal:1234"), null);
  assert.equal(repararRfc("ABC991399XY1"), null); // mes 13: no es una fecha
});

test("E5: el texto de OCR tolera letras por dígitos en el UUID; el texto de PDF no", () => {
  const texto = "Folio fiscal: 3F25O4E0-4F89-11D3-9A0C-0305E82C33O1\nRFC emisor: EKU9003173C9\nRFC receptor: XAXX010101000\nFecha: 01/03/2026 10:00\nTotal: 116.00";
  assert.equal(leerFacturaTexto(texto).cfdi, null);
  const ocr = leerFacturaTexto(texto, { tolerante: true });
  assert.equal(ocr.cfdi.factura.uuid_fiscal, "3F2504E0-4F89-11D3-9A0C-0305E82C3301");
  assert.deepEqual(ocr.normalizados, ["uuid_fiscal"]);
});
