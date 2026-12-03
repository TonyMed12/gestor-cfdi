// E6 (RF-15, RF-18) y M3 (RNF-05): confianza por campo, reglas de corrección y umbral de precisión.
// Sin base ni OCR. La corrección en la base se prueba en pruebas/correccion-lectura.test.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { camposBajos, confianzaDeTexto, CONFIANZA_MINIMA, esBaja, evaluarCampos, confianzaMinima, decidirConfirmacion, textoConfianza } from "../src/lib/confianza.ts";
import {
  CAMPOS_CORREGIBLES, esCorregible, mensajeErrorCorreccion, normalizarCorreccion, valorParaEditar,
} from "../src/lib/correccion-lectura.ts";
import { leerFacturaTexto } from "../src/lib/lectura-factura.ts";
import { camposBajoUmbral, motivoPorConfirmar, PRECISION_REAL, UMBRAL_PRECISION } from "../src/lib/precision-ocr.ts";

const TEXTO = [
  "Emisor: Ferretería La Central SA de CV", "RFC emisor: EKU9003173C9",
  "Receptor: Público en general", "RFC receptor: XAXX010101000",
  "Folio fiscal: 3F2504E0-4F89-11D3-9A0C-0305E82C3301",
  "Fecha de emisión: 2026-03-01T10:00:00", "Fecha de certificación: 2026-03-01T10:01:00",
  "Tipo de comprobante: I", "Uso CFDI: G03", "Forma de pago: 03", "Método de pago: PUE", "Moneda: MXN",
  "80101500 Asesoría 1 100.00 100.00",
  "Subtotal: 100.00", "IVA 16%: 16.00", "Total: 116.00",
].join("\n");
// Palabras como las da el OCR, todas con la misma confianza salvo las que se indiquen.
const palabras = (texto, dudosas = {}) => texto.split(/\s+/).map((t) => ({ texto: t, confianza: dudosas[t] ?? 96 }));

test("E6: en un PDF con texto, lo que trae etiqueta va con confianza alta y lo deducido con media", () => {
  const campos = evaluarCampos(leerFacturaTexto(TEXTO), "texto");
  assert.equal(campos.uuid_fiscal.confianza, 99);
  assert.equal(campos.total.confianza, 99);
  assert.deepEqual(camposBajos(campos), []);
  // Sin etiqueta de emisor ni receptor: los RFC se reparten por orden, así que quedan marcados.
  const sinEtiquetas = evaluarCampos(leerFacturaTexto(TEXTO.replace("RFC emisor:", "").replace("RFC receptor:", "").replace(/^Emisor: |^Receptor: /gm, "")), "texto");
  assert.equal(sinEtiquetas.rfc_emisor.confianza, 70);
  assert.ok(camposBajos(sinEtiquetas).includes("rfc_emisor"));
  assert.match(sinEtiquetas.rfc_emisor.motivo, /dedujo/);
});

test("E6: un campo que no se encontró queda pendiente, con confianza 0 y su motivo", () => {
  const campos = evaluarCampos(leerFacturaTexto(TEXTO.replace("Uso CFDI: G03", "")), "texto");
  assert.deepEqual(campos.uso_cfdi, { valor: "S01", confianza: 0, pendiente: true, motivo: "no se encontró el uso del CFDI" });
  assert.deepEqual(camposBajos(campos), ["uso_cfdi"]);
});

test("E6: con OCR, la confianza de un campo es la de sus palabras (la menor)", () => {
  const p = palabras(TEXTO, { "3F2504E0-4F89-11D3-9A0C-0305E82C3301": 41, Central: 58 });
  assert.equal(confianzaDeTexto(p, "3F2504E0-4F89-11D3-9A0C-0305E82C3301"), 41);
  assert.equal(confianzaDeTexto(p, "Ferretería La Central SA de CV"), 58);
  assert.equal(confianzaDeTexto(p, "no aparece"), null);
  const campos = evaluarCampos(leerFacturaTexto(TEXTO, { tolerante: true }), "ocr", p);
  assert.equal(campos.uuid_fiscal.confianza, 41);
  assert.match(campos.uuid_fiscal.motivo, /OCR no está seguro/);
  assert.equal(campos.nombre_emisor.confianza, 58);
  assert.equal(campos.moneda.confianza, 96);
  assert.deepEqual(camposBajos(campos).sort(), ["nombre_emisor", "uuid_fiscal"]);
  assert.equal(CONFIANZA_MINIMA, 85);
});

