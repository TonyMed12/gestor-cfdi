// M6. La bitácora de extremo a extremo (RF-47): subir, aprobar, corregir, rechazar, exportar y cerrar quedan
// registrados con usuario y fecha, y el administrador los puede consultar.
//
// Dos partes:
//   1) Contra la base (los scripts de supabase/ en un Postgres en memoria, PGlite): cada acción se registra con las
//      mismas funciones que usa la aplicación (src/lib/bitacora.ts) y con la sesión de quien la hace, y luego se
//      consulta como lo hacen la pantalla /bitacora y su exportación a CSV.
//   2) Revisión del código: cada acción del servidor que sube, decide, exporta o cierra llama a la bitácora. Si
//      alguien agrega una descarga o una decisión sin registrarla, esta prueba falla.
// Las acciones del servidor no se pueden ejecutar aquí (necesitan Next y Supabase); por eso la parte 2 revisa el código.
// Requiere @electric-sql/pglite (dependencia de desarrollo). Si no está instalado, la parte 1 se omite.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { registrarAccion, registrarEnvioPorEnlace } from "../src/lib/bitacora.ts";
import { ACCIONES, describirDetalle } from "../src/lib/bitacora-texto.ts";
import { csvBitacora } from "../src/lib/exportar-bitacora.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const { PGlite } = await import("@electric-sql/pglite").catch(() => ({}));
const omitir = PGlite ? false : "falta instalar @electric-sql/pglite (npm ci)";

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const D = {
  despacho: id(1), otro: id(2),
  admin: id(11), contador: id(12), auxiliar: id(13), adminOtro: id(14),
  cliente: id(21), archivo: id(31), factura: id(41),
};

let db;

async function como(usuario, rol, fn) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [usuario ?? ""]);
  await db.exec(`set role ${rol}`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
  }
}

// Lo mínimo del cliente de Supabase que usa src/lib/bitacora.ts, sobre la base de prueba y con la sesión dada:
// from(tabla).insert(fila) y from(tabla).select(columnas).eq(columna, valor).maybeSingle().
function supabaseDe(usuario, rol = "authenticated") {
  return {
    from: (tabla) => ({
      insert: (fila) =>
        como(usuario, rol, async () => {
          const columnas = Object.keys(fila).filter((c) => fila[c] !== undefined);
          const valores = columnas.map((c) => (fila[c] !== null && typeof fila[c] === "object" ? JSON.stringify(fila[c]) : fila[c]));
          try {
            await db.query(
              `insert into public.${tabla} (${columnas.join(", ")}) values (${columnas.map((_, i) => `$${i + 1}`).join(", ")})`,
              valores,
            );
            return { error: null };
          } catch (e) {
            return { error: { message: e.message, code: e.code } };
          }
        }),
      select: (columnas) => ({
        eq: (columna, valor) => ({
          maybeSingle: () =>
            como(usuario, rol, async () => {
              const r = await db.query(`select ${columnas} from public.${tabla} where ${columna} = $1 limit 1`, [valor]);
              return { data: r.rows[0] ?? null, error: null };
            }),
        }),
      }),
    }),
  };
}

// La misma consulta que la pantalla /bitacora y /bitacora/exportar, con la sesión de `usuario` (RLS decide qué ve).
const consultar = (usuario, rol = "authenticated") =>
  como(usuario, rol, async () =>
    (await db.query(`
      select b.accion::text as accion, b.detalle, b.ocurrido_en, b.usuario_id,
        case when u.id is null then null else json_build_object('nombre', u.nombre) end as usuario,
        case when f.id is null then null else json_build_object('uuid_fiscal', f.uuid_fiscal, 'nombre_emisor', f.nombre_emisor) end as factura
      from public.bitacora b
      left join public.usuario u on u.id = b.usuario_id
      left join public.factura f on f.id = b.factura_id
      order by b.ocurrido_en desc, b.id desc`)).rows);

