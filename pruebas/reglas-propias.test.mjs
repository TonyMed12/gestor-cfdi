// B-18 (CL-11): reglas propias del despacho y «Probar».
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { filtrosParaLaBase, reglasParaLaBase } from "../src/lib/bandeja-parametros.ts";
import { clasificarConcepto } from "../src/lib/clasificacion/motor.ts";
import { armarReglas, cambiosPorRegla, leerPalabras, motivoDeReglaInvalida } from "../src/lib/clasificacion/propias.ts";

const regla = (extra) => ({ tipo: "palabra", prefijo: "", palabras: ["croqueta"], excluye: [], categoria: "Compras de mercancía o insumos", ...extra });
const concepto = (extra) => ({ clave: "01010101", descripcion: "Croquetas para la mascota", relacion: "recibida", ...extra });

test("B-18: las palabras se normalizan y se separan por comas", () => {
  assert.deepEqual(leerPalabras("Fibra Óptica, café,, CAFÉ, (x)"), ["fibra optica", "cafe", "x"]);
});

test("B-18: se rechazan las reglas incompletas o que pisarían otra pantalla", () => {
  assert.equal(motivoDeReglaInvalida(regla()), null);
  assert.match(motivoDeReglaInvalida(regla({ palabras: [] })), /palabra/);
  assert.match(motivoDeReglaInvalida(regla({ palabras: ["ab"] })), /3 letras/);
  assert.match(motivoDeReglaInvalida(regla({ tipo: "prefijo", prefijo: "123", palabras: [] })), /dígitos/);
  assert.match(motivoDeReglaInvalida(regla({ tipo: "prefijo", prefijo: "10101501", palabras: [] })), /Claves del SAT/);
  assert.match(motivoDeReglaInvalida(regla({ tipo: "prefijo", prefijo: "10", palabras: [], categoria: "Ventas de bienes" })), /gasto/);
});

test("B-18: una regla propia clasifica lo que antes no se clasificaba y va antes que las de fábrica", () => {
  assert.equal(clasificarConcepto(concepto()).categoria, undefined);
  assert.equal(clasificarConcepto(concepto({ reglas: armarReglas([regla()]) })).categoria, "Compras de mercancía o insumos");
  const gasolina = concepto({ descripcion: "Gasolina magna", reglas: armarReglas([regla({ palabras: ["gasolina"], categoria: "Seguros" })]) });
  assert.equal(clasificarConcepto(gasolina).categoria, "Seguros");
  const excluida = concepto({ reglas: armarReglas([regla({ excluye: ["mascota"] })]) });
  assert.equal(clasificarConcepto(excluida).categoria, undefined);
});

test("B-18: «Probar» dice qué conceptos cambiarían, sin contar los que no", () => {
  const conceptos = [
    { entrada: concepto(), aprobado: false },
    { entrada: concepto({ descripcion: "Otra cosa" }), aprobado: false },
  ];
  const cambios = cambiosPorRegla(conceptos, [], regla());
  assert.equal(cambios.length, 1);
  assert.equal(cambios[0].despues, "Compras de mercancía o insumos");
});

const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const omitir = PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)";

test("B-18: el script 65 se puede repetir y la base no admite palabras sin normalizar", { skip: omitir }, async () => {
  const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
  const dir = join(raiz, "supabase");
  const db = new PGlite();
  await db.exec(readFileSync(join(raiz, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.exec(readFileSync(join(dir, "65-reglas-propias.sql"), "utf8"));
  await db.exec(`insert into public.despacho (id, nombre, rfc) values ('00000000-0000-0000-0000-0000000000d1', 'D', 'AAA010101AAA')`);
  const { rows } = await db.query("select id from public.categoria limit 1");
  const categoria = rows[0]?.id ?? (await db.query(
    "insert into public.categoria (despacho_id, nombre) values ('00000000-0000-0000-0000-0000000000d1', 'X') returning id")).rows[0].id;
  const insertar = (palabras, patron = null, tipo = "palabra") => db.query(
    "insert into public.regla_clasificacion (despacho_id, tipo, patron, palabras, categoria_id) values ('00000000-0000-0000-0000-0000000000d1', $1, $2, $3, $4)",
    [tipo, patron, palabras, categoria]);
  await insertar(["croqueta"]);
  await assert.rejects(insertar(["a|b.*"]));
  await assert.rejects(insertar(["croqueta"], "10"));
  await assert.rejects(insertar([], null, "prefijo"));
  // La bandeja acepta las reglas propias dentro de p_reglas.
  const propias = armarReglas([regla(), regla({ tipo: "prefijo", prefijo: "10", palabras: [] }), regla({ tipo: "concepto", prefijo: "80" })]);
  await db.query("select public.bandeja_pendientes($1::jsonb, $2::jsonb)",
    [JSON.stringify(filtrosParaLaBase({ orden: "prioridad" })), JSON.stringify(reglasParaLaBase(propias))]);
});
