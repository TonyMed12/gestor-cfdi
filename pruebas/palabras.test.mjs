// CL-03 (B-11): reglas por la descripción, con normalización, palabras completas y exclusiones.
import assert from "node:assert/strict";
import { test } from "node:test";
import { clasificarConcepto } from "../src/lib/clasificacion/motor.ts";
import { normalizar, palabrasSolas, reglasDeConcepto } from "../src/lib/clasificacion/palabras.ts";

const categorias = (texto) => palabrasSolas(texto).map((h) => h.categoria);
const gasto = (clave, descripcion, extra = {}) => clasificarConcepto({ clave, descripcion, relacion: "recibida", ...extra });

test("la descripción se normaliza: sin acentos, mayúsculas, números ni signos", () => {
  assert.equal(normalizar("  Asesoría CONTABLE (marzo-2026), S.A. "), "asesoria contable marzo s a");
});

test("se compara por palabra completa: «papel» no se activa con «papelera»", () => {
  assert.deepEqual(categorias("Papelera metálica"), []);
  assert.deepEqual(categorias("Papel bond carta"), ["Gastos de oficina y papelería"]);
  assert.deepEqual(categorias("Papeles de colores"), ["Gastos de oficina y papelería"]);
});

test("las exclusiones apagan la regla", () => {
  assert.deepEqual(categorias("Renta de licencia de software"), ["Equipo de cómputo y software"]);
  assert.deepEqual(categorias("Cuota del seguro social"), []);
  assert.deepEqual(categorias("Consumo de energía eléctrica"), ["Servicios (luz, agua, internet, teléfono)"]);
});

test("una regla de concepto exige la clave y la palabra a la vez", () => {
  assert.equal(reglasDeConcepto("80101500", "Asesoría contable")[0].categoria, "Honorarios y servicios profesionales");
  assert.deepEqual(reglasDeConcepto("43211500", "Asesoría contable"), []);
});

test("aceptación: clave genérica de servicios con «asesoría contable» es honorarios, Media o Alta", () => {
  const r = gasto("80101500", "Asesoría contable");
  assert.deepEqual([r.categoria, r.capa, r.confianza >= 60], ["Honorarios y servicios profesionales", 3, true]);
});

test("aceptación: clave 01010101 con «renta de oficina» es renta, Media por palabra", () => {
  const r = gasto("01010101", "Renta de oficina");
  assert.deepEqual([r.categoria, r.capa, r.origen, r.confianza], ["Renta de local o equipo", 7, "palabra", 60]);
});

test("una emitida no toma categorías de gasto por la descripción", () => {
  const r = clasificarConcepto({ clave: "80101500", descripcion: "Asesoría contable", relacion: "emitida" });
  assert.equal(r.categoria, "Servicios prestados");
});
