// O-07 y O-08: una factura cancelada ante el SAT tiene su propio estado y nunca aparece como "Sin consultar".
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { ilegibleParaCliente } from "../src/lib/avisos.ts";
import { esCancelada, estadoSatVisible, estadoVisibleDeArchivo, MOTIVO_CANCELADA } from "../src/lib/cancelada.ts";
import { resumenPortal, vistaDeArchivo } from "../src/lib/portal.ts";

test("cancelada no es \"con error\"; un fallo de lectura sí", () => {
  assert.equal(estadoVisibleDeArchivo("error", MOTIVO_CANCELADA), "cancelada");
  assert.equal(estadoVisibleDeArchivo("error", "El archivo no es un XML válido"), "error");
  assert.equal(esCancelada("por_revisar", MOTIVO_CANCELADA), false);
});

test("la insignia del SAT nunca contradice el motivo", () => {
  assert.equal(estadoSatVisible(null, MOTIVO_CANCELADA), "cancelada");
  assert.equal(estadoSatVisible("vigente", null), "vigente");
  assert.equal(estadoSatVisible(null, null), null);
});

test("no se pide al cliente reenviar una cancelada y el portal no la cuenta como error", () => {
  const archivo = { id: "1", tipo: "xml", estado: "error", motivo_error: MOTIVO_CANCELADA, ruta_original: "a/b.xml", recibido_en: "2026-10-01", tieneFactura: false };
  assert.equal(ilegibleParaCliente(archivo), null);
  assert.equal(vistaDeArchivo("error", MOTIVO_CANCELADA).etiqueta, "Cancelada");
  assert.equal(resumenPortal([{ estado: "error", motivo: MOTIVO_CANCELADA }]).conError, 0);
});

test("el script 52 completa solo las canceladas sin estado, y se puede repetir", async () => {
  const db = new PGlite();
  await db.exec(`create table public.factura (id int, estado_sat text, motivo_exclusion text);
    insert into public.factura values (1, null, 'Cancelada ante el SAT'), (2, null, 'No cuadra'), (3, 'vigente', null);`);
  const sql = readFileSync(new URL("../supabase/52-estado-sat-de-canceladas.sql", import.meta.url), "utf8");
  await db.exec(sql);
  await db.exec(sql);
  const { rows } = await db.query("select estado_sat from public.factura order by id");
  assert.deepEqual(rows.map((r) => r.estado_sat), ["cancelada", null, "vigente"]);
  await db.close();
});
