// M4. Carga de listados (RNF-03): búsquedas y listados en menos de dos segundos con 100 mil facturas.
//
// Uso (desde la raíz del proyecto, Node 22.18 o superior):
//   node pruebas/rendimiento/listados.mjs                    100,000 facturas, antes y después de los índices
//   node pruebas/rendimiento/listados.mjs --facturas=10000   prueba corta
//   node pruebas/rendimiento/listados.mjs --planes           además imprime el plan de cada consulta (explain analyze)
//   node pruebas/rendimiento/listados.mjs --rls              además mide con propuesta-rls-rapida.sql (NO aplicada en supabase/)
//   node pruebas/rendimiento/listados.mjs --guardar          deja el resultado en pruebas/rendimiento/resultados/
//
// Qué hace: levanta un Postgres en memoria (PGlite, el mismo de pruebas/aislamiento.test.mjs), carga los scripts de
// supabase/ (menos el 99 y el 43), genera los datos con generar-facturas.sql y ejecuta, como un contador con sesión
// (rol authenticated, con RLS), las consultas que hacen los listados de src/lib/datos.ts. Luego aplica
// supabase/43-indices-listados.sql y las repite.
//
// OJO: PGlite NO es Supabase. Es Postgres compilado a WebAssembly, en un solo hilo, sin red y sin PostgREST.
// Sirve para comparar antes/después y encontrar consultas que recorren toda la tabla; los tiempos absolutos de
// Supabase hay que medirlos allá (docs/48-carga-listados.md, "Medición en Supabase").
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import { dirname, join } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const opcion = (nombre) => {
  const a = process.argv.find((x) => x === `--${nombre}` || x.startsWith(`--${nombre}=`));
  return a === undefined ? undefined : a.includes("=") ? a.slice(a.indexOf("=") + 1) : true;
};
const FACTURAS = Number(opcion("facturas") ?? 100_000);
const LIMITE_MS = 2000;
const REPETICIONES = 3;
const SCRIPT_INDICES = "43-indices-listados.sql";

const { PGlite } = await import("@electric-sql/pglite");
const { pg_trgm } = await import("@electric-sql/pglite/contrib/pg_trgm");

const DESPACHO = "00000000-0000-4000-8000-000000000001";
const USUARIO = "00000000-0000-4000-8000-000000000011";

const reloj = async (fn) => {
  const t = performance.now();
  const valor = await fn();
  return { ms: performance.now() - t, valor };
};
const mediana = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const fmt = (n) => (n < 100 ? n.toFixed(1) : n.toFixed(0)).padStart(8) + " ms";

// ---------- Base de prueba ----------

