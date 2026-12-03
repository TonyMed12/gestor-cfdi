// T21: cuándo se ofrece crear una regla por emisor.
import assert from "node:assert/strict";
import { test } from "node:test";
import { reglaSugerida } from "../src/lib/regla-sugerida.ts";

const categorias = [{ id: "p", nombre: "Papelería" }, { id: "c", nombre: "Combustible" }];
const factura = { relacion: "recibida", emisorRfc: "AAA010101AAA", conceptos: [{ id: "1", categoria: "Papelería" }, { id: "2" }] };

test("T21: se ofrece cuando se corrige hacia una sola categoría del despacho", () => {
  assert.deepEqual(reglaSugerida(factura, { 1: "c" }, categorias), { rfc: "AAA010101AAA", categoriaId: "c", categoria: "Combustible" });
});

test("T21: no se ofrece sin cambio real, con varias categorías, en emitidas o con una categoría de cliente", () => {
  assert.equal(reglaSugerida(factura, {}, categorias), undefined);
  assert.equal(reglaSugerida(factura, { 1: "p" }, categorias), undefined);
  assert.equal(reglaSugerida(factura, { 1: "c", 2: "p" }, categorias), undefined);
  assert.equal(reglaSugerida({ ...factura, relacion: "emitida" }, { 1: "c" }, categorias), undefined);
  assert.equal(reglaSugerida(factura, { 1: "propia-del-cliente" }, categorias), undefined);
});
