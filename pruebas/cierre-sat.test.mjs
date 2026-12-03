// O-14: no se cierra sin consulta reciente al SAT; la excepción exige motivo y queda registrada.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { describirDetalle } from "../src/lib/bitacora-texto.ts";
import { horasVigenciaSat, leerMotivoSinSat, mensajeErrorCierre, sinConsultaReciente } from "../src/lib/cierre.ts";

const AHORA = new Date("2026-12-02T18:00:00Z");
const f = (estado_revision, fecha_consulta_sat) => ({ estado_revision, fecha_consulta_sat });

test("solo cuentan las incluidas sin consulta de las últimas horas", () => {
  const facturas = [f("clasificado", null), f("clasificado", "2026-12-01T10:00:00Z"), f("clasificado", "2026-12-02T10:00:00Z"), f("excluido", null)];
  assert.equal(sinConsultaReciente(facturas, AHORA), 2);
  assert.equal(sinConsultaReciente(facturas, AHORA, 48), 1);
  assert.equal(horasVigenciaSat("48"), 48);
  assert.equal(horasVigenciaSat("nada"), 24);
});

test("la excepción exige un motivo y se lee en la bitácora", () => {
  assert.ok("error" in leerMotivoSinSat("no"));
  assert.deepEqual(leerMotivoSinSat("  SAT caído  "), { motivo: "SAT caído" });
  assert.match(describirDetalle("cerro_periodo", { mes_anio: "2026-10", motivo_sin_sat: "SAT caído" }), /consulta al SAT pendiente · Motivo: SAT caído/);
  assert.match(mensajeErrorCierre({ code: "PC004" }), /consulta reciente al SAT/);
});

test("la base rechaza el cierre sin consulta y lo acepta con consulta o con motivo en la bitácora", async () => {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('t.uid', true), '')::uuid $$;
    create table public.periodo (id int primary key, estado text);
    create table public.factura (periodo_id int, estado_revision text, fecha_consulta_sat timestamptz);
    create table public.bitacora (accion text, usuario_id uuid, detalle jsonb, ocurrido_en timestamptz default now());
    insert into public.periodo values (1, 'abierto'), (2, 'abierto'), (3, 'abierto');
    insert into public.factura values (1, 'clasificado', null), (2, 'clasificado', now()), (3, 'clasificado', now() - interval '2 days');
    set t.uid = '00000000-0000-4000-8000-000000000001';`);
  const sql = readFileSync(new URL("../supabase/54-cierre-con-consulta-sat.sql", import.meta.url), "utf8");
  await db.exec(sql);
  await db.exec(sql);
  const cerrar = (id) => db.exec(`update public.periodo set estado = 'cerrado' where id = ${id}`);
  await assert.rejects(cerrar(1), { code: "PC004" });
  await assert.rejects(cerrar(3), { code: "PC004" });
  await cerrar(2);
  await db.exec(`insert into public.bitacora (accion, usuario_id, detalle) values ('cerro_periodo', '00000000-0000-4000-8000-000000000001', '{"periodo_id": "1", "motivo_sin_sat": "SAT caído"}')`);
  await cerrar(1);
  await db.close();
});