console.log(`\nEquipo: ${os.cpus()[0]?.model.trim()}, ${os.cpus().length} núcleos lógicos, ${Math.round(os.totalmem() / 2 ** 30)} GB, ${os.type()} ${os.release()}, Node ${process.version}`);
const db = new PGlite({ extensions: { pg_trgm } });
await db.exec(readFileSync(join(RAIZ, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
// En Supabase las extensiones viven en el esquema "extensions".
await db.exec("create schema if not exists extensions; grant usage on schema extensions to anon, authenticated, service_role;");
// auth.jwt() (lo usan los scripts de dos pasos): si la base simulada aún no lo trae, se define igual que en Supabase.
if (!(await db.query("select to_regprocedure('auth.jwt()') as f")).rows[0].f) {
  await db.exec(`
    create function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
    $$;
    grant execute on function auth.jwt() to anon, authenticated, service_role;`);
}
const carpeta = join(RAIZ, "supabase");
const scripts = readdirSync(carpeta).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99") && f !== SCRIPT_INDICES).sort();
for (const f of scripts) {
  try {
    await db.exec(readFileSync(join(carpeta, f), "utf8"));
  } catch (error) {
    throw new Error(`No se pudo cargar supabase/${f}: ${error.message}`);
  }
}
console.log(`Scripts cargados: ${scripts.length} (del ${scripts[0].slice(0, 2)} al ${scripts.at(-1).slice(0, 2)}, sin el 43 ni el 99)`);

await db.exec(`
  insert into public.despacho (id, nombre, rfc) values ('${DESPACHO}', 'Despacho de carga', 'DCA010101AAA');
  insert into auth.users (id, email) values ('${USUARIO}', 'contador@carga.mx');
  insert into public.usuario (id, despacho_id, nombre, correo, rol) values ('${USUARIO}', '${DESPACHO}', 'Contador de carga', 'contador@carga.mx', 'administrador');
`);
const generador = readFileSync(join(RAIZ, "pruebas", "rendimiento", "generar-facturas.sql"), "utf8")
  .replace(/v_facturas\s+int := \d+;/, `v_facturas  int := ${FACTURAS};`);
const carga = await reloj(() => db.exec(generador));
const cuenta = async (tabla) => (await db.query(`select count(*)::int n from ${tabla}`)).rows[0].n;
const tamanos = { clientes: await cuenta("public.clientes"), archivos: await cuenta("public.archivo"), facturas: await cuenta("public.factura"), conceptos: await cuenta("public.concepto"), impuestos: await cuenta("public.impuesto"), periodos: await cuenta("public.periodo") };
console.log(`Datos generados en ${(carga.ms / 1000).toFixed(1)} s: ${Object.entries(tamanos).map(([k, v]) => `${v.toLocaleString("es-MX")} ${k}`).join(", ")}\n`);

// ---------- Datos de muestra para los parámetros ----------

const uno = async (sql) => (await db.query(sql)).rows[0];
const cliente = (await uno("select id from public.clientes where rfc = 'CRG260101007'")).id;
const periodo = (await uno(`select id, mes_anio from public.periodo where cliente_id = '${cliente}' order by mes_anio desc offset 3 limit 1`));
const muestra = await uno("select uuid_fiscal, rfc_emisor, nombre_emisor from public.factura where relacion = 'recibida' order by id offset 777 limit 1");
const fragmento = muestra.uuid_fiscal.slice(9, 18); // 8 caracteres de en medio del folio, con sus guiones
const pendiente = await uno("select rfc_emisor from public.factura where relacion = 'recibida' and estado_revision = 'por_revisar' order by id offset 5 limit 1");
const rfcsPendientes = (await db.query("select distinct rfc_emisor from public.factura where estado_revision = 'por_revisar' and relacion = 'recibida' order by 1 limit 150")).rows.map((r) => `'${r.rfc_emisor}'`).join(", ");
const idsPagina = (await db.query("select id from public.factura where estado_revision = 'por_revisar' order by emitido_en desc limit 10")).rows.map((r) => `'${r.id}'`).join(", ");

// ---------- Las consultas de los listados (equivalentes en SQL a lo que PostgREST genera) ----------

const CONCEPTOS = "coalesce((select json_agg(json_build_object('clave_prod_serv', c.clave_prod_serv)) from public.concepto c where c.factura_id = f.id), '[]'::json) as concepto";
const LIGERA = `select f.id, f.cliente_id, f.relacion, f.rfc_emisor, f.rfc_receptor, f.tipo_comprobante, f.emitido_en, f.total, ${CONCEPTOS} from public.factura f`;
const LISTADO = "select f.id, f.cliente_id, f.uuid_fiscal, f.relacion, f.rfc_emisor, f.nombre_emisor, f.rfc_receptor, f.nombre_receptor, f.emitido_en, f.total, f.moneda, f.estado_revision, f.estado_sat, (select row_to_json(x) from (select k.razon_social from public.clientes k where k.id = f.cliente_id) x) as clientes from public.factura f";
const ARCHIVOS = `select a.id, a.tipo, a.estado, a.ruta_original, a.recibido_en, a.motivo_error, (select row_to_json(x) from (select f.uuid_fiscal, f.rfc_emisor, f.nombre_emisor, f.rfc_receptor, f.nombre_receptor, f.total, f.moneda, f.estado_sat from public.factura f where f.archivo_id = a.id) x) as factura from public.archivo a where a.cliente_id = '${cliente}'`;

// Cada entrada: nombre, función de datos.ts y las sentencias (un listado paginado son dos: la página y el total).
const CONSULTAS = [
  ["Bandeja: todas las pendientes con sus claves", "getFacturasPorRevisar (paso 1)",
    [`${LIGERA} where f.estado_revision = 'por_revisar' order by f.emitido_en desc`]],
  ["Bandeja: lo mismo con el tope de 1,000 filas de la API de Supabase", "getFacturasPorRevisar (paso 1)",
    [`${LIGERA} where f.estado_revision = 'por_revisar' order by f.emitido_en desc limit 1000`]],
  ["Bandeja filtrada por cliente", "getFacturasPorRevisar (filtro cliente)",
    [`${LIGERA} where f.estado_revision = 'por_revisar' and f.cliente_id = '${cliente}' order by f.emitido_en desc`]],
  ["Bandeja filtrada por emisor (RFC o nombre, ilike)", "getFacturasPorRevisar (filtro emisor)",
    [`${LIGERA} where f.estado_revision = 'por_revisar' and (f.rfc_emisor ilike '%${pendiente.rfc_emisor.slice(2, 9)}%' or f.nombre_emisor ilike '%${pendiente.rfc_emisor.slice(2, 9)}%') order by f.emitido_en desc`]],
  ["Bandeja filtrada por monto (entre 10,000 y 12,000)", "getFacturasPorRevisar (filtro monto)",
    [`${LIGERA} where f.estado_revision = 'por_revisar' and f.total >= 10000 and f.total <= 12000 order by f.emitido_en desc`]],
  ["Bandeja filtrada por periodo (un mes)", "getFacturasPorRevisar (filtro periodo)",
    [`${LIGERA} join public.periodo p on p.id = f.periodo_id where f.estado_revision = 'por_revisar' and p.mes_anio = '${periodo.mes_anio}' order by f.emitido_en desc`]],
  ["Bandeja: facturas de 150 proveedores (primera factura de un proveedor)", "conteoPorContraparte (un grupo de 150)",
    [`select f.cliente_id, f.rfc_emisor, f.rfc_receptor from public.factura f where f.relacion = 'recibida' and f.estado_revision <> 'excluido' and f.rfc_emisor in (${rfcsPendientes})`]],
  ["Bandeja: datos completos de las 10 facturas de la página", "getFacturasPorRevisar (paso 4)",
    [`select f.*, (select json_agg(row_to_json(x)) from (select c.id, c.clave_prod_serv, c.descripcion, c.cantidad, c.importe, (select row_to_json(g) from (select g.nombre from public.categoria g where g.id = c.categoria_id) g) as categoria, (select json_agg(row_to_json(i)) from (select i.tipo, i.impuesto, i.tasa, i.importe from public.impuesto i where i.concepto_id = c.id) i) as impuesto from public.concepto c where c.factura_id = f.id) x) as concepto from public.factura f where f.id in (${idsPagina})`]],
  ["Búsqueda por folio fiscal completo", "buscarFacturasPorUuid (completo)",
    [`${LISTADO} where f.uuid_fiscal = '${muestra.uuid_fiscal}' order by f.emitido_en desc limit 50`]],
  ["Búsqueda por fragmento del folio fiscal", "buscarFacturasPorUuid (fragmento)",
    [`${LISTADO} where f.uuid_fiscal like '%${fragmento}%' order by f.emitido_en desc limit 50`]],
  ["Búsqueda por fragmento del folio dentro de un cliente", "buscarFacturasPorUuid (fragmento, cliente)",
    [`${LISTADO} where f.uuid_fiscal like '%${fragmento.slice(0, 4)}%' and f.cliente_id = '${cliente}' order by f.emitido_en desc limit 50`]],
  ["Archivos de un cliente: página 1 y total", "getArchivos",
    [`${ARCHIVOS} order by a.recibido_en desc, a.id limit 10 offset 0`, `select count(*) from public.archivo a where a.cliente_id = '${cliente}'`]],
  ["Archivos de un cliente: última página y total", "getArchivos",
    [`${ARCHIVOS} order by a.recibido_en desc, a.id limit 10 offset ${Math.max(0, Math.floor(FACTURAS / 40) - 10)}`, `select count(*) from public.archivo a where a.cliente_id = '${cliente}'`]],
  ["Archivos de un cliente con error: página 1 y total", "getArchivos (filtro estado)",
    [`${ARCHIVOS} and a.estado = 'error' order by a.recibido_en desc, a.id limit 10`, `select count(*) from public.archivo a where a.cliente_id = '${cliente}' and a.estado = 'error'`]],
  ["Facturas de un periodo: página 1 y total", "getPeriodoCliente",
    [`${LISTADO} where f.periodo_id = '${periodo.id}' order by f.emitido_en desc, f.id limit 10`, `select count(*) from public.factura f where f.periodo_id = '${periodo.id}'`]],
  ["Periodos de un cliente con el estado de sus facturas", "getPeriodosCliente",
    [`select p.id, p.mes_anio, p.estado, p.cerrado_en, (select json_agg(json_build_object('estado_revision', f.estado_revision)) from public.factura f where f.periodo_id = p.id) as factura from public.periodo p where p.cliente_id = '${cliente}' order by p.mes_anio desc`]],
  ["Clientes con sus contadores (tablero y lista de clientes)", "getClientes (vista resumen_cliente)",
    ["select id, razon_social, rfc, sin_leer, por_revisar, con_error from public.resumen_cliente order by razon_social"]],
  ["Claves de producto en uso: página 1 y total", "getClavesEnUso (vista claves_en_uso)",
    ["select clave from public.claves_en_uso order by clave limit 10", "select count(*) from public.claves_en_uso"]],
];

// ---------- Medición ----------

async function comoContador(fn) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [USUARIO]);
  // Sesión con el segundo paso hecho (aal2), como la de un contador que ya entró con su código.
  await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify({ sub: USUARIO, role: "authenticated", aal: "aal2" })]);
  await db.exec("set role authenticated");
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
  }
}

