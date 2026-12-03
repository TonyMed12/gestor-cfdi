// B-22: trazabilidad de cada decisión de clasificación.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { filasDeTraza, VERSION_REGLAS } from "../src/lib/clasificacion/traza.ts";

const concepto = (extra) => ({ id: "c1", categoria: "Seguros", capa: 6, confianza: 50, motivo: "Segmento 84", dudoso: false, alternativas: [], ...extra });

test("B-22: la traza guarda lo propuesto y lo elegido, con la versión de las reglas", () => {
  const [fila] = filasDeTraza([concepto()], new Map([["c1", "Honorarios"]]));
  assert.deepEqual([fila.capa, fila.categoria_propuesta, fila.categoria_elegida, fila.version_reglas], [6, "Seguros", "Honorarios", VERSION_REGLAS]);
});

test("B-22: sin propuesta queda sin capa; sin categoría fijada no hay fila", () => {
  const sin = concepto({ categoria: undefined, capa: null, confianza: undefined, motivo: undefined });
  const [fila] = filasDeTraza([sin], new Map([["c1", "Seguros"]]));
  assert.deepEqual([fila.capa, fila.confianza, fila.categoria_propuesta], [null, 0, null]);
  assert.deepEqual(filasDeTraza([concepto()], new Map()), []);
});

const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const omitir = PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)";

test("B-22: el script 71 se puede repetir y la aprobación automática deja su traza", { skip: omitir }, async () => {
  const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
  const dir = join(raiz, "supabase");
  const db = new PGlite();
  await db.exec(readFileSync(join(raiz, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.exec(readFileSync(join(dir, "71-trazabilidad-de-clasificacion.sql"), "utf8"));
  const D = "00000000-0000-0000-0000-0000000000d1";
  const C = "00000000-0000-0000-0000-0000000000c1";
  const A = "00000000-0000-0000-0000-0000000000a1";
  const F = "00000000-0000-0000-0000-0000000000f1";
  const U = "00000000-0000-0000-0000-0000000000b1";
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [U]);
  await db.exec(`
    insert into public.despacho (id, nombre, rfc) values ('${D}', 'D', 'AAA010101AAA');
    insert into auth.users (id, email) values ('${U}', 'a@d.mx');
    insert into public.usuario (id, despacho_id, nombre, correo, rol) values ('${U}', '${D}', 'Admin', 'a@d.mx', 'administrador');
    insert into public.clientes (id, despacho_id, rfc, razon_social, creado_por) values ('${C}', '${D}', 'BBB010101BBB', 'Cliente', '${U}');
    insert into public.categoria (id, despacho_id, nombre) values ('${D.replace("d1", "e1")}', '${D}', 'De prueba');
    insert into public.archivo (id, cliente_id, tipo, huella_sha256, ruta_original, estado)
      values ('${A}', '${C}', 'xml', '${"a".repeat(64)}', '${C}/x/y.xml', 'por_revisar');
    insert into public.factura (id, archivo_id, cliente_id, uuid_fiscal, tipo_comprobante, relacion, rfc_emisor, rfc_receptor,
      uso_cfdi, subtotal, total, emitido_en, timbrado_en)
      values ('${F}', '${A}', '${C}', '${F}', 'I', 'recibida', 'XAXX010101000', 'BBB010101BBB', 'G03', 100, 116,
      '2026-10-15T12:00:00Z', '2026-10-15T12:00:00Z');
    insert into public.concepto (factura_id, clave_prod_serv, descripcion, cantidad, importe, categoria_id)
      values ('${F}', '01010101', 'Concepto', 1, 100, '${D.replace("d1", "e1")}');
  `);
  await db.query("update public.factura set aprobada_automaticamente = true where id = $1", [F]);
  const { rows } = await db.query("select capa, categoria_elegida, version_reglas from public.clasificacion_concepto");
  assert.deepEqual(rows, [{ capa: 2, categoria_elegida: "De prueba", version_reglas: "aprobacion-automatica" }]);
});
