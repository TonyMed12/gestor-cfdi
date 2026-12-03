// B-19 (CL-12): reglas sugeridas por el historial y su desactivación.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { sugerirPorHistorial } from "../src/lib/clasificacion/historial.ts";
import { clasificarConcepto } from "../src/lib/clasificacion/motor.ts";

const una = (extra) => ({ rfc: "AAA010101AAA", nombre: "Emisor", categorias: ["Seguros"], corregida: false, ...extra });
const cinco = () => Array.from({ length: 5 }, () => una());
const sugerir = (lista, conRegla = [], descartadas = []) => sugerirPorHistorial(lista, new Set(conRegla), new Set(descartadas));

test("B-19: se sugiere tras 5 aprobaciones seguidas iguales y sin corregir", () => {
  assert.deepEqual(sugerir(cinco()), [{ rfc: "AAA010101AAA", nombre: "Emisor", categoria: "Seguros" }]);
  assert.deepEqual(sugerir(cinco().slice(1)), []);
  // Lo anterior a las últimas 5 no cuenta.
  assert.equal(sugerir([...cinco(), una({ corregida: true })]).length, 1);
});

test("B-19: una corrección, otra categoría, una regla existente o haberla ignorado lo impiden", () => {
  assert.deepEqual(sugerir([una({ corregida: true }), ...cinco()]), []);
  assert.deepEqual(sugerir([una({ categorias: ["Hospedaje"] }), ...cinco()]), []);
  assert.deepEqual(sugerir([una({ categorias: ["Seguros", "Hospedaje"] }), ...cinco()]), []);
  assert.deepEqual(sugerir(cinco(), ["AAA010101AAA"]), []);
  assert.deepEqual(sugerir(cinco(), [], ["AAA010101AAA|Seguros"]), []);
});

test("B-19: la regla aprendida entra con confianza 85 y la confirmada con 95", () => {
  const base = { clave: "01010101", relacion: "recibida", deEmisor: "Seguros" };
  assert.equal(clasificarConcepto({ ...base, emisorAprendido: true }).confianza, 85);
  assert.equal(clasificarConcepto(base).confianza, 95);
});

const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const omitir = PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)";

test("B-19: dos facturas corregidas desactivan la regla aprendida; dos conceptos de una misma cuentan una vez", { skip: omitir }, async () => {
  const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
  const dir = join(raiz, "supabase");
  const db = new PGlite();
  await db.exec(readFileSync(join(raiz, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.exec(readFileSync(join(dir, "66-reglas-aprendidas.sql"), "utf8"));
  const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
  const [D, U, C, CAT] = [id(1), id(2), id(3), id(4)];
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [U]);
  await db.exec(`
    insert into public.despacho (id, nombre, rfc) values ('${D}', 'D', 'AAA010101AAA');
    insert into auth.users (id, email) values ('${U}', 'a@x.mx');
    insert into public.usuario (id, despacho_id, nombre, correo, rol) values ('${U}', '${D}', 'A', 'a@x.mx', 'administrador');
    insert into public.clientes (id, despacho_id, razon_social, rfc, creado_por) values ('${C}', '${D}', 'C', 'BBB010101BBB', '${U}');
    insert into public.categoria (id, despacho_id, nombre) values ('${CAT}', '${D}', 'Aprendida');
    insert into public.regla_emisor (despacho_id, rfc, categoria_id, origen) values ('${D}', 'XAXX010101000', '${CAT}', 'aprendida');
  `);
  for (const n of [1, 2]) {
    const ruta = `${C}/${id(10 + n)}/f.xml`;
    await db.exec(`
      insert into public.archivo (id, cliente_id, tipo, huella_sha256, ruta_original, estado)
        values ('${id(10 + n)}', '${C}', 'xml', '${String(n).repeat(64)}', '${ruta}', 'por_revisar');
      insert into public.factura (id, archivo_id, cliente_id, uuid_fiscal, tipo_comprobante, relacion, rfc_emisor, rfc_receptor, uso_cfdi, subtotal, total, emitido_en, timbrado_en)
        values ('${id(20 + n)}', '${id(10 + n)}', '${C}', '${id(20 + n)}', 'I', 'recibida', 'XAXX010101000', 'BBB010101BBB', 'G03', 100, 116, '2026-10-15T12:00:00Z', '2026-10-15T12:00:00Z');
      insert into public.concepto (id, factura_id, clave_prod_serv, descripcion, cantidad, importe) values
        ('${id(30 + n)}', '${id(20 + n)}', '01010101', 'a', 1, 50), ('${id(40 + n)}', '${id(20 + n)}', '01010101', 'b', 1, 50);
    `);
  }
  const corregir = (concepto, nueva = "Otra") =>
    db.query("insert into public.clasificacion_historial (concepto_id, categoria_nueva) values ($1, $2)", [concepto, nueva]);
  const reglas = async () => (await db.query("select correcciones from public.regla_emisor")).rows;

  await corregir(id(31), "Aprendida"); // misma categoría: no es corregir la regla
  assert.deepEqual(await reglas(), [{ correcciones: 0 }]);
  await corregir(id(31));
  await corregir(id(41));
  assert.deepEqual(await reglas(), [{ correcciones: 1 }]);
  await corregir(id(32));
  assert.deepEqual(await reglas(), []);
  const descartadas = (await db.query("select motivo from public.regla_emisor_descartada")).rows;
  assert.deepEqual(descartadas, [{ motivo: "desactivada" }]);
});