test("E6: las comprobaciones del CFDI corrigen la confianza del OCR (suma del total, dígito del RFC)", () => {
  // El total se leyó con poca confianza, pero cuadra con subtotal + IVA: sube. El RFC con dígito verificador válido también.
  const dudoso = palabras(TEXTO, { "116.00": 60, EKU9003173C9: 72, XAXX010101000: 50 });
  const campos = evaluarCampos(leerFacturaTexto(TEXTO, { tolerante: true }), "ocr", dudoso);
  assert.equal(campos.total.confianza, 92);
  assert.equal(campos.rfc_emisor.confianza, 90);
  assert.equal(campos.rfc_receptor.confianza, 50); // muy dudoso: el dígito verificador no basta para darlo por bueno
  assert.equal(campos.total.motivo, undefined);

  // Total que no cuadra: baja, aunque el OCR esté muy seguro.
  const malo = TEXTO.replace("Total: 116.00", "Total: 118.00");
  const noCuadra = evaluarCampos(leerFacturaTexto(malo, { tolerante: true }), "ocr", palabras(malo));
  assert.equal(noCuadra.total.confianza, 50);
  assert.match(noCuadra.total.motivo, /no cuadra/);

  // RFC bien formado pero con dígito verificador que no coincide (una letra mal leída con mucha confianza).
  const rfcMalo = TEXTO.replace("EKU9003173C9", "EKU9003173X7");
  const conRfcMalo = evaluarCampos(leerFacturaTexto(rfcMalo, { tolerante: true }), "ocr", palabras(rfcMalo));
  assert.equal(conRfcMalo.rfc_emisor.confianza, 70);
  assert.match(conRfcMalo.rfc_emisor.motivo, /dígito verificador/);

  // UUID armado corrigiendo letras por dígitos: nunca pasa por bueno sin revisión.
  const uuidRaro = TEXTO.replace("3F2504E0", "3F25O4E0");
  const conUuidRaro = evaluarCampos(leerFacturaTexto(uuidRaro, { tolerante: true }), "ocr", palabras(uuidRaro));
  assert.ok(conUuidRaro.uuid_fiscal.confianza <= 60);
  assert.ok(esBaja(conUuidRaro.uuid_fiscal));
});

test("E6: un campo corregido deja de estar marcado", () => {
  assert.equal(esBaja({ valor: "1", confianza: 40 }), true);
  assert.equal(esBaja({ valor: "1", confianza: 0, pendiente: true }), true);
  assert.equal(esBaja({ valor: "1", confianza: 100, corregido: { por: "u", nombre: "Ana", en: "2026-03-01", anterior: "2" } }), false);
  assert.equal(esBaja({ valor: "1", confianza: 85 }), false);
  assert.equal(esBaja(undefined), false);
});

test("E6: la corrección se valida y se normaliza antes de guardarla", () => {
  const n = (campo, texto) => normalizarCorreccion(campo, texto);
  assert.deepEqual(n("uuid_fiscal", " 3f2504e0-4f89-11d3-9a0c-0305e82c3301 "), { valor: "3F2504E0-4F89-11D3-9A0C-0305E82C3301" });
  assert.ok("error" in n("uuid_fiscal", "3F2504E0-4F89"));
  assert.deepEqual(n("rfc_emisor", "eku9003173c9"), { valor: "EKU9003173C9" });
  assert.ok("error" in n("rfc_receptor", "EKU-900317"));
  assert.deepEqual(n("total", "$ 1,234.5"), { valor: "1234.50" });
  assert.ok("error" in n("total", "mil pesos"));
  assert.ok("error" in n("subtotal", "-5"));
  assert.deepEqual(n("emitido_en", "2026-03-01 10:30"), { valor: "2026-03-01T10:30:00-06:00" });
  assert.deepEqual(n("emitido_en", "01/03/2026 10:30:15"), { valor: "2026-03-01T10:30:15-06:00" });
  assert.ok("error" in n("emitido_en", "2026-13-01 10:30"));
  assert.ok("error" in n("emitido_en", "2999-01-01 10:30")); // en el futuro
  assert.deepEqual(n("tipo_comprobante", "e"), { valor: "E" });
  assert.ok("error" in n("tipo_comprobante", "X"));
  assert.deepEqual(n("metodo_pago", "ppd"), { valor: "PPD" });
  assert.deepEqual(n("metodo_pago", ""), { valor: null }); // opcional: se puede vaciar
  assert.deepEqual(n("forma_pago", "  "), { valor: null });
  assert.ok("error" in n("total", "")); // obligatorio
  assert.deepEqual(n("nombre_emisor", "  Ferretería   La Central  "), { valor: "Ferretería La Central" });
  assert.ok("error" in n("nombre_emisor", "x".repeat(301)));
  // Campos que no son de la lectura no se corrigen por aquí.
  for (const campo of ["estado_revision", "cliente_id", "conceptos", "id", "__proto__"]) {
    assert.equal(esCorregible(campo), false, campo);
    assert.ok("error" in n(campo, "x"), campo);
  }
  assert.equal(Object.keys(CAMPOS_CORREGIBLES).length, 14);
});

