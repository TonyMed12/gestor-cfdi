// CL-04 en la base (script 58): la bandeja marca y ordena igual que el motor con nómina, notas de crédito, pagos y
// traslados, en un Postgres en memoria (PGlite).
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { filtrosParaLaBase, reglasParaLaBase } from "../src/lib/bandeja-parametros.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const omitir = PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)";
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

test("script 58: categoría de sueldos y prioridad de la bandeja según la naturaleza del comprobante", { skip: omitir }, async () => {
  const db = new PGlite();
  await db.exec(readFileSync(join(RAIZ, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  const dir = join(RAIZ, "supabase");
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.exec(`
    insert into public.despacho (id, nombre, rfc) values ('${id(1)}', 'Despacho', 'AAA010101AAA');
    insert into auth.users (id) values ('${id(3)}');
    insert into public.usuario (id, despacho_id, nombre, correo, rol) values ('${id(3)}', '${id(1)}', 'Admin', 'a@x.mx', 'administrador');
    insert into public.clientes (id, despacho_id, razon_social, rfc, creado_por) values ('${id(2)}', '${id(1)}', 'Cliente', 'CLI010101AAA', '${id(3)}');
  `);
  const script = readFileSync(join(dir, "58-naturaleza-del-comprobante.sql"), "utf8");
  await db.exec(script);
  await db.exec(script); // se puede repetir: no duplica la categoría
  assert.equal((await db.query("select count(*)::int as n from public.categoria where nombre = 'Sueldos y salarios'")).rows[0].n, 1);

  // La clave 01010101 no tiene regla ni división: una recibida normal queda sin categoría.
  const alta = async (n, tipo, relacion, { clave = "01010101", estado = "por_revisar" } = {}) => {
    await db.query(
      "insert into public.archivo (id, cliente_id, tipo, huella_sha256, ruta_original, estado) values ($1, $2, 'xml', $3, $4, 'por_revisar')",
      [id(100 + n), id(2), String(100 + n).padStart(64, "0"), `${id(2)}/${id(100 + n)}/f.xml`],
    );
    await db.query(
      `insert into public.factura (id, archivo_id, cliente_id, uuid_fiscal, tipo_comprobante, relacion, rfc_emisor, rfc_receptor,
         uso_cfdi, subtotal, total, estado_revision, emitido_en, timbrado_en)
       values ($1, $2, $3, $4, $5, $6, 'XAXX010101000', 'CLI010101AAA', 'G03', 100, 100, $7, $8, $8)`,
      [id(200 + n), id(100 + n), id(2), `UUID-${n}`, tipo, relacion, estado, `2026-11-${String(n).padStart(2, "0")}T12:00:00Z`],
    );
    await db.query("insert into public.concepto (factura_id, clave_prod_serv, descripcion, cantidad, importe) values ($1, $2, 'x', 1, 100)", [id(200 + n), clave]);
  };
  await alta(1, "I", "recibida", { clave: "80141629" }); // original con sugerencia, todavía pendiente
  await alta(2, "E", "recibida"); // nota que hereda de la 1
  await alta(3, "E", "recibida"); // nota sin relacionado
  await alta(4, "P", "recibida");
  await alta(5, "T", "recibida");
  await alta(6, "N", "emitida");
  await alta(7, "I", "recibida"); // sin categoría
  await db.query("insert into public.factura_relacion (factura_id, tipo_relacion, uuid_relacionado) values ($1, '01', 'UUID-1')", [id(202)]);

  const r = (await db.query("select public.bandeja_pendientes($1::jsonb, $2::jsonb, 'prioridad', 1, 10) as r",
    [JSON.stringify(filtrosParaLaBase({ orden: "prioridad" })), JSON.stringify(reglasParaLaBase())])).rows[0].r;
  const sinCategoria = Object.fromEntries(r.filas.map((f) => [f.id, f.sin_categoria]));
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map((n) => sinCategoria[id(200 + n)]), [false, false, true, false, false, false, true]);
  assert.deepEqual(r.ids.slice(0, 2), [id(207), id(203)]); // solo las que de verdad no tienen categoría van primero
});
