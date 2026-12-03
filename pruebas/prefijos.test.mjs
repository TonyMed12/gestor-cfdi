// CL-02 (B-10): sugerencia de categoría por clase, familia y segmento de la clave del SAT.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { clasificarConcepto } from "../src/lib/clasificacion/motor.ts";
import { categoriaSugeridaDeClave, PREFIJOS, prefijoDeClave } from "../src/lib/clasificacion/tablas.ts";

const gasto = (clave, extra = {}) => clasificarConcepto({ clave, relacion: "recibida", ...extra });

test("gana el prefijo más largo y su confianza depende del nivel", () => {
  assert.deepEqual(
    [gasto("80141601"), gasto("84121501"), gasto("80101501")].map((r) => [r.categoria, r.confianza]),
    [["Publicidad y marketing", 70], ["Comisiones bancarias", 60], ["Honorarios y servicios profesionales", 50]],
  );
  assert.match(gasto("80141601").motivo, /^Clase 801416 de la clave 80141601$/);
  assert.match(gasto("84131501").motivo, /^Familia 8413/);
});

test("un prefijo sin sugerencia corta la búsqueda en los niveles superiores", () => {
  assert.equal(prefijoDeClave("84131701"), null); // fondos de pensiones, dentro de la familia de seguros
  assert.equal(gasto("84131701").categoria, undefined);
});

test("las inversiones tienen su categoría y lo que no encaja en ninguna queda sin sugerencia", () => {
  assert.deepEqual(["25101501", "95101501", "56101501"].map((c) => categoriaSugeridaDeClave(c)), ["Equipo de transporte", "Inversión en inmuebles", "Mobiliario y equipo"]);
  for (const clave of ["53101501", "84101501", "01010101"]) assert.equal(categoriaSugeridaDeClave(clave), null, clave);
});

test("una clase distinta de la regla base vuelve dudoso el resultado; un segmento distinto, no", () => {
  assert.equal(gasto("80141601", { base: "Seguros" }).dudoso, true);
  assert.equal(gasto("80101501", { base: "Seguros" }).dudoso, false);
  const igual = gasto("80141601", { base: "Publicidad y marketing" });
  assert.deepEqual([igual.confianza, igual.dudoso], [90, false]);
  assert.match(igual.motivo, /la clase coincide$/);
});

test("todas las categorías de los prefijos están en las listas iniciales", () => {
  const sql = ["10-categorias-iniciales", "58-naturaleza-del-comprobante", "63-categorias-en-grupos"]
    .map((f) => readFileSync(new URL(`../supabase/${f}.sql`, import.meta.url), "utf8")).join("\n");
  for (const categoria of new Set(Object.values(PREFIJOS).filter(Boolean))) assert.ok(sql.includes(`'${categoria}'`), categoria);
});

test("la tabla generada coincide con su fuente", () => {
  const fuente = JSON.parse(readFileSync(new URL("../scripts/prefijos-propuestos.json", import.meta.url), "utf8"));
  assert.deepEqual(PREFIJOS, Object.fromEntries(fuente.map((r) => [r.prefijo, r.categoria])));
});