async function preparar() {
  db = new PGlite();
  await db.exec(readFileSync(join(RAIZ, "pruebas", "aislamiento", "supabase-simulado.sql"), "utf8"));
  const dir = join(RAIZ, "supabase");
  for (const f of readdirSync(dir).filter((f) => /^\d\d-.*\.sql$/.test(f) && !f.startsWith("99")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [D.admin]);
  await db.exec(`
    insert into public.despacho (id, nombre, rfc) values ('${D.despacho}', 'Despacho', 'AAA010101AAA'), ('${D.otro}', 'Otro', 'BBB010101BBB');
    insert into auth.users (id) values ('${D.admin}'), ('${D.contador}'), ('${D.auxiliar}'), ('${D.adminOtro}');
    insert into public.usuario (id, despacho_id, nombre, correo, rol) values
      ('${D.admin}', '${D.despacho}', 'Ana Administradora', 'a@x.mx', 'administrador'),
      ('${D.contador}', '${D.despacho}', 'Carlos Contador', 'c@x.mx', 'contador'),
      ('${D.auxiliar}', '${D.despacho}', 'Alma Auxiliar', 'x@x.mx', 'auxiliar'),
      ('${D.adminOtro}', '${D.otro}', 'Admin de otro', 'o@x.mx', 'administrador');
    insert into public.clientes (id, despacho_id, razon_social, rfc) values ('${D.cliente}', '${D.despacho}', 'Cliente Uno', 'CLI010101AAA');
    insert into public.archivo (id, cliente_id, tipo, huella_sha256, ruta_original, estado)
      values ('${D.archivo}', '${D.cliente}', 'xml', '${"a".repeat(64)}', '${D.cliente}/${D.archivo}/f.xml', 'por_revisar');
    insert into public.factura (id, archivo_id, cliente_id, uuid_fiscal, tipo_comprobante, relacion, rfc_emisor, nombre_emisor, rfc_receptor,
      uso_cfdi, subtotal, total, estado_sat, fecha_consulta_sat, emitido_en, timbrado_en)
      values ('${D.factura}', '${D.archivo}', '${D.cliente}', 'UUID-M6', 'I', 'recibida', 'XAXX010101000', 'Proveedor, S.A.', 'CLI010101AAA',
        'G03', 100, 116, 'vigente', now(), '2026-10-15T18:00:00Z', '2026-10-15T18:00:00Z');
  `);
  // H1 (script 33): el contador y el auxiliar solo ven a los clientes que tienen asignados.
  if ((await db.query("select to_regclass('public.usuario_cliente') is not null as hay")).rows[0].hay) {
    await db.exec(`insert into public.usuario_cliente (usuario_id, cliente_id) values
      ('${D.contador}', '${D.cliente}'), ('${D.auxiliar}', '${D.cliente}') on conflict do nothing`);
  }
  await db.query("select set_config('request.jwt.claim.sub', '', false)");
}

// Cada acción importante, con el mismo detalle que manda la acción del servidor que la registra.
const ACCIONES_CLAVE = [
  { que: "subir", quien: "auxiliar", accion: "subio", detalle: { archivo_id: D.archivo, nombre: "f.xml", cliente_id: D.cliente } },
  { que: "aprobar", quien: "contador", accion: "aprobo", detalle: { conceptos_corregidos: 0 }, factura: true },
  { que: "corregir", quien: "contador", accion: "corrigio", detalle: { conceptos_corregidos: 2 }, factura: true },
  { que: "rechazar", quien: "contador", accion: "corrigio", detalle: { decision: "rechazada", motivo: "No es del cliente" }, factura: true },
  { que: "exportar", quien: "contador", accion: "exporto", detalle: { formato: "xlsx", cliente_id: D.cliente, mes_anio: "2026-10", estado_periodo: "abierto", facturas: 1, incluidas: 1 } },
  { que: "cerrar", quien: "admin", accion: "cerro_periodo", detalle: { cliente_id: D.cliente, mes_anio: "2026-10", facturas: 1 } },
];
const NOMBRES = { admin: "Ana Administradora", contador: "Carlos Contador", auxiliar: "Alma Auxiliar" };
// La base guarda el detalle como jsonb (no conserva el orden de las claves): se compara ordenado.
const ordenado = (o) => JSON.stringify(Object.entries(o ?? {}).sort(([a], [b]) => a.localeCompare(b)));
const esDe = (c) => (r) => r.accion === c.accion && ordenado(r.detalle) === ordenado(c.detalle);

test("M6: subir, aprobar, corregir, rechazar, exportar y cerrar quedan en la bitácora con usuario y fecha", { skip: omitir }, async () => {
  await preparar();
  const inicio = Date.now();
  for (const c of ACCIONES_CLAVE) {
    await registrarAccion(supabaseDe(D[c.quien]), c.accion, c.detalle, c.factura ? D.factura : undefined);
  }

  const registros = await consultar(D.admin);
  assert.equal(registros.length, ACCIONES_CLAVE.length);
  for (const c of ACCIONES_CLAVE) {
    const r = registros.find(esDe(c));
    assert.ok(r, `${c.que}: no aparece en la bitácora`);
    assert.equal(r.usuario_id, D[c.quien], `${c.que}: usuario`);
    assert.equal(r.usuario.nombre, NOMBRES[c.quien], `${c.que}: nombre del usuario`);
    const fecha = new Date(r.ocurrido_en).getTime();
    assert.ok(fecha >= inicio - 5_000 && fecha <= Date.now() + 5_000, `${c.que}: fecha ${r.ocurrido_en}`);
    assert.equal(r.factura?.uuid_fiscal, c.factura ? "UUID-M6" : undefined, `${c.que}: factura`);
    assert.ok(ACCIONES[r.accion], `${c.que}: la acción no tiene nombre en pantalla`);
  }
});

test("M6: se pueden consultar: la pantalla las describe en palabras y la exportación trae fecha, usuario, acción y factura", { skip: omitir }, async () => {
  const registros = await consultar(D.admin);
  const clientes = new Map([[D.cliente, "Cliente Uno"]]);
  const exportar = registros.find(esDe(ACCIONES_CLAVE[4]));
  assert.equal(describirDetalle(exportar.accion, exportar.detalle, clientes), "Resumen de octubre 2026 de Cliente Uno en Excel (1 factura)");
  const cerrar = registros.find(esDe(ACCIONES_CLAVE[5]));
  assert.equal(describirDetalle(cerrar.accion, cerrar.detalle, clientes), "Octubre 2026 de Cliente Uno · 1 factura");

  const csv = csvBitacora(registros.map((r) => ({ ...r, ocurrido_en: new Date(r.ocurrido_en).toISOString() })), clientes);
  const lineas = csv.trimEnd().split("\r\n");
  assert.equal(lineas.length, 1 + ACCIONES_CLAVE.length);
  for (const [nombre, accion] of [
    ["Alma Auxiliar", "Subió un archivo"], ["Carlos Contador", "Aprobó la clasificación"], ["Carlos Contador", "Corrigió la clasificación"],
    ["Carlos Contador", "Exportó"], ["Ana Administradora", "Cerró un periodo"],
  ]) {
    const linea = lineas.find((l) => l.includes(`,${nombre},${accion},`));
    assert.ok(linea, `falta en el CSV: ${nombre} · ${accion}`);
    assert.match(linea, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2},/, "empieza con fecha y hora");
  }
  assert.ok(lineas.some((l) => l.includes("rechazada") && l.includes("UUID-M6")), "el rechazo trae su factura");
});

