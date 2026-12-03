// T19, T17 y T13: la bandeja y las alertas calculadas en la base (supabase/51 y 59), con 1,500 facturas pendientes.
// Se comparan con el cálculo en TypeScript, que es el que ya estaba probado: tienen que dar exactamente lo mismo.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { detectarAnomalias } from "../src/lib/anomalias.ts";
import { criterioParaLaBase, filtrosParaLaBase, reglasParaLaBase } from "../src/lib/bandeja-parametros.ts";
import { formasDeFragmento, interpretarBusquedaUuid } from "../src/lib/busqueda.ts";
import { elegirCategoria } from "../src/lib/categorias-por-defecto.ts";
import { clasificarConcepto } from "../src/lib/clasificacion/motor.ts";
import { ordenarBandeja, ORDENES } from "../src/lib/filtros.ts";
import { MOTIVOS_DE_PRIORIDAD, motivoDePrioridad } from "../src/lib/prioridad.ts";
import { REGLAS_BASE } from "../src/lib/reglas-base-claves.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const omitir = PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)";

const PENDIENTES = 1500;
const LIMITE = 2000;
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ADMIN = id(11);
const AUXILIAR = id(13);
const DESPACHO = id(1);
const CLIENTES = [1, 2, 3].map((n) => ({ id: id(20 + n), rfc: `CLI01010${n}AA${n}` }));
const CATEGORIAS = [
  { id: id(31), nombre: "Prueba gasto manual" },
  { id: id(32), nombre: "Prueba gasto emisor" },
  { id: id(33), nombre: "Otros ingresos" },
];
const claveBase = Object.keys(REGLAS_BASE)[0];
// Con regla base, con sugerencia por división, sin nada, y dos con categoría asignada a mano (una de ingreso).
// Y dos que dependen de la jerarquía: una clase con sugerencia propia (801416) y una familia sin ella (841317).
const CLAVES = [claveBase, "43211500", "11111111", "84111506", "95111500", "80141699", "84131799"];
const MANUAL = { "84111506": CATEGORIAS[0], "95111500": CATEGORIAS[2] };

// Descripciones que activan (o no) las reglas por texto.
const DESCRIPCIONES = ["Concepto", "Renta de oficina", "Renta de licencia de software", "Papelera metálica", "Papeles tamaño carta",
  "ASESORÍA contable 2026", "Mantenimiento general", "Suministro eléctrico (kWh)", "Gasolina Magna", "Cuota del seguro social"];

const USOS = ["G03", "G03", "G01", "I04", "S01", "G03", "I08"];

// Datos repetibles: el mismo generador siempre.
let semilla = 7;
const azar = (n) => {
  semilla = (semilla * 48271) % 2147483647;
  return semilla % n;
};

const PROVEEDORES = Array.from({ length: 60 }, (_, i) => `PRV${String(i).padStart(6, "0")}AB1`);
const REGLA_EMISOR = { [PROVEEDORES[0]]: CATEGORIAS[1], [PROVEEDORES[1]]: CATEGORIAS[2] };
const LISTA_69B = [[PROVEEDORES[2], "Presunto"], [PROVEEDORES[3], "Definitivo"], [PROVEEDORES[4], "Desvirtuado"], [PROVEEDORES[5], "Sentencia Favorable"]];

function generar() {
  const facturas = [];
  for (let i = 0; i < PENDIENTES + 700; i++) {
    const estado = i < PENDIENTES ? "por_revisar" : i < PENDIENTES + 600 ? "clasificado" : "excluido";
    const cliente = CLIENTES[azar(CLIENTES.length)];
    const relacion = azar(8) === 0 ? "emitida" : "recibida";
    // Unos pocos proveedores aparecen una sola vez ("primera factura de este proveedor").
    const contraparte = i % 211 === 0 ? `UNI${String(i).padStart(6, "0")}AB1` : PROVEEDORES[azar(PROVEEDORES.length)];
    const habitual = 500 + (Number(contraparte.slice(3, 9)) % 20) * 100;
    const total = azar(25) === 0 ? habitual * 9 : habitual + azar(40);
    facturas.push({
      id: id(100000 + i), archivo: id(200000 + i), concepto: id(300000 + i), clienteId: cliente.id,
      uuid: `${(i * 2654435761 % 4294967296).toString(16).padStart(8, "0")}-AAAA-4BBB-8CCC-${String(i).padStart(12, "0")}`.toUpperCase(),
      relacion, tipoComprobante: azar(12) === 0 ? "E" : "I",
      rfcEmisor: relacion === "recibida" ? contraparte : cliente.rfc,
      rfcReceptor: relacion === "recibida" ? cliente.rfc : contraparte,
      contraparte, total, moneda: "MXN",
      fecha: `2026-${String(1 + azar(10)).padStart(2, "0")}-${String(1 + azar(27)).padStart(2, "0")}T12:00:00+00:00`,
      formaPago: azar(10) === 0 ? "01" : "03", estado, sat: azar(5) === 0 ? null : "vigente",
      clave: CLAVES[azar(CLAVES.length)], descripcion: DESCRIPCIONES[i % DESCRIPCIONES.length], uso: USOS[i % USOS.length],
    });
  }
  return facturas;
}

