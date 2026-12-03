// B-06 (C-07): qué sube a prioridad «alta», en la base (script 59) y en la aplicación.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { criterioParaLaBase, filtrosParaLaBase, reglasParaLaBase } from "../src/lib/bandeja-parametros.ts";
import { ordenarBandeja } from "../src/lib/filtros.ts";
import { MOTIVOS_DE_PRIORIDAD, motivoDePrioridad } from "../src/lib/prioridad.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const omitir = PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)";
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test("el motivo de prioridad sigue un orden fijo y sin señales la prioridad es normal", () => {
  assert.equal(motivoDePrioridad({}), undefined);
  assert.equal(motivoDePrioridad({ atipico: true, efectivo: true }), MOTIVOS_DE_PRIORIDAD.efectivo);
  assert.equal(motivoDePrioridad({ atipico: true, lista69b: true, cancelada: true }), MOTIVOS_DE_PRIORIDAD.cancelada);
});

test("orden por prioridad en la aplicación: altas, sin categoría y el resto", () => {
  const f = (i, alta, sinCategoria) => ({ id: i, alta, sinCategoria, fecha: `2026-11-0${i}`, total: 1 });
  const filas = [f("1", true, false), f("2", false, true), f("3", false, false), f("4", true, true)];
  assert.deepEqual(ordenarBandeja(filas, "prioridad").map((x) => x.id), ["4", "1", "2", "3"]);
});

test("script 59: solo las alertas urgentes son de prioridad alta, con su motivo", { skip: omitir }, async () => {
  const db = new PGlite();
  await db.exec(readFileSync(join(RAIZ, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  const dir = join(RAIZ, "supabase");
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.exec(readFileSync(join(dir, "59-prioridad-por-alertas.sql"), "utf8")); // se puede repetir
  await db.exec(`
    insert into public.despacho (id, nombre, rfc) values ('${id(1)}', 'Despacho', 'AAA010101AAA');
    insert into auth.users (id) values ('${id(3)}');
    insert into public.usuario (id, despacho_id, nombre, correo, rol) values ('${id(3)}', '${id(1)}', 'Admin', 'a@x.mx', 'administrador');
    insert into public.clientes (id, despacho_id, razon_social, rfc, creado_por) values ('${id(2)}', '${id(1)}', 'Cliente', 'CLI010101AAA', '${id(3)}');
    insert into public.lista_69b (despacho_id, rfc, nombre, situacion, fecha_lista)
      values ('${id(1)}', 'LIS010101AAA', 'Listado', 'Definitivo', '2026-11-30');
  `);
  const alta = async (n, { rfc = `PRO0101${String(n).padStart(2, "0")}AAA`, total = 100, forma = "03", sat = "vigente", clave = "80141629" } = {}) => {
    await db.query(
      "insert into public.archivo (id, cliente_id, tipo, huella_sha256, ruta_original, estado) values ($1, $2, 'xml', $3, $4, 'por_revisar')",
      [id(100 + n), id(2), String(100 + n).padStart(64, "0"), `${id(2)}/${id(100 + n)}/f.xml`],
    );
    await db.query(
      `insert into public.factura (id, archivo_id, cliente_id, uuid_fiscal, tipo_comprobante, relacion, rfc_emisor, rfc_receptor,
         uso_cfdi, forma_pago, subtotal, total, moneda, estado_sat, fecha_consulta_sat, estado_revision, emitido_en, timbrado_en)
       values ($1, $2, $3, $4, 'I', 'recibida', $5, 'CLI010101AAA', 'G03', $6, $7, $7, 'MXN', $8, '2026-11-30', 'por_revisar', $9, $9)`,
      [id(200 + n), id(100 + n), id(2), `UUID-${n}`, rfc, forma, total, sat, `2026-11-${String(n).padStart(2, "0")}T12:00:00Z`],
    );
    await db.query("insert into public.concepto (factura_id, clave_prod_serv, descripcion, cantidad, importe) values ($1, $2, 'x', 1, $3)",
      [id(200 + n), clave, total]);
  };
  await alta(1, { sat: "cancelada" });
  await alta(2, { rfc: "LIS010101AAA" });
  await alta(3, { forma: "01", total: 5000 });
  for (let n = 4; n <= 9; n++) await alta(n, { rfc: "HAB010101AAA", total: 100 + n }); // historial del proveedor
  await alta(10, { rfc: "HAB010101AAA", total: 9000 }); // monto atípico
  await alta(11, { clave: "01010101" }); // sin categoría: no es alta
  await alta(12); // proveedor nuevo, sin alertas

  const r = (await db.query("select public.bandeja_pendientes($1::jsonb, $2::jsonb, 'prioridad', 1, 20) as r", [
    JSON.stringify(filtrosParaLaBase({ orden: "prioridad" })),
    JSON.stringify({ ...reglasParaLaBase(), criterio: criterioParaLaBase(2000) }),
  ])).rows[0].r;
  const motivo = Object.fromEntries(r.filas.map((f) => [f.id, f.motivo_alta]));
  const de = (n) => motivo[id(200 + n)];
  assert.equal(de(1), MOTIVOS_DE_PRIORIDAD.cancelada);
  assert.equal(de(2), MOTIVOS_DE_PRIORIDAD.lista69b);
  assert.equal(de(3), MOTIVOS_DE_PRIORIDAD.efectivo);
  assert.equal(de(10), MOTIVOS_DE_PRIORIDAD.atipico);
  for (const n of [4, 9, 11, 12]) assert.equal(de(n), null, `la factura ${n} no es de prioridad alta`);
  // Primero las altas (las más recientes antes), después la que no tiene categoría y al final el resto.
  assert.deepEqual(r.ids.slice(0, 6), [10, 3, 2, 1, 11, 12].map((n) => id(200 + n)));

  // Sin criterio (aplicación anterior) la función sigue respondiendo: solo la cancelada es alta.
  const viejo = (await db.query("select public.bandeja_pendientes($1::jsonb, $2::jsonb, 'prioridad', 1, 20) as r",
    [JSON.stringify(filtrosParaLaBase({ orden: "prioridad" })), JSON.stringify(reglasParaLaBase())])).rows[0].r;
  assert.deepEqual(viejo.filas.filter((f) => f.motivo_alta).map((f) => f.id), [id(201)]);
});