test("M6: solo el administrador del despacho consulta la bitácora", { skip: omitir }, async () => {
  assert.equal((await consultar(D.contador)).length, 0);
  assert.equal((await consultar(D.auxiliar)).length, 0);
  assert.equal((await consultar(D.adminOtro)).length, 0);
  assert.equal((await consultar(null, "anon").catch(() => [])).length, 0);
});

test("M6: nadie registra a nombre de otro ni con otra fecha", { skip: omitir }, async () => {
  const r = await supabaseDe(D.auxiliar).from("bitacora").insert({
    accion: "aprobo", usuario_id: D.admin, ocurrido_en: "2020-01-01", detalle: { prueba: "suplantación" },
  });
  assert.equal(r.error, null);
  const fila = (await consultar(D.admin)).find((x) => x.detalle?.prueba === "suplantación");
  assert.equal(fila.usuario_id, D.auxiliar);
  assert.ok(Math.abs(new Date(fila.ocurrido_en).getTime() - Date.now()) < 60_000);
});

test("M6: lo que el cliente sube por su enlace también queda registrado, sin usuario y en el despacho del cliente", { skip: omitir }, async () => {
  // La acción del servidor (subirXmlPorEnlace) lo registra con la clave de servicio: ahí no hay sesión.
  const servidor = supabaseDe(null, "service_role");
  assert.equal(await registrarEnvioPorEnlace(servidor, D.cliente, "enero.xml", "Factura guardada"), true);
  assert.equal(await registrarEnvioPorEnlace(servidor, id(999), "x.xml", "y"), false, "cliente que no existe");

  const fila = (await consultar(D.admin)).find((x) => x.detalle?.origen === "enlace");
  assert.ok(fila, "el administrador no ve el envío por enlace");
  assert.equal(fila.usuario_id, null);
  assert.equal(fila.accion, "subio");
  assert.ok(Math.abs(new Date(fila.ocurrido_en).getTime() - Date.now()) < 60_000);
  assert.equal(
    describirDetalle(fila.accion, fila.detalle, new Map([[D.cliente, "Cliente Uno"]])),
    "Por el enlace del cliente Cliente Uno: enero.xml · Factura guardada",
  );
  assert.equal((await consultar(D.adminOtro)).length, 0, "otro despacho no lo ve");

  // Sin usuario solo entra eso: ni otra acción, ni un usuario con sesión escribiendo «sin autor».
  const otra = await servidor.from("bitacora").insert({ accion: "aprobo", despacho_id: D.despacho, detalle: { origen: "enlace" } });
  assert.equal(otra.error?.code, "BT002");
  const sinOrigen = await servidor.from("bitacora").insert({ accion: "subio", despacho_id: D.despacho, detalle: { archivo: "x" } });
  assert.equal(sinOrigen.error?.code, "BT002");
  const anonimo = await supabaseDe(null, "anon").from("bitacora").insert({ accion: "subio", despacho_id: D.despacho, detalle: { origen: "enlace" } });
  assert.equal(anonimo.error?.code, "42501");
});

