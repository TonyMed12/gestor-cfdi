// B-21 (CL-11): reglas por monto (gasto o inversión) y reglas por uso del CFDI.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { filtrosParaLaBase, reglasParaLaBase } from "../src/lib/bandeja-parametros.ts";
import { motivoDeMontoInvalido } from "../src/lib/clasificacion/montos.ts";
import { clasificarConcepto } from "../src/lib/clasificacion/motor.ts";
import { cambiosEntre, SIN_REGLAS_PROPIAS } from "../src/lib/clasificacion/propias.ts";

const COMPUTO = "Equipo de cómputo y software";
const GASTO = "Papelería y artículos de oficina";
const monto = (extra) => ({ categoria: COMPUTO, condicion: "menor", monto: 5000, destino: GASTO, ...extra });
const reglas = (extra) => ({ ...SIN_REGLAS_PROPIAS, ...extra });
const equipo = (extra) => ({
  clave: "01010101", relacion: "recibida", usoCfdi: "I04", importeEnPesos: 900, reglas: reglas({ montos: [monto()] }), ...extra,
});

test("B-21: bajo el umbral se propone como gasto y la categoría anterior queda de alternativa", () => {
  const r = clasificarConcepto(equipo());
  assert.equal(r.categoria, GASTO);
  assert.equal(r.capa, 5);
  assert.match(r.motivo, /por monto \(menor que \$5,000\.00\)/);
  assert.equal(r.alternativas[0].categoria, COMPUTO);
});

test("B-21: desde el umbral, sin importe o sin regla no cambia nada", () => {
  for (const extra of [{ importeEnPesos: 5000 }, { importeEnPesos: undefined }, { reglas: undefined }]) {
    assert.equal(clasificarConcepto(equipo(extra)).categoria, COMPUTO);
  }
  const desde = reglas({ montos: [monto({ condicion: "desde" })] });
  assert.equal(clasificarConcepto(equipo({ importeEnPesos: 5000, reglas: desde })).categoria, GASTO);
  assert.equal(clasificarConcepto(equipo({ importeEnPesos: 4999.99, reglas: desde })).categoria, COMPUTO);
});

test("B-21: la regla por monto no cambia una decisión del contador ni se aplica en cadena", () => {
  assert.equal(clasificarConcepto(equipo({ manual: COMPUTO })).categoria, COMPUTO);
  assert.equal(clasificarConcepto(equipo({ deEmisor: COMPUTO })).categoria, COMPUTO);
  const cadena = reglas({ montos: [monto(), monto({ categoria: GASTO, destino: "Seguros" })] });
  assert.equal(clasificarConcepto(equipo({ reglas: cadena })).categoria, GASTO);
});

test("B-21: se rechazan las reglas por monto incompletas o de ingreso", () => {
  assert.equal(motivoDeMontoInvalido(monto()), null);
  assert.match(motivoDeMontoInvalido(monto({ destino: COMPUTO })), /distintas/);
  assert.match(motivoDeMontoInvalido(monto({ monto: 0 })), /mayor que cero/);
  assert.match(motivoDeMontoInvalido(monto({ monto: Number("abc") })), /mayor que cero/);
  assert.match(motivoDeMontoInvalido(monto({ destino: "Ventas de bienes" })), /gasto/);
});

test("B-21: el despacho cambia o apaga un uso del CFDI, y la bandeja recibe el cambio", () => {
  const cambiado = reglas({ usos: { I04: "Mobiliario y equipo", I02: null } });
  const con = (usoCfdi) => clasificarConcepto({ clave: "01010101", relacion: "recibida", usoCfdi, reglas: cambiado });
  assert.equal(con("I04").categoria, "Mobiliario y equipo");
  assert.match(con("I04").motivo, /regla del despacho/);
  assert.equal(con("I02").categoria, undefined);
  assert.equal(con("I03").categoria, "Equipo de transporte");
  const { usos } = reglasParaLaBase(cambiado);
  assert.equal(usos.I04, "Mobiliario y equipo");
  assert.equal("I02" in usos, false);
  assert.equal(usos.I03, "Equipo de transporte");
});

test("B-21: «Probar» compara las reglas vigentes con las propuestas", () => {
  const conceptos = [{ entrada: equipo({ reglas: undefined }), aprobado: false }];
  const cambios = cambiosEntre(conceptos, reglas(), reglas({ montos: [monto()] }));
  assert.deepEqual([cambios[0].antes, cambios[0].despues], [COMPUTO, GASTO]);
});

const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const omitir = PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)";

test("B-21: el script 70 se puede repetir y la base rechaza reglas mal formadas", { skip: omitir }, async () => {
  const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
  const dir = join(raiz, "supabase");
  const db = new PGlite();
  await db.exec(readFileSync(join(raiz, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.exec(readFileSync(join(dir, "70-reglas-por-monto-y-uso.sql"), "utf8"));
  const D = "00000000-0000-0000-0000-0000000000d1";
  await db.exec(`insert into public.despacho (id, nombre, rfc) values ('${D}', 'D', 'AAA010101AAA')`);
  const crear = async (nombre) => (await db.query(
    "insert into public.categoria (despacho_id, nombre) values ($1, $2) returning id", [D, nombre])).rows[0].id;
  const [a, b] = [await crear("Una de prueba"), await crear("Otra de prueba")];
  const insertar = (origen, destino, condicion, importe) => db.query(
    "insert into public.regla_monto (despacho_id, categoria_origen_id, categoria_id, condicion, monto) values ($1, $2, $3, $4, $5)",
    [D, origen, destino, condicion, importe]);
  await insertar(a, b, "menor", 100);
  await assert.rejects(insertar(a, b, "menor", 200)); // una sola por categoría y condición
  await assert.rejects(insertar(a, a, "desde", 100));
  await assert.rejects(insertar(a, b, "desde", 0));
  await assert.rejects(insertar(a, b, "igual", 100));
  const uso = (clave) => db.query("insert into public.regla_uso (despacho_id, uso, categoria_id) values ($1, $2, null)", [D, clave]);
  await uso("I04");
  await assert.rejects(uso("D01"));
  await db.query("select public.bandeja_pendientes($1::jsonb, $2::jsonb)", [
    JSON.stringify(filtrosParaLaBase({ orden: "prioridad" })),
    JSON.stringify(reglasParaLaBase(reglas({ usos: { I04: null, G01: "Seguros" } }))),
  ]);
});