let db;
let FACTURAS;

async function preparar() {
  db = new PGlite();
  await db.exec(readFileSync(join(RAIZ, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  const dir = join(RAIZ, "supabase");
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  // Se pueden repetir: la bandeja y las alertas quedan como en el último.
  for (const f of ["51-bandeja-y-alertas-en-la-base", "55-prioridad-de-la-bandeja", "58-naturaleza-del-comprobante", "59-prioridad-por-alertas",
    "60-prefijos-de-clave", "61-palabras-de-la-descripcion",
    "62-clasificacion-dudosa", "64-uso-del-cfdi", "67-emisores-conocidos-y-regimen"]) {
    await db.exec(readFileSync(join(dir, `${f}.sql`), "utf8"));
  }
  FACTURAS = generar();
  const q = (v) => (v === null ? "null" : `'${v}'`);
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [ADMIN]);
  await db.exec(`
    insert into public.cat_clave_prod_serv (clave, descripcion) values ${CLAVES.map((c) => `('${c}', 'Clave')`).join(",")} on conflict do nothing;
    insert into public.despacho (id, nombre, rfc) values ('${DESPACHO}', 'Despacho', 'AAA010101AAA');
    insert into auth.users (id) values ('${ADMIN}'), ('${AUXILIAR}');
    insert into public.usuario (id, despacho_id, nombre, correo, rol) values
      ('${ADMIN}', '${DESPACHO}', 'Admin', 'a@a.mx', 'administrador'), ('${AUXILIAR}', '${DESPACHO}', 'Auxiliar', 'x@a.mx', 'auxiliar');
    insert into public.clientes (id, despacho_id, razon_social, rfc, creado_por) values
      ${CLIENTES.map((c) => `('${c.id}', '${DESPACHO}', 'Cliente ${c.rfc}', '${c.rfc}', '${ADMIN}')`).join(",")};
    insert into public.usuario_cliente (usuario_id, cliente_id) values ('${AUXILIAR}', '${CLIENTES[0].id}') on conflict do nothing;
    insert into public.categoria (id, despacho_id, nombre) values
      ${CATEGORIAS.filter((c) => c.nombre.startsWith("Prueba")).map((c) => `('${c.id}', '${DESPACHO}', '${c.nombre}')`).join(",")};
  `);
  // La categoría de ingreso de la lista inicial puede existir ya para el despacho.
  const ingreso = (await db.query("select id from public.categoria where despacho_id = $1 and nombre = $2", [DESPACHO, CATEGORIAS[2].nombre])).rows[0];
  if (ingreso) CATEGORIAS[2].id = ingreso.id;
  else await db.query("insert into public.categoria (id, despacho_id, nombre) values ($1, $2, $3)", [CATEGORIAS[2].id, DESPACHO, CATEGORIAS[2].nombre]);
  await db.exec(`
    insert into public.clave_categoria (despacho_id, clave, categoria_id) values
      ${Object.entries(MANUAL).map(([c, cat]) => `('${DESPACHO}', '${c}', '${cat.id}')`).join(",")};
    insert into public.regla_emisor (despacho_id, rfc, categoria_id) values
      ${Object.entries(REGLA_EMISOR).map(([r, cat]) => `('${DESPACHO}', '${r}', '${cat.id}')`).join(",")};
    insert into public.lista_69b (despacho_id, rfc, nombre, situacion, fecha_lista) values
      ${LISTA_69B.map(([r, s]) => `('${DESPACHO}', '${r}', 'Emisor', '${s}', '2026-11-30')`).join(",")};
  `);
  for (let i = 0; i < FACTURAS.length; i += 200) {
    const tanda = FACTURAS.slice(i, i + 200);
    await db.exec(`
      insert into public.archivo (id, cliente_id, tipo, huella_sha256, ruta_original, estado) values
        ${tanda.map((f) => `('${f.archivo}', '${f.clienteId}', 'xml', '${f.archivo.replace(/-/g, "").padEnd(64, "0")}', '${f.clienteId}/${f.archivo}/f.xml', 'por_revisar')`).join(",")};
      insert into public.factura (id, archivo_id, cliente_id, uuid_fiscal, tipo_comprobante, relacion, rfc_emisor, rfc_receptor,
        uso_cfdi, forma_pago, subtotal, total, moneda, estado_sat, fecha_consulta_sat, estado_revision, motivo_exclusion, emitido_en, timbrado_en) values
        ${tanda.map((f) => `('${f.id}', '${f.archivo}', '${f.clienteId}', '${f.uuid}', '${f.tipoComprobante}', '${f.relacion}', '${f.rfcEmisor}', '${f.rfcReceptor}', '${f.uso}', '${f.formaPago}', ${f.total}, ${f.total}, 'MXN', ${q(f.sat)}, ${f.sat ? "'2026-11-01'" : "null"}, '${f.estado}', ${f.estado === "excluido" ? "'Prueba'" : "null"}, '${f.fecha}', '${f.fecha}')`).join(",")};
      insert into public.concepto (id, factura_id, clave_prod_serv, descripcion, cantidad, importe) values
        ${tanda.map((f) => `('${f.concepto}', '${f.id}', '${f.clave}', '${f.descripcion}', 1, ${f.total})`).join(",")};
    `);
  }
  await db.exec("analyze");
}

async function como(usuario, fn) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [usuario ?? ""]);
  await db.exec(`set role ${usuario ? "authenticated" : "anon"}`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
  }
}

