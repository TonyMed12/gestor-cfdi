// T15: filtros de la bitácora y texto sin datos crudos.
import assert from "node:assert/strict";
import { test } from "node:test";
import { textoDetalle } from "../src/lib/bitacora-texto.ts";
import { coincideRegistro, leerFiltrosBitacora } from "../src/lib/filtros-bitacora.ts";

const ID = "00000000-0000-4000-8000-000000000001";

test("T15: los filtros de la URL se limpian", () => {
  assert.deepEqual(leerFiltrosBitacora({ persona: ID, accion: "aprobo", desde: "2026-11-01", hasta: "ayer", texto: "  x " }),
    { persona: ID, accion: "aprobo", desde: "2026-11-01", texto: "x" });
  assert.deepEqual(leerFiltrosBitacora({ persona: "1 or 1", accion: "a;b" }), {});
});

test("T15: se filtra por cliente (en el detalle o en la factura) y por texto sin acentos", () => {
  const r = { detalle: { cliente_id: ID }, factura: null };
  assert.ok(coincideRegistro({ cliente: ID }, r, ""));
  assert.ok(coincideRegistro({ cliente: ID }, { detalle: null, factura: { cliente_id: ID } }, ""));
  assert.ok(!coincideRegistro({ cliente: ID }, { detalle: null, factura: null }, ""));
  assert.ok(coincideRegistro({ texto: "categoria" }, r, "Cambió una categoría"));
  assert.ok(!coincideRegistro({ texto: "nada" }, r, "algo"));
});

test("T15: un registro sin descripción propia no muestra datos crudos", () => {
  const texto = textoDetalle("cambio_regla", { rfc: "AAA010101AAA", cambio: "regla borrada" });
  assert.equal(texto, "RFC AAA010101AAA · regla borrada");
  assert.doesNotMatch(textoDetalle("subio", { raro: 1 }), /[{}]/);
});