async function medir(etiqueta) {
  console.log(`${etiqueta}  (mediana de ${REPETICIONES} corridas; límite ${LIMITE_MS} ms)`);
  const salida = [];
  for (const [nombre, funcion, sentencias] of CONSULTAS) {
    const tiempos = [];
    let filas = 0;
    let planes = [];
    await comoContador(async () => {
      for (let i = 0; i < REPETICIONES; i++) {
        const r = await reloj(async () => {
          let n = 0;
          for (const sql of sentencias) n = Math.max(n, (await db.query(sql)).rows.length);
          return n;
        });
        tiempos.push(r.ms);
        filas = r.valor;
      }
      if (opcion("planes") || opcion("guardar")) {
        for (const sql of sentencias) planes.push((await db.query(`explain (analyze, costs off, timing off) ${sql}`)).rows.map((x) => x["QUERY PLAN"]).join("\n"));
      }
    });
    const m = mediana(tiempos);
    salida.push({ nombre, funcion, ms: Math.round(m * 10) / 10, max_ms: Math.round(Math.max(...tiempos) * 10) / 10, filas, cumple: m <= LIMITE_MS, planes });
    console.log(`  ${nombre.padEnd(72)} ${fmt(m)}  ${String(filas).padStart(6)} filas  ${m <= LIMITE_MS ? "cumple" : "NO CUMPLE"}`);
    if (opcion("planes")) console.log(planes.map((p) => p.split("\n").map((l) => "      " + l).join("\n")).join("\n      --\n"));
  }
  console.log("");
  return salida;
}