const bandeja = async (filtros = {}, orden = "prioridad", pagina = 1, ids) =>
  (await db.query("select public.bandeja_pendientes($1::jsonb, $2::jsonb, $3, $4, 10) as r",
    [JSON.stringify(filtrosParaLaBase({ orden, ...filtros }, ids)),
      JSON.stringify({ ...reglasParaLaBase(), criterio: criterioParaLaBase(LIMITE) }), orden, pagina])).rows[0].r;

const alertas = async () =>
  (await db.query("select public.alertas_pendientes($1::jsonb) as r", [JSON.stringify(criterioParaLaBase(LIMITE))])).rows[0].r;

// El motivo de prioridad alta de cada pendiente, calculado como en la aplicación (alertas-datos.ts).
let urgentesCalculadas;
function urgentes() {
  if (urgentesCalculadas) return urgentesCalculadas;
  const listados = new Set(LISTA_69B.filter(([, s]) => !/desvirtuado|sentencia/i.test(s)).map(([r]) => r));
  const historial = Map.groupBy(FACTURAS.filter((f) => f.estado !== "excluido"), (f) => f.clienteId);
  urgentesCalculadas = new Map(FACTURAS.filter((f) => f.estado === "por_revisar").map((f) => {
    const tipos = new Set(detectarAnomalias(f, historial.get(f.clienteId), LIMITE).map((a) => a.tipo));
    return [f.id, f.sat === "cancelada" ? MOTIVOS_DE_PRIORIDAD.cancelada : motivoDePrioridad({
      lista69b: f.relacion === "recibida" && listados.has(f.rfcEmisor), efectivo: tipos.has("efectivo"), atipico: tipos.has("monto_atipico"),
    })];
  }));
  return urgentesCalculadas;
}

