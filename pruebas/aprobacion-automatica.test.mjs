// O-17: la base aprueba sola únicamente lo que cumple todas las condiciones.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { criterioDeAprobacion, leerTope } from "../src/lib/aprobacion-automatica.ts";
import { describirDetalle, nombreAccion } from "../src/lib/bitacora-texto.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [DESPACHO, ADMIN, AUXILIAR, CLIENTE, GASTO] = [1, 11, 13, 21, 31].map(id);
const PROVEEDOR = "PRV000001AB1";
const SIN_REGLA = "PRV000002AB1";
let db;
let n = 100;

before(async () => {
  db = new PGlite();
  await db.exec(readFileSync(join(RAIZ, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  const dir = join(RAIZ, "supabase");
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.exec(readFileSync(join(dir, "56-aprobacion-automatica.sql"), "utf8")); // se puede repetir
  await db.exec(`
    insert into public.cat_clave_prod_serv (clave, descripcion) values ('44121701', 'Bolígrafo') on conflict do nothing;
    insert into public.despacho (id, nombre, rfc) values ('${DESPACHO}', 'Despacho', 'AAA010101AAA');
    insert into auth.users (id) values ('${ADMIN}'), ('${AUXILIAR}');
    insert into public.usuario (id, despacho_id, nombre, correo, rol) values
      ('${ADMIN}', '${DESPACHO}', 'Admin', 'a@a.mx', 'administrador'), ('${AUXILIAR}', '${DESPACHO}', 'Aux', 'x@a.mx', 'auxiliar');
    insert into public.clientes (id, despacho_id, razon_social, rfc, creado_por) values ('${CLIENTE}', '${DESPACHO}', 'Cliente', 'CLI010101AA1', '${ADMIN}');
    insert into public.categoria (id, despacho_id, nombre) values ('${GASTO}', '${DESPACHO}', 'Gasto de prueba');
    insert into public.regla_emisor (despacho_id, rfc, categoria_id) values ('${DESPACHO}', '${PROVEEDOR}', '${GASTO}');
    insert into public.lista_69b (despacho_id, rfc, nombre, situacion, fecha_lista) values ('${DESPACHO}', 'LIS000001AB1', 'X', 'Definitivo', '2026-11-30');
    insert into public.regla_emisor (despacho_id, rfc, categoria_id) values ('${DESPACHO}', 'LIS000001AB1', '${GASTO}');
    insert into public.configuracion_despacho (despacho_id) values ('${DESPACHO}') on conflict do nothing;
  `);
});
after(() => db.close());

const interruptor = (encendido) => db.exec(`update public.configuracion_despacho set aprobar_auto = ${encendido}, tope_auto = 10000 where despacho_id = '${DESPACHO}'`);

// Una factura recibida que cumple todo; cada caso cambia solo lo suyo.
async function factura(cambios = {}) {
  n++;
  const f = {
    emisor: PROVEEDOR, total: 500 + n, sat: "'vigente'", consulta: "now()", forma: "03", metodo: "PUE", tipo: "xml",
    mes: "2026-10", ...cambios,
  };
  const [archivo, fac] = [id(1000 + n), id(2000 + n)];
  await db.exec(`
    insert into public.archivo (id, cliente_id, despacho_id, tipo, huella_sha256, ruta_original, estado)
      values ('${archivo}', '${CLIENTE}', '${DESPACHO}', '${f.tipo}', '${String(n).padStart(64, "0")}', '${CLIENTE}/${n}', 'por_revisar');
    insert into public.factura (id, archivo_id, cliente_id, uuid_fiscal, tipo_comprobante, relacion, rfc_emisor, rfc_receptor, uso_cfdi,
        forma_pago, metodo_pago, subtotal, total, moneda, estado_sat, fecha_consulta_sat, estado_revision, emitido_en, timbrado_en, fuente)
      values ('${fac}', '${archivo}', '${CLIENTE}', '${id(3000 + n).toUpperCase()}', 'I', 'recibida', '${f.emisor}', 'CLI010101AA1', 'G03',
        '${f.forma}', '${f.metodo}', ${f.total}, ${f.total}, 'MXN', ${f.sat}, ${f.consulta}, 'por_revisar',
        '${f.mes}-${String((n % 27) + 1).padStart(2, "0")}T12:00:00-06:00', now(), '${f.tipo === "xml" ? "xml" : "pdf"}');
    insert into public.concepto (factura_id, clave_prod_serv, descripcion, cantidad, importe) values ('${fac}', '44121701', 'x', 1, ${f.total});
  `);
  return fac;
}
const aprobar = async (fac) =>
  (await db.query("select public.aprobar_factura_automatica($1, $2::jsonb) as r", [fac, JSON.stringify(criterioDeAprobacion())])).rows[0].r;
const estado = async (fac) =>
  (await db.query("select estado_revision::text as e, aprobada_automaticamente as a from public.factura where id = $1", [fac])).rows[0];

test("apagado: nada se aprueba solo", async () => {
  await interruptor(false);
  const f = await factura();
  assert.deepEqual(await aprobar(f), { aprobada: false, motivo: "apagada" });
  assert.deepEqual(await estado(f), { e: "por_revisar", a: false });
});

test("cumple todo: se aprueba, se guarda la categoría y queda en la bitácora sin usuario", async () => {
  await interruptor(true);
  const f = await factura();
  assert.deepEqual(await aprobar(f), { aprobada: true });
  assert.deepEqual(await estado(f), { e: "clasificado", a: true });
  const { rows } = await db.query(
    "select b.usuario_id, k.categoria_id from public.bitacora b join public.concepto k on k.factura_id = b.factura_id where b.factura_id = $1 and b.accion = 'aprobo_automaticamente'", [f]);
  assert.deepEqual(rows, [{ usuario_id: null, categoria_id: GASTO }]);
});

test("cualquier condición que falle la deja por revisar", async () => {
  await interruptor(true);
  const casos = [
    [{ sat: "'no_encontrada'" }, "sat_no_vigente"],
    [{ consulta: "now() - interval '2 days'" }, "sat_no_vigente"],
    [{ emisor: SIN_REGLA }, "sin_regla_propia"], // aunque la clave tenga sugerencia por división
    [{ forma: "01", total: 2500 }, "efectivo"],
    [{ emisor: "LIS000001AB1" }, "lista_69b"],
    [{ metodo: "PPD" }, "ppd_sin_complemento"],
    [{ total: 10001 }, "sobre_el_tope"],
    [{ tipo: "pdf" }, "no_es_xml"],
  ];
  for (const [cambios, motivo] of casos) {
    const f = await factura(cambios);
    assert.deepEqual(await aprobar(f), { aprobada: false, motivo }, motivo);
    assert.deepEqual(await estado(f), { e: "por_revisar", a: false });
  }
});

test("repetida con otro folio fiscal: no se aprueba", async () => {
  await interruptor(true);
  await factura({ total: 777, mes: "2026-09" });
  n += 26; // el mismo día del mes que la anterior
  const f = await factura({ total: 777, mes: "2026-09" });
  assert.deepEqual(await aprobar(f), { aprobada: false, motivo: "repetida" });
});

const comoUsuario = async (quien, sql, valores) => {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [quien]);
  await db.exec("set role authenticated");
  try {
    return await db.query(sql, valores);
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
  }
};
const devolver = (quien, fac, motivo = "Categoría equivocada") => comoUsuario(quien, "select public.devolver_a_revision($1, $2)", [fac, motivo]);

test("devolver a revisión: solo automáticas, solo quien decide y con motivo", async () => {
  await interruptor(true);
  const f = await factura();
  await aprobar(f);
  await assert.rejects(devolver(AUXILIAR, f), { code: "42501" });
  await assert.rejects(devolver(ADMIN, f, "no"), { code: "AA002" });
  await devolver(ADMIN, f);
  assert.deepEqual(await estado(f), { e: "por_revisar", a: false });
  await assert.rejects(devolver(ADMIN, f), { code: "AA003" });
});

test("otro despacho no puede devolver una factura ajena", async () => {
  await interruptor(true);
  const f = await factura();
  await aprobar(f);
  const [otro, intruso] = [id(2), id(99)];
  await db.exec(`insert into public.despacho (id, nombre, rfc) values ('${otro}', 'Otro', 'BBB010101BBB');
    insert into auth.users (id) values ('${intruso}');
    insert into public.usuario (id, despacho_id, nombre, correo, rol) values ('${intruso}', '${otro}', 'Intruso', 'i@b.mx', 'administrador')`);
  await assert.rejects(devolver(intruso, f), { code: "42501" });
  assert.deepEqual(await estado(f), { e: "clasificado", a: true });
});

test("periodo cerrado: ni se aprueba sola ni se devuelve", async () => {
  await interruptor(true);
  const aprobada = await factura({ mes: "2026-08" });
  await aprobar(aprobada);
  await db.exec("update public.periodo set estado = 'cerrado' where mes_anio = '2026-08'");
  await assert.rejects(devolver(ADMIN, aprobada), { code: "AA004" });
  const tarde = await factura({ mes: "2026-08" });
  assert.deepEqual(await aprobar(tarde), { aprobada: false, motivo: "periodo_cerrado" });
});

test("una persona no puede llamar a la función ni poner la marca", async () => {
  const f = await factura();
  await assert.rejects(comoUsuario(ADMIN, "select public.aprobar_factura_automatica($1, '{}'::jsonb)", [f]), { code: "42501" });
  await assert.rejects(comoUsuario(ADMIN, "update public.factura set aprobada_automaticamente = true where id = $1", [f]), { code: "AA001" });
});

test("tope y textos de la bitácora", () => {
  assert.deepEqual(leerTope("$10,000"), { tope: 10000 });
  assert.ok("error" in leerTope("0"));
  assert.equal(nombreAccion("aprobo_automaticamente"), "Aprobación automática");
  assert.match(describirDetalle("aprobo_automaticamente", { total_pesos: 500, tope: 10000 }), /\$500\.00.*tope de \$10,000\.00/);
  assert.match(describirDetalle("configuro", { tipo: "aprobacion_auto", activa: true, tope: 10000 }), /encendida/);
});
