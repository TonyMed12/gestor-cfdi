import assert from "node:assert/strict";
import { test } from "node:test";
import { clientesEnDetalles, describirDetalle } from "../src/lib/bitacora-texto.ts";

const AGRO = "be62f925-31cc-4246-8f06-4f61802cfdac";
const nombres = new Map([[AGRO, "AGRO CONCENTRADORA ALCANTAR"]]);

test("D6: cada exportación se lee en palabras: periodo, cliente, formato y facturas", () => {
  const detalle = { formato: "xlsx", cliente_id: AGRO, mes_anio: "2026-10", estado_periodo: "abierto", facturas: 12, incluidas: 2 };
  assert.equal(describirDetalle("exporto", detalle, nombres), "Resumen de octubre 2026 de AGRO CONCENTRADORA ALCANTAR en Excel (12 facturas)");
  assert.equal(describirDetalle("exporto", { ...detalle, formato: "pdf", estado_periodo: "cerrado", facturas: 1 }, nombres),
    "Resumen de octubre 2026 de AGRO CONCENTRADORA ALCANTAR en PDF (1 factura, periodo cerrado)");
  assert.equal(describirDetalle("exporto", { ...detalle, formato: "csv" }), "Resumen de octubre 2026 en CSV (12 facturas)"); // sin nombre
});

test("D6: el cierre de periodo se lee en palabras", () => {
  const detalle = { cliente_id: AGRO, mes_anio: "2026-01", periodo_id: "x", facturas: 1 };
  assert.equal(describirDetalle("cerro_periodo", detalle, nombres), "Enero 2026 de AGRO CONCENTRADORA ALCANTAR · 1 factura");
});

test("D6: un cambio en periodo cerrado muestra su motivo (D4)", () => {
  const detalle = { conceptos_corregidos: 0, motivo_periodo_cerrado: "Llegó tarde la factura", periodo_cerrado: "2026-10" };
  assert.equal(describirDetalle("aprobo", detalle), "Periodo cerrado (octubre 2026) · Motivo: Llegó tarde la factura");
});

test("E6: la corrección de un dato leído se lee en palabras: campo, valor anterior y nuevo", () => {
  const detalle = { lectura: "correccion", archivo_id: "a1", campo: "total", anterior: "100.00", nuevo: "116.00" };
  assert.equal(describirDetalle("corrigio", detalle), "Corrigió un dato leído del documento · Total: de \"100.00\" a \"116.00\"");
  // Un dato que estaba vacío, y las fechas en hora del centro de México.
  assert.equal(describirDetalle("corrigio", { ...detalle, campo: "forma_pago", anterior: null, nuevo: "03" }),
    "Corrigió un dato leído del documento · Forma de pago: de sin dato a \"03\"");
  assert.equal(
    describirDetalle("corrigio", { ...detalle, campo: "emitido_en", anterior: "2026-10-15T12:00:00-06:00", nuevo: "2026-10-16T09:30:00-06:00" }),
    "Corrigió un dato leído del documento · Fecha de emisión: de \"2026-10-15 12:00\" a \"2026-10-16 09:30\"",
  );
  // En un periodo cerrado, con su motivo (D4).
  assert.equal(describirDetalle("corrigio", { ...detalle, motivo_periodo_cerrado: "El total estaba mal leído" }),
    "Corrigió un dato leído del documento · Total: de \"100.00\" a \"116.00\" · Periodo cerrado · Motivo: El total estaba mal leído");
});

test("M3: la confirmación de una lectura se lee en palabras", () => {
  assert.equal(describirDetalle("corrigio", { lectura: "confirmada", archivo_id: "a1" }),
    "Confirmó la lectura del documento: la factura pasó a \"Por revisar\"");
});

test("D6: las demás acciones se muestran como antes", () => {
  assert.equal(describirDetalle("aprobo", { conceptos_corregidos: 0 }), null);
  assert.equal(describirDetalle("subio", { archivo: "x.xml" }), null);
  assert.equal(describirDetalle("exporto", null), null);
});

test("D6: ids de clientes de los detalles, sin repetir ni valores raros", () => {
  assert.deepEqual(clientesEnDetalles([{ cliente_id: AGRO }, { cliente_id: AGRO }, { cliente_id: "x,y" }, null, {}]), [AGRO]);
});