test("M6: si la bitácora no acepta el registro, registrarAccion lanza (y la acción no sigue)", { skip: omitir }, async () => {
  // El auxiliar de otro despacho no puede registrar sobre una factura que no es suya (G1).
  await assert.rejects(
    () => registrarAccion(supabaseDe(D.adminOtro), "aprobo", { conceptos_corregidos: 0 }, D.factura),
    /No se pudo registrar en la bitácora/,
  );
});

// ---------- Parte 2: revisión del código ----------

const leer = (ruta) => readFileSync(join(RAIZ, ruta), "utf8");
const existe = (ruta) => {
  try {
    return statSync(join(RAIZ, ruta)).isFile();
  } catch {
    return false;
  }
};
function archivosDe(dir, filtro) {
  const lista = [];
  for (const nombre of readdirSync(join(RAIZ, dir))) {
    const ruta = `${dir}/${nombre}`;
    if (statSync(join(RAIZ, ruta)).isDirectory()) lista.push(...archivosDe(ruta, filtro));
    else if (filtro.test(nombre)) lista.push(ruta);
  }
  return lista;
}
// El cuerpo de una función exportada: desde su declaración hasta la siguiente declaración de nivel superior.
function cuerpoDe(codigo, nombre) {
  const inicio = codigo.search(new RegExp(`^(export )?(async )?function ${nombre}\\b`, "m"));
  if (inicio < 0) return null;
  const resto = codigo.slice(inicio + 1);
  const fin = resto.search(/^(export |async function |function |const |type )/m);
  return fin < 0 ? resto : resto.slice(0, fin);
}

