// T8 (RF-49): correo y teléfono del cliente y el script 47.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { leerContacto } from "../src/lib/contacto.ts";
import { enlaceMailto } from "../src/lib/avisos.ts";

test("T8: correo y teléfono son opcionales y se revisa su formato", () => {
  assert.deepEqual(leerContacto("", " "), { correo: null, telefono: null });
  assert.deepEqual(leerContacto(" Ana@Empresa.MX ", "55 1234-5678"), { correo: "ana@empresa.mx", telefono: "55 1234-5678" });
  assert.ok("error" in leerContacto("ana@empresa", ""));
  assert.ok("error" in leerContacto("", "123"));
});

test("T8: el enlace de correo lleva el destinatario, el asunto y el cuerpo", () => {
  assert.match(enlaceMailto({ asunto: "A", texto: "B" }, "ana@empresa.mx"), /^mailto:ana@empresa\.mx\?subject=A&body=B$/);
});

const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const omitir = PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)";

test("T8: el script 47 se repite sin error y rechaza un correo mal escrito", { skip: omitir }, async () => {
  const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
  const db = new PGlite();
  await db.exec(readFileSync(join(raiz, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  const dir = join(raiz, "supabase");
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.exec(readFileSync(join(dir, "47-contacto-del-cliente.sql"), "utf8"));
  const d = "00000000-0000-4000-8000-000000000001";
  const u = "00000000-0000-4000-8000-000000000002";
  await db.exec(`insert into public.despacho (id, nombre, rfc) values ('${d}', 'D', 'AAA010101AAA')`);
  await db.exec(`insert into auth.users (id) values ('${u}');
    insert into public.usuario (id, despacho_id, nombre, correo, rol) values ('${u}', '${d}', 'U', 'u@d.mx', 'administrador')`);
  const alta = (correo) => db.exec(`insert into public.clientes (despacho_id, razon_social, rfc, correo, creado_por) values ('${d}', 'C', 'BBB010101BB${correo.length % 10}', '${correo}', '${u}')`);
  await alta("ana@empresa.mx");
  await assert.rejects(alta("sin-arroba"));
});