const antes = await medir("ANTES de los índices del script 43");
const indices = await reloj(() => db.exec(readFileSync(join(carpeta, SCRIPT_INDICES), "utf8") + "\nanalyze public.factura; analyze public.archivo; analyze public.concepto;"));
const creados = (await db.query("select indexname from pg_indexes where schemaname = 'public' and indexname ~ '^(factura|archivo|concepto)_.*_idx$' order by 1")).rows.map((r) => r.indexname);
console.log(`Script 43 aplicado en ${(indices.ms / 1000).toFixed(1)} s. Índices: ${creados.join(", ")}\n`);
const despues = await medir("DESPUÉS de los índices del script 43");

// Opcional: la propuesta de políticas de lectura sin una función por fila. No es parte de supabase/.
let conRls = null;
if (opcion("rls")) {
  await db.exec(readFileSync(join(RAIZ, "pruebas", "rendimiento", "propuesta-rls-rapida.sql"), "utf8"));
  conRls = await medir("CON los índices y la PROPUESTA de políticas (propuesta-rls-rapida.sql, no aplicada)");
}

console.log(`Resumen (ms): antes -> con índices${conRls ? " -> con la propuesta de políticas" : ""}`);
for (let i = 0; i < CONSULTAS.length; i++) {
  if (conRls && conRls[i].filas !== despues[i].filas) throw new Error(`La propuesta cambia el resultado de "${CONSULTAS[i][0]}": ${despues[i].filas} -> ${conRls[i].filas} filas`);
  console.log(`  ${CONSULTAS[i][0].padEnd(72)} ${fmt(antes[i].ms)} -> ${fmt(despues[i].ms)}${conRls ? ` -> ${fmt(conRls[i].ms)}` : ""}  ${(conRls ?? despues)[i].cumple ? "cumple" : "NO CUMPLE"}`);
}
const fuera = (conRls ?? despues).filter((d) => !d.cumple);
console.log(fuera.length ? `\n${fuera.length} consulta(s) siguen arriba de ${LIMITE_MS} ms en PGlite.` : `\nTodas las consultas quedan debajo de ${LIMITE_MS} ms en PGlite.`);

if (opcion("guardar")) {
  const destino = join(RAIZ, "pruebas", "rendimiento", "resultados");
  mkdirSync(destino, { recursive: true });
  const fecha = new Date().toISOString();
  const archivo = join(destino, `listados-${fecha.slice(0, 19).replace(/[:T]/g, "-")}.json`);
  writeFileSync(archivo, JSON.stringify({
    fecha, motor: "PGlite (Postgres en WebAssembly, no es Supabase)", version: (await uno("select version() v")).v,
    equipo: { procesador: os.cpus()[0]?.model.trim(), nucleos_logicos: os.cpus().length, memoria_gb: Math.round(os.totalmem() / 2 ** 30), sistema: `${os.type()} ${os.release()}`, node: process.version },
    datos: tamanos, limite_ms: LIMITE_MS, indices: creados, antes, despues, con_propuesta_rls: conRls,
  }, null, 2) + "\n");
  console.log(`Resultado guardado en ${archivo}`);
}
await db.close();