// Dónde se registra cada acción importante. Si una función cambia de archivo, se actualiza aquí.
const REGISTROS = [
  ["subir (ficha del cliente)", ["src/app/clientes/[clienteId]/subida.ts", "src/app/clientes/[clienteId]/SubirArchivos.tsx"], null, /registrarAccion\(\s*supabase,\s*"subio"/],
  ["subir (bandeja de entrada)", ["src/app/clientes/[clienteId]/acciones.ts"], "subirAEntrada", /registrarAccion\(\s*supabase,\s*"subio"/],
  ["subir (enlace del cliente)", ["src/app/clientes/[clienteId]/acciones.ts"], "subirXmlPorEnlace", /registrarEnvioPorEnlace\(/],
  ["aprobar y corregir", ["src/app/revision/[facturaId]/acciones.ts"], "aprobar", /registrarAccion\([\s\S]{0,120}"corrigio" : "aprobo"/],
  ["aprobar en lote", ["src/app/revision/[facturaId]/acciones.ts"], "aprobarFacturasEnLote", /await aprobar\(/],
  ["rechazar", ["src/app/revision/[facturaId]/acciones.ts"], "rechazarFactura", /registrarAccion\([\s\S]{0,80}"corrigio",\s*\{\s*decision: "rechazada"/],
  ["cambiar la deducibilidad", ["src/app/revision/[facturaId]/acciones.ts"], "guardarDeducible", /registrarAccion\([\s\S]{0,80}"corrigio"/],
  ["exportar el resumen", ["src/app/resumen/exportar/route.ts"], "GET", /registrarAccion\([\s\S]{0,80}"exporto"/],
  ["exportar la bitácora", ["src/app/bitacora/exportar/route.ts"], "GET", /registrarAccion\([\s\S]{0,80}"exporto"/],
  ["exportar los datos de un cliente", ["src/app/clientes/[clienteId]/datos/exportar/route.ts"], "GET", /registrarAccion\([\s\S]{0,80}"exporto"/],
  ["cerrar un periodo", ["src/app/resumen/acciones.ts"], "cerrarPeriodo", /registrarAccion\([\s\S]{0,80}"cerro_periodo"/],
];

test("M6: cada acción del servidor que sube, decide, exporta o cierra registra en la bitácora", () => {
  const faltan = [];
  for (const [que, rutas, funcion, patron] of REGISTROS) {
    const ruta = rutas.find(existe);
    if (!ruta) {
      faltan.push(`${que}: no existe ${rutas.join(" ni ")}`);
      continue;
    }
    const codigo = leer(ruta);
    const cuerpo = funcion ? cuerpoDe(codigo, funcion) : codigo;
    if (cuerpo === null) faltan.push(`${que}: no se encontró la función ${funcion} en ${ruta}`);
    else if (!patron.test(cuerpo)) faltan.push(`${que}: ${funcion ?? ruta} no registra en la bitácora (${ruta})`);
  }
  assert.deepEqual(faltan, []);
});

test("M6: la decisión se registra antes de cambiar la factura, y el cierre antes de cerrar", () => {
  const revision = leer("src/app/revision/[facturaId]/acciones.ts");
  for (const funcion of ["aprobar", "rechazarFactura"]) {
    const cuerpo = cuerpoDe(revision, funcion);
    const registro = cuerpo.indexOf("registrarAccion(");
    const cambio = cuerpo.search(/\.update\(\{\s*estado_revision/);
    assert.ok(registro >= 0 && cambio >= 0 && registro < cambio, `${funcion}: primero la bitácora, luego el cambio`);
  }
  const cierre = cuerpoDe(leer("src/app/resumen/acciones.ts"), "cerrarPeriodo");
  assert.ok(cierre.indexOf("registrarAccion(") < cierre.search(/\.update\(\{\s*estado: "cerrado"/), "cerrarPeriodo: primero la bitácora");
});

test("M6: toda descarga de datos (Content-Disposition) y todo cambio de estado de revisión pasan por la bitácora", () => {
  const fuentes = archivosDe("src", /\.(ts|tsx)$/);
  const sinRegistro = [];
  for (const ruta of fuentes) {
    const codigo = leer(ruta);
    const registra = /registrarAccion\(|registrarEnvioPorEnlace\(|\.from\("bitacora"\)\s*\.insert/.test(codigo);
    if (/Content-Disposition/.test(codigo) && /attachment/.test(codigo) && !/registrarAccion\([\s\S]{0,80}"exporto"/.test(codigo)) {
      sinRegistro.push(`${ruta}: entrega una descarga sin registrar la exportación`);
    }
    if (/\.update\(\{[^}]*estado_revision:/.test(codigo) && !registra) {
      sinRegistro.push(`${ruta}: cambia el estado de revisión de una factura sin registrar en la bitácora`);
    }
    if (/\.from\("periodo"\)[\s\S]{0,80}\.update\(\{\s*estado: "cerrado"/.test(codigo) && !/"cerro_periodo"/.test(codigo)) {
      sinRegistro.push(`${ruta}: cierra un periodo sin registrar en la bitácora`);
    }
  }
  assert.deepEqual(sinRegistro, []);
  assert.ok(fuentes.some((f) => relative("src", f).length > 0));
});
