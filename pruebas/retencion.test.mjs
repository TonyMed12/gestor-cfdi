// L5 y D5. Reglas sin base de datos: fecha de vencimiento de la retención y confirmación de la eliminación.
// La regla de la base se prueba en pruebas/eliminar-cliente.test.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { enRetencion, fechaLarga, retencionPorAnio, textoRetencion, venceRetencion } from "../src/lib/retencion.ts";
import { describirConteos, exportacionVigente, mensajeErrorEliminacion, revisarConfirmacion } from "../src/lib/eliminacion.ts";

test("L5: la retención vence el 30 de abril del sexto año después del de emisión", () => {
  assert.equal(venceRetencion("2026-10-15T18:00:00Z"), "2032-04-30");
  assert.equal(venceRetencion("2026-01-01T06:00:00Z"), "2032-04-30"); // 1 de enero a las 00:00, hora del centro
  assert.equal(venceRetencion("2026-01-01T05:59:59Z"), "2031-04-30"); // 31 de diciembre de 2025 a las 23:59:59
  assert.equal(fechaLarga("2032-04-30"), "30 de abril de 2032");
});

test("L5: el último día todavía está en retención; al día siguiente ya no", () => {
  const emitida = "2020-06-01T12:00:00Z"; // vence el 30 de abril de 2026
  assert.equal(enRetencion(emitida, new Date("2026-04-30T18:00:00Z")), true);
  assert.equal(enRetencion(emitida, new Date("2026-05-01T05:00:00Z")), true); // aún es 30 de abril en el centro de México
  assert.equal(enRetencion(emitida, new Date("2026-05-01T06:00:00Z")), false);
  assert.match(textoRetencion(emitida, new Date("2026-12-01T12:00:00Z")), /^30 de abril de 2026 \(retención vencida\)$/);
  assert.match(textoRetencion("2026-06-01T12:00:00Z", new Date("2026-12-01T12:00:00Z")), /en retención/);
});

test("L5: resumen por año de emisión para la pantalla de datos del cliente", () => {
  const filas = retencionPorAnio(
    ["2026-03-01T12:00:00Z", "2019-05-01T12:00:00Z", "2026-07-01T12:00:00Z", "2027-01-01T03:00:00Z"],
    new Date("2026-12-01T12:00:00Z"),
  );
  assert.deepEqual(filas, [
    { anio: 2019, facturas: 1, vence: "2025-04-30", enRetencion: false },
    { anio: 2026, facturas: 3, vence: "2032-04-30", enRetencion: true }, // la del 31 de diciembre a las 21:00 es de 2026
  ]);
  assert.deepEqual(retencionPorAnio([]), []);
});

test("D5: la confirmación exige escribir el RFC del cliente", () => {
  const base = { rfcCliente: "CLI010101AAA", aSolicitudDelCliente: false, motivo: "", facturasEnRetencion: 0 };
  assert.equal(revisarConfirmacion({ ...base, rfcEscrito: "" }).ok, false);
  assert.equal(revisarConfirmacion({ ...base, rfcEscrito: "CLI010101AAB" }).ok, false);
  assert.deepEqual(revisarConfirmacion({ ...base, rfcEscrito: " cli010101aaa " }), { ok: true, rfc: "CLI010101AAA", motivo: null });
});

test("L5: con facturas en retención hay que declarar la solicitud del cliente y el motivo", () => {
  const base = { rfcEscrito: "CLI010101AAA", rfcCliente: "CLI010101AAA", facturasEnRetencion: 3 };
  const sinDeclarar = revisarConfirmacion({ ...base, aSolicitudDelCliente: false, motivo: "El cliente lo pidió por escrito" });
  assert.equal(sinDeclarar.ok, false);
  assert.match(sinDeclarar.error, /3 facturas en retención/);
  assert.equal(revisarConfirmacion({ ...base, aSolicitudDelCliente: true, motivo: "corto" }).ok, false);
  assert.equal(revisarConfirmacion({ ...base, aSolicitudDelCliente: true, motivo: "x".repeat(501) }).ok, false);
  assert.deepEqual(
    revisarConfirmacion({ ...base, aSolicitudDelCliente: true, motivo: "  El cliente lo pidió por escrito  " }),
    { ok: true, rfc: "CLI010101AAA", motivo: "El cliente lo pidió por escrito" },
  );
});

test("D5: los errores de la base se dicen en palabras, y los conteos también", () => {
  assert.match(mensajeErrorEliminacion({ code: "ED004" }), /exportar/);
  assert.match(mensajeErrorEliminacion({ code: "ED005" }), /exportarse de nuevo/);
  assert.match(mensajeErrorEliminacion({ code: "RT002" }), /retención/);
  assert.match(mensajeErrorEliminacion({ code: "XX000" }), /No se borró nada/);
  assert.match(mensajeErrorEliminacion(null), /No se borró nada/);
  assert.equal(
    describirConteos({ facturas: 12, archivos: 1, periodos: 3, periodos_cerrados: 1, categorias: 2, reglas: 0 }),
    "12 facturas, 1 archivo, 3 periodos (1 cerrado), 2 categorías propias",
  );
  assert.equal(describirConteos(null), "");
});

test("D5: la exportación previa vale siete días", () => {
  const ahora = new Date("2026-12-10T12:00:00Z");
  assert.equal(exportacionVigente("2026-12-04T12:00:00Z", ahora), true);
  assert.equal(exportacionVigente("2026-12-03T11:59:00Z", ahora), false);
});