// El mismo cálculo que hace la aplicación sin el script 51.
function enTypeScript(pasa, orden) {
  const noExcluidas = FACTURAS.filter((f) => f.estado !== "excluido");
  const conteo = new Map();
  const clave = (f) => `${f.clienteId}|${f.relacion}|${f.contraparte}`;
  for (const f of noExcluidas) conteo.set(clave(f), (conteo.get(clave(f)) ?? 0) + 1);
  const filas = FACTURAS.filter((f) => f.estado === "por_revisar" && pasa(f)).map((f) => {
    const e = elegirCategoria({
      clave: f.clave, descripcion: f.descripcion, relacion: f.relacion, usoCfdi: f.uso, manual: MANUAL[f.clave]?.nombre,
      deEmisor: REGLA_EMISOR[f.contraparte]?.nombre, base: REGLAS_BASE[f.clave],
    });
    const sinCategoria = !e.categoria;
    const { dudoso: dudosa } = clasificarConcepto({
      clave: f.clave, descripcion: f.descripcion, relacion: f.relacion, usoCfdi: f.uso, manual: MANUAL[f.clave]?.nombre,
      deEmisor: REGLA_EMISOR[f.contraparte]?.nombre, base: REGLAS_BASE[f.clave],
    });
    const emisorNuevo = conteo.get(clave(f)) === 1;
    const motivo = urgentes().get(f.id);
    return { id: f.id, alta: Boolean(motivo), motivo, sinCategoria, dudosa, emisorNuevo, origen: e.origen, fecha: f.fecha, total: f.total };
  });
  return ordenarBandeja(filas, orden);
}

function comparar(r, esperadas, pagina) {
  assert.equal(r.total, esperadas.length);
  assert.equal(r.por_regla, esperadas.filter((f) => ["regla", "emisor", "base"].includes(f.origen)).length);
  assert.deepEqual(r.ids, esperadas.map((f) => f.id));
  assert.deepEqual(r.filas, esperadas.slice((pagina - 1) * 10, pagina * 10).map((f) => ({
    id: f.id, sin_categoria: f.sinCategoria, emisor_nuevo: f.emisorNuevo, motivo_alta: f.motivo ?? null, dudosa: f.dudosa,
  })));
}

test("T19: con 1,500 pendientes la base cuenta, ordena y pagina igual que el cálculo anterior", { skip: omitir }, async (t) => {
  await preparar();
  await como(ADMIN, async () => {
    const inicio = performance.now();
    const primera = await bandeja();
    const ms = performance.now() - inicio;
    t.diagnostic(`primera página: ${Math.round(ms)} ms (base simulada)`);
    assert.equal(primera.total, PENDIENTES);
    assert.ok(ms < 2000, `la primera página tardó ${Math.round(ms)} ms`);
    const esperadas = enTypeScript(() => true, "prioridad");
    // Los casos que importan están presentes en los datos.
    assert.ok(esperadas.some((f) => f.dudosa) && esperadas.some((f) => f.alta) && esperadas.some((f) => !f.alta && f.sinCategoria) && esperadas.some((f) => !f.alta && f.emisorNuevo));
    comparar(primera, esperadas, 1);
    for (const orden of ORDENES) comparar(await bandeja({}, orden, 3), enTypeScript(() => true, orden), 3);
    // Una página que ya no existe se ajusta a la última.
    comparar(await bandeja({}, "prioridad", 999), esperadas, 150);
  });
});

test("T19: los filtros de la bandeja se aplican en la base", { skip: omitir }, async () => {
  const casos = [
    [{ cliente: CLIENTES[1].id }, (f) => f.clienteId === CLIENTES[1].id],
    [{ periodo: "2026-03" }, (f) => f.fecha.startsWith("2026-03")],
    [{ emisor: "PRV00000" }, (f) => f.rfcEmisor.includes("PRV00000")],
    [{ receptor: "CLI010102" }, (f) => f.rfcReceptor.includes("CLI010102")],
    [{ tipo: "E" }, (f) => f.tipoComprobante === "E"],
    [{ estadoSat: "sin_consultar" }, (f) => f.sat === null],
    [{ estadoSat: "vigente" }, (f) => f.sat === "vigente"],
    [{ montoMin: 1000, montoMax: 1500 }, (f) => f.total >= 1000 && f.total <= 1500],
    [{ emisor: "NADIE" }, () => false],
  ];
  await como(ADMIN, async () => {
    for (const [filtros, pasa] of casos) comparar(await bandeja(filtros), enTypeScript(pasa, "prioridad"), 1);
    const elegidas = new Set([FACTURAS[0].id, FACTURAS[5].id]);
    comparar(await bandeja({}, "prioridad", 1, [...elegidas]), enTypeScript((f) => elegidas.has(f.id), "prioridad"), 1);
    assert.equal((await bandeja({}, "prioridad", 1, [])).total, 0);
  });
});

