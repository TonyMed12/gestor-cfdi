// T9 (RNF-18): qué hace cada tecla en la revisión.
import assert from "node:assert/strict";
import { test } from "node:test";
import { accionDeTecla, siguienteEnBandeja } from "../src/lib/atajos-revision.ts";

const base = { conModificador: false, escribiendo: false, enDialogo: false, puedeDecidir: true, pendiente: true };
const accion = (tecla, cambios = {}) => accionDeTecla({ ...base, tecla, ...cambios });

test("T9: cada tecla hace su acción, con o sin mayúsculas", () => {
  assert.equal(accion("a"), "aprobar");
  assert.equal(accion("A"), "aprobar");
  assert.equal(accion("r"), "rechazar");
  assert.equal(accion("c"), "corregir");
  assert.equal(accion("n"), "siguiente");
  assert.equal(accion("ArrowRight"), "siguiente");
  assert.equal(accion("?"), "ayuda");
  assert.equal(accion("x"), null);
  assert.equal(accion("Enter"), null);
});

test("T9: escribir una \"a\" en un campo no aprueba; tampoco con un diálogo abierto o con Ctrl/Alt", () => {
  for (const cambios of [{ escribiendo: true }, { enDialogo: true }, { conModificador: true }]) {
    for (const tecla of ["a", "r", "c", "n", "?"]) assert.equal(accion(tecla, cambios), null);
  }
});

test("T9: el auxiliar y las facturas ya decididas solo pueden avanzar y ver la ayuda", () => {
  for (const cambios of [{ puedeDecidir: false }, { pendiente: false }]) {
    for (const tecla of ["a", "r", "c"]) assert.equal(accion(tecla, cambios), null);
    assert.equal(accion("n", cambios), "siguiente");
    assert.equal(accion("?", cambios), "ayuda");
  }
});

test("T9: la siguiente es la que va después en la bandeja", () => {
  assert.equal(siguienteEnBandeja(["1", "2", "3"], "1"), "2");
  assert.equal(siguienteEnBandeja(["1", "2", "3"], "3"), "1");
  assert.equal(siguienteEnBandeja(["2", "3"], "1"), "2");
  assert.equal(siguienteEnBandeja(["1"], "1"), undefined);
});

test("T17: el filtro de alertas de la bandeja viaja en la URL", async () => {
  const { aParametros, hayFiltros, leerFiltros } = await import("../src/lib/filtros.ts");
  const { filtros } = leerFiltros({ alerta: "69b" });
  assert.equal(aParametros(filtros).alerta, "69b");
  assert.ok(hayFiltros(filtros));
  assert.equal(leerFiltros({ alerta: "x" }).filtros.alerta, undefined);
});
