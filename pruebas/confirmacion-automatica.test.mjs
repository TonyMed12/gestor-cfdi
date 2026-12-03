// T5: el script 46 (columnas nuevas y confirmación automática en la bitácora) y la política sobre PDF reales de prueba.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const omitir = PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)";

test("T5: el script 46 se repite sin error, trae los valores por omisión y limita el umbral", { skip: omitir }, async () => {
  const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
  const db = new PGlite();
  await db.exec(readFileSync(join(raiz, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  const dir = join(raiz, "supabase");
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.exec(readFileSync(join(dir, "46-confirmacion-automatica.sql"), "utf8"));
  const d = "00000000-0000-4000-8000-000000000001";
  await db.exec(`insert into public.despacho (id, nombre, rfc) values ('${d}', 'D', 'AAA010101AAA');
    insert into public.configuracion_despacho (despacho_id) values ('${d}');`);
  const r = await db.query("select confirmar_auto, umbral_confianza from public.configuracion_despacho");
  assert.deepEqual(r.rows[0], { confirmar_auto: false, umbral_confianza: 90 });
  await assert.rejects(db.exec("update public.configuracion_despacho set umbral_confianza = 49"));
  await db.exec(`insert into public.bitacora (accion, despacho_id, detalle) values ('confirmo_automaticamente', '${d}', '{}')`);
  await assert.rejects(db.exec(`insert into public.bitacora (accion, despacho_id, detalle) values ('aprobo', '${d}', '{}')`));
  const c = await db.query("select count(*)::int n from information_schema.columns where table_name = 'lectura_documento' and column_name in ('confirmada_automaticamente','confianza_minima')");
  assert.equal(c.rows[0].n, 2);
});

const { leerDocumento } = await import("../src/lib/leer-documento.ts");
const { generarPdfs } = await import("./pdf-sinteticos/generar.mjs");

test("T5: un PDF con texto y todo etiquetado se confirma al 90 %; apagado o al 100 % queda por confirmar", async () => {
  let limpio;
  for (const p of await generarPdfs()) {
    const d = await leerDocumento(p.bytes, "pdf", { auto: true, umbral: 90 });
    if (d.confirmadaAuto) { limpio = p; assert.equal(d.porConfirmar, null); assert.equal(d.confianzaMinima, 99); break; }
  }
  assert.ok(limpio, "ningún PDF de prueba se confirmó solo");
  for (const politica of [{ auto: false, umbral: 90 }, { auto: true, umbral: 100 }]) {
    const d = await leerDocumento(limpio.bytes, "pdf", politica);
    assert.equal(d.confirmadaAuto, false);
    assert.ok(d.porConfirmar);
  }
});