test("T17: las alertas contadas en la base son las mismas que calcula la aplicación", { skip: omitir }, async (t) => {
  const porCliente = (c) => FACTURAS.filter((f) => f.clienteId === c && f.estado !== "excluido")
    .map((f) => ({ ...f, fecha: f.fecha, formaPago: f.formaPago }));
  const historiales = new Map(CLIENTES.map((c) => [c.id, porCliente(c.id)]));
  const pendientes = FACTURAS.filter((f) => f.estado === "por_revisar");
  const halladas = pendientes.map((f) => [f, detectarAnomalias(f, historiales.get(f.clienteId), LIMITE)]);
  const tipos = new Set(halladas.flatMap(([, a]) => a.map((x) => x.tipo)));
  assert.deepEqual([...tipos].sort(), ["efectivo", "monto_atipico", "repetida"], "los datos deben cubrir las tres alertas");
  const esperadas = halladas.filter(([, a]) => a.length > 0).map(([f]) => f.id).sort();
  const listados = new Set(LISTA_69B.filter(([, s]) => s === "Presunto" || s === "Definitivo").map(([r]) => r));
  const en69b = pendientes.filter((f) => f.relacion === "recibida" && listados.has(f.rfcEmisor)).map((f) => f.id).sort();
  await como(ADMIN, async () => {
    const inicio = performance.now();
    const r = await alertas();
    t.diagnostic(`alertas: ${Math.round(performance.now() - inicio)} ms, ${r.anomalias.length} con anomalías, ${r.lista69b.length} en la lista (base simulada)`);
    assert.deepEqual(r.anomalias.map((f) => f.id).sort(), esperadas);
    assert.deepEqual(r.lista69b.map((f) => f.id).sort(), en69b);
  });
});

test("T19 y T17: cada quien cuenta solo sus clientes y sin sesión no se puede llamar", { skip: omitir }, async () => {
  await como(AUXILIAR, async () => {
    const r = await bandeja();
    assert.equal(r.total, FACTURAS.filter((f) => f.estado === "por_revisar" && f.clienteId === CLIENTES[0].id).length);
    assert.ok((await alertas()).anomalias.every((f) => f.clienteId === CLIENTES[0].id));
  });
  await como(null, async () => {
    await assert.rejects(bandeja(), /permission denied/);
    await assert.rejects(alertas(), /permission denied/);
  });
});

test("T13: el folio completo, un fragmento, en minúsculas, con espacios o sin guiones, en menos de 2 s", { skip: omitir }, async (t) => {
  const objetivo = FACTURAS[PENDIENTES + 10]; // una ya aprobada: la búsqueda cubre cualquier estado
  const u = objetivo.uuid;
  const casos = [u, u.toLowerCase(), u.replace(/-/g, ""), ` ${u.slice(0, 18)} ${u.slice(18)} `, u.slice(-12), u.slice(0, 8), u.replace(/-/g, "").slice(4, 14)];
  await como(ADMIN, async () => {
    let peor = 0;
    for (const texto of casos) {
      const b = interpretarBusquedaUuid(texto);
      const patrones = b.tipo === "completo" ? [b.uuid] : formasDeFragmento(b.fragmento).map((f) => `%${f}%`);
      const inicio = performance.now();
      const { rows } = await db.query("select id from public.factura where uuid_fiscal like any ($1) order by emitido_en desc limit 50", [patrones]);
      peor = Math.max(peor, performance.now() - inicio);
      assert.ok(rows.some((r) => r.id === objetivo.id), `no se encontró con "${texto}"`);
    }
    assert.equal((await db.query("select id from public.factura where uuid_fiscal = $1", ["FFFFFFFF-FFFF-4FFF-8FFF-FFFFFFFFFFFF"])).rows.length, 0);
    t.diagnostic(`búsqueda más lenta: ${Math.round(peor)} ms con ${FACTURAS.length} facturas (base simulada)`);
    assert.ok(peor < 2000);
  });
});
