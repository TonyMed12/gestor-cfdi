// O-06, C-15 y C-16.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { ACCIONES, describirDetalle } from "../src/lib/bitacora-texto.ts";

test("O-06: las dos acciones se leen con la persona afectada y salen en el filtro", () => {
  assert.equal(describirDetalle("quito_app_codigos", { nombre: "Ana" }), "Se quitó la app de códigos de Ana");
  assert.equal(describirDetalle("cambio_dos_pasos", { nombre: "Ana", exigir: false }), "Ana: verificación en dos pasos opcional");
  assert.ok(ACCIONES.quito_app_codigos && ACCIONES.cambio_dos_pasos);
});

test("O-06: solo el administrador puede hacerlas y se anotan antes de cambiar algo", () => {
  const codigo = readFileSync(new URL("../src/app/usuarios/acciones.ts", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  for (const [nombre, accion, cambio] of [["exigirDosPasos", "cambio_dos_pasos", ".update({ exigir_dos_pasos"], ["restablecerDosPasos", "quito_app_codigos", "deleteFactor"]]) {
    const cuerpo = codigo.split("export async function " + nombre)[1].split("export async function")[0];
    assert.ok(cuerpo.indexOf("administradorActual()") >= 0);
    assert.ok(cuerpo.indexOf(accion) > 0 && cuerpo.indexOf(accion) < cuerpo.indexOf(cambio), nombre);
  }
});

test("C-15: el cierre dice cuántas quedaron incluidas y excluidas", () => {
  assert.equal(
    describirDetalle("cerro_periodo", { mes_anio: "2026-10", facturas: 3, incluidas: 2, excluidas: 1 }),
    "Octubre 2026 · 3 facturas: 2 incluidas y 1 excluida",
  );
});

test("C-16: cada opción del filtro tiene su propio nombre", () => {
  assert.equal(ACCIONES.corrigio, "Corrigió la clasificación");
  assert.equal(ACCIONES.rechazo, "Rechazó una factura");
});

test("O-06: la base acepta las acciones nuevas y el script 53 se puede repetir", async () => {
  const db = new PGlite();
  const raiz = new URL("../", import.meta.url);
  await db.exec(readFileSync(new URL("pruebas/aislamiento/supabase-simulado.sql", raiz), "utf8"));
  for (const f of readdirSync(new URL("supabase/", raiz)).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(new URL("supabase/" + f, raiz), "utf8"));
  }
  await db.exec(readFileSync(new URL("supabase/53-bitacora-dos-pasos.sql", raiz), "utf8"));
  const r = await db.query("select unnest(enum_range(null::public.accion_bitacora))::text as a");
  const acciones = r.rows.map((x) => x.a);
  assert.ok(acciones.includes("quito_app_codigos") && acciones.includes("cambio_dos_pasos"));
  await db.close();
});
