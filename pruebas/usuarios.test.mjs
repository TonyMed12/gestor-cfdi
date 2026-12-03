// T3 (RF-45, RF-46): reglas para cambiar el rol y restablecer la contraseña.
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { consecuenciasDeCambiarRol, contrasenaTemporal, motivoNoCambiarRol } from "../src/lib/usuarios.ts";
import { describirDetalle } from "../src/lib/bitacora-texto.ts";

const base = { esYo: false, rolActual: "auxiliar", activo: true, rolNuevo: "contador", clienteId: "", otrosAdministradoresActivos: 1 };

test("T3: un auxiliar puede pasar a contador", () => {
  assert.equal(motivoNoCambiarRol(base), null);
});

test("T3: no se cambia el propio rol, ni queda el despacho sin administrador", () => {
  assert.match(motivoNoCambiarRol({ ...base, esYo: true, rolActual: "administrador" }), /el rol propio/);
  assert.match(motivoNoCambiarRol({ ...base, rolActual: "administrador", otrosAdministradoresActivos: 0 }), /sin administrador/);
  assert.equal(motivoNoCambiarRol({ ...base, rolActual: "administrador" }), null);
});

test("T3: rol inválido, mismo rol y portal sin cliente se rechazan", () => {
  assert.equal(motivoNoCambiarRol({ ...base, rolNuevo: "dueño" }), "Debe elegirse un rol.");
  assert.match(motivoNoCambiarRol({ ...base, rolNuevo: "auxiliar" }), /ya tiene ese rol/);
  assert.match(motivoNoCambiarRol({ ...base, rolNuevo: "cliente" }), /a qué cliente/);
  assert.equal(motivoNoCambiarRol({ ...base, rolNuevo: "cliente", clienteId: "x" }), null);
});

test("T3: al pasar a cliente o dejar de serlo se explica lo que se pierde", () => {
  assert.match(consecuenciasDeCambiarRol("contador", "cliente").join(" "), /clientes asignados/);
  assert.match(consecuenciasDeCambiarRol("cliente", "auxiliar").join(" "), /portal/);
  assert.deepEqual(consecuenciasDeCambiarRol("contador", "contador"), []);
});

test("T3: la contraseña temporal es larga, distinta cada vez y sin caracteres confusos", () => {
  const una = contrasenaTemporal(randomInt);
  assert.equal(una.length, 14);
  assert.notEqual(una, contrasenaTemporal(randomInt));
  assert.doesNotMatch(una, /[0O1lI]/);
});

test("T3: ambas acciones se leen en la bitácora y nunca muestran la contraseña", () => {
  assert.equal(describirDetalle("restablecio_contrasena", { nombre: "Ana" }), "Contraseña temporal nueva para Ana");
  assert.equal(describirDetalle("cambio_rol", { nombre: "Ana", rol_anterior: "auxiliar", rol_nuevo: "contador" }), "Ana: de Auxiliar a Contador");
});

const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const omitir = PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)";

test("T3: el script 44 se puede correr dos veces y la bitácora acepta las acciones nuevas", { skip: omitir }, async () => {
  const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
  const db = new PGlite();
  await db.exec(readFileSync(join(raiz, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  const dir = join(raiz, "supabase");
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.exec(readFileSync(join(dir, "44-bitacora-usuarios.sql"), "utf8"));
  const r = await db.query("select unnest(enum_range(null::public.accion_bitacora))::text as a");
  const acciones = r.rows.map((x) => x.a);
  assert.ok(acciones.includes("restablecio_contrasena") && acciones.includes("cambio_rol"));
});