test("E6: errores de la base en palabras y fechas listas para editar", () => {
  assert.match(mensajeErrorCorreccion({ code: "CL001" }), /administrador o el contador/);
  assert.match(mensajeErrorCorreccion({ code: "CL003" }), /XML/);
  assert.match(mensajeErrorCorreccion({ code: "PC001" }), /periodo cerrado/);
  assert.match(mensajeErrorCorreccion({ code: "23505" }), /UUID/);
  assert.match(mensajeErrorCorreccion({ code: "PGRST202" }), /actualizar la base de datos/);
  assert.equal(mensajeErrorCorreccion(null), "No se pudo guardar la corrección.");
  assert.equal(valorParaEditar("emitido_en", "2026-03-01T16:30:00+00:00"), "2026-03-01 10:30");
  assert.equal(valorParaEditar("total", "116.00"), "116.00");
  assert.equal(valorParaEditar("forma_pago", null), "");
});

test("M3: sin medición con escaneos reales, toda lectura por OCR queda por confirmar", () => {
  assert.equal(UMBRAL_PRECISION, 0.95);
  // Estado actual: no hay escaneos reales etiquetados, así que ningún campo cumple el umbral.
  assert.deepEqual(PRECISION_REAL, { uuid: null, rfc: null, total: null });
  assert.deepEqual(camposBajoUmbral(), ["uuid", "rfc", "total"]);
  assert.match(motivoPorConfirmar(), /aún no se mide con escaneos reales/);
  // Cuando se mida: solo los campos bajo 95 % dejan la factura por confirmar.
  assert.deepEqual(camposBajoUmbral({ uuid: 0.93, rfc: 0.97, total: 0.95 }), ["uuid"]);
  assert.match(motivoPorConfirmar({ uuid: 0.93, rfc: 0.97, total: 0.95 }), /UUID bajo el 95 %/);
  assert.equal(motivoPorConfirmar({ uuid: 0.99, rfc: 0.97, total: 0.95 }), null);
});

// ---------- T5: confirmación automática ----------
const clave = (confianza) => Object.fromEntries(
  ["uuid_fiscal", "rfc_emisor", "rfc_receptor", "emitido_en", "total"].map((c) => [c, { valor: "x", confianza }]),
);
const lecturaT5 = (campos, mas = {}) => ({ campos, pendientes: [], calidadSuficiente: true, motivoPrevio: null, ...mas });

test("T5: apagado, toda lectura queda por confirmar", () => {
  const r = decidirConfirmacion({ auto: false, umbral: 90 }, lecturaT5(clave(99)));
  assert.equal(r.automatica, false);
  assert.match(r.porConfirmar, /apagada/);
});

test("T5: encendido, confirma sola desde el umbral exacto y no por debajo", () => {
  assert.deepEqual(decidirConfirmacion({ auto: true, umbral: 90 }, lecturaT5(clave(90))), { porConfirmar: null, automatica: true });
  const baja = { ...clave(99), total: { valor: "1", confianza: 80 } };
  assert.match(decidirConfirmacion({ auto: true, umbral: 90 }, lecturaT5(baja)).porConfirmar, /total \(80 %\)/);
  assert.equal(decidirConfirmacion({ auto: true, umbral: 100 }, lecturaT5(clave(99))).automatica, false);
});

test("T5: un campo pendiente o una imagen de mala calidad impiden confirmar sola", () => {
  const p = { auto: true, umbral: 90 };
  assert.match(decidirConfirmacion(p, lecturaT5(clave(99), { pendientes: ["subtotal"] })).porConfirmar, /subtotal/);
  assert.match(decidirConfirmacion(p, lecturaT5(clave(99), { calidadSuficiente: false })).porConfirmar, /calidad/);
});

test("T5: el porcentaje es el menor de los campos clave", () => {
  assert.equal(confianzaMinima({ ...clave(99), rfc_emisor: { valor: "x", confianza: 72 } }), 72);
  assert.equal(confianzaMinima({}), null);
  assert.equal(textoConfianza(92, true), "Confirmada automáticamente (92 %)");
});
