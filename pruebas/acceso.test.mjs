// G2 (verificación en dos pasos) y G8 (portal del cliente): a dónde deja pasar la aplicación a cada quien
// (src/lib/acceso.ts, lo aplica src/proxy.ts) y qué ve el cliente de sus archivos (src/lib/portal.ts).
// Lo mismo, del lado de la base, está en pruebas/acceso-base.test.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { esRutaPublica, faltaSegundoPaso, inicioDe, nivelDeToken, redireccionPara } from "../src/lib/acceso.ts";
import { estadoPortal, motivoParaCliente, resultadoParaCliente, resumenPortal, tipoParaCliente, vistaDeArchivo } from "../src/lib/portal.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const leer = (...p) => readFileSync(join(RAIZ, ...p), "utf8");
const sesion = (rol, extra = {}) => ({ rol, exigeDosPasos: false, tieneFactor: false, nivel: "aal1", ...extra });
const RUTAS_DEL_DESPACHO = [
  "/dashboard", "/entrada", "/clientes", "/clientes/abc", "/clientes/abc/archivos/x", "/bandeja", "/revision/abc", "/resumen",
  "/resumen/exportar", "/categorias", "/claves", "/reglas", "/usuarios", "/usuarios/abc/clientes", "/bitacora", "/bitacora/exportar",
  "/configuracion", "/api/otra-cosa",
];

test("sin sesión solo se entra a /login y a las rutas públicas", () => {
  for (const ruta of [...RUTAS_DEL_DESPACHO, "/portal", "/verificacion", "/"]) assert.equal(redireccionPara(ruta, null), "/login", ruta);
  assert.equal(redireccionPara("/login", null), null);
  for (const publica of ["/enviar/abcdef", "/api/correo/entrante", "/api/correo/x/y", "/api/salud", "/privacidad"]) {
    assert.equal(esRutaPublica(publica), true, publica);
    assert.equal(redireccionPara(publica, null), null, publica);
    // Con sesión, de cualquier rol y aunque falte el segundo paso, siguen abiertas: no dependen de la cuenta.
    assert.equal(redireccionPara(publica, sesion("cliente")), null, publica);
    assert.equal(redireccionPara(publica, sesion("contador", { exigeDosPasos: true })), null, publica);
  }
  // Parecidas, pero no públicas.
  for (const no of ["/enviar", "/api/correo", "/api/saludos", "/api/salud-x", "/privacidades", "/enviarx/abc"]) assert.equal(esRutaPublica(no), false, no);
});

test("G2: si se le exige el segundo paso y la sesión no lo ha pasado, no sale de /verificacion", () => {
  for (const rol of ["administrador", "contador", "auxiliar", "cliente"]) {
    const pendiente = sesion(rol, { exigeDosPasos: true });
    assert.equal(faltaSegundoPaso(pendiente), true);
    for (const ruta of [...RUTAS_DEL_DESPACHO, "/portal", "/login", "/"]) assert.equal(redireccionPara(ruta, pendiente), "/verificacion", `${rol} ${ruta}`);
    assert.equal(redireccionPara("/verificacion", pendiente), null);
    // Aunque ya tenga su app dada de alta: mientras la sesión sea de un solo paso, no pasa.
    assert.equal(redireccionPara("/dashboard", sesion(rol, { exigeDosPasos: true, tieneFactor: true })), "/verificacion");
    // Con el segundo paso cumplido, entra normal.
    const cumplida = sesion(rol, { exigeDosPasos: true, tieneFactor: true, nivel: "aal2" });
    assert.equal(faltaSegundoPaso(cumplida), false);
    assert.equal(redireccionPara(inicioDe(rol), cumplida), null);
  }
});

test("G2: quien activó su app por su cuenta también pasa por el código, aunque no se le exija", () => {
  const conApp = sesion("contador", { tieneFactor: true });
  assert.equal(redireccionPara("/dashboard", conApp), "/verificacion");
  assert.equal(redireccionPara("/dashboard", { ...conApp, nivel: "aal2" }), null);
  // Sin exigencia y sin app: entra con solo la contraseña, y puede ir a /verificacion a activarla.
  assert.equal(redireccionPara("/dashboard", sesion("contador")), null);
  assert.equal(redireccionPara("/verificacion", sesion("contador")), null);
  assert.equal(redireccionPara("/verificacion", sesion("cliente")), null);
  // Un nivel desconocido (token ilegible) no cuenta como segundo paso.
  assert.equal(redireccionPara("/dashboard", sesion("contador", { exigeDosPasos: true, nivel: null })), "/verificacion");
});

test("G2: el nivel de la sesión se lee del token de Supabase", () => {
  const token = (datos) => `x.${Buffer.from(JSON.stringify(datos)).toString("base64url")}.firma`;
  assert.equal(nivelDeToken(token({ aal: "aal1", sub: "u" })), "aal1");
  assert.equal(nivelDeToken(token({ aal: "aal2", nombre: "José Ñandú" })), "aal2");
  for (const malo of [undefined, null, "", "x", "x.y.z", token({}), token({ aal: 2 }), "x.%%%.z"]) assert.equal(nivelDeToken(malo), null);
});

test("G8: el rol cliente solo ve su portal; el proxy lo regresa si intenta otra ruta", () => {
  const cliente = sesion("cliente");
  for (const ruta of RUTAS_DEL_DESPACHO) assert.equal(redireccionPara(ruta, cliente), "/portal", ruta);
  assert.equal(redireccionPara("/login", cliente), "/portal");
  assert.equal(redireccionPara("/", cliente), "/portal");
  assert.equal(redireccionPara("/portal", cliente), null);
  assert.equal(redireccionPara("/portal/datos", cliente), null);
  assert.equal(redireccionPara("/portales", cliente), "/portal"); // parecida, pero no es el portal
});

test("G8: el personal del despacho no entra al portal y sigue entrando a lo suyo", () => {
  for (const rol of ["administrador", "contador", "auxiliar"]) {
    for (const ruta of RUTAS_DEL_DESPACHO) assert.equal(redireccionPara(ruta, sesion(rol)), null, `${rol} ${ruta}`);
    assert.equal(redireccionPara("/portal", sesion(rol)), "/dashboard");
    assert.equal(redireccionPara("/login", sesion(rol)), "/dashboard");
  }
  // Cuenta sin fila en usuario: como antes, pasa (no verá datos: RLS) y no entra al portal.
  assert.equal(redireccionPara("/dashboard", sesion(null)), null);
  assert.equal(redireccionPara("/portal", sesion(null)), "/dashboard");
});

test("el proxy aplica estas reglas (y no otras)", () => {
  const proxy = leer("src", "proxy.ts");
  assert.match(proxy, /redireccionPara\(ruta, sesion\)/);
  assert.match(proxy, /supabase\.auth\.getUser\(\)/); // la sesión se valida con Supabase, no solo con la cookie
  assert.match(proxy, /exigir_dos_pasos/);
  assert.match(proxy, /nivelDeToken\(/);
  assert.ok(!/pathname\.startsWith/.test(proxy), "Las rutas se deciden en src/lib/acceso.ts");
});

// ---------- Portal: lo que ve el cliente (RN-08) ----------

test("G8: el cliente ve cuatro estados; el avance interno de la revisión no se distingue", () => {
  assert.equal(estadoPortal("recibido"), "recibido");
  assert.equal(estadoPortal("leyendo"), "leyendo");
  assert.equal(estadoPortal("error"), "error");
  // "por revisar" y "clasificado" son internos: para el cliente es lo mismo, "listo".
  assert.equal(estadoPortal("por_revisar"), "listo");
  assert.equal(estadoPortal("clasificado"), "listo");
  assert.deepEqual(vistaDeArchivo("por_revisar", null), vistaDeArchivo("clasificado", null));
  assert.equal(vistaDeArchivo("clasificado", null).etiqueta, "Listo");
  assert.equal(vistaDeArchivo("recibido", null).etiqueta, "Recibido");
  assert.equal(vistaDeArchivo("leyendo", null).etiqueta, "Leyendo");
  assert.equal(vistaDeArchivo("error", "x").etiqueta, "Con error");
  assert.deepEqual(resumenPortal([{ estado: "listo" }, { estado: "clasificado" }, { estado: "recibido" }, { estado: "leyendo" }, { estado: "error" }]),
    { total: 5, listos: 2, enProceso: 2, conError: 1 });
  assert.equal(tipoParaCliente("xml"), "XML");
  assert.equal(tipoParaCliente("otro"), "Archivo");
});

test("G8: el motivo de un error se dice en palabras del cliente, sin texto interno", () => {
  const casos = {
    "El RFC del cliente (AAA010101AAA) no es el emisor (X) ni el receptor (Y) de la factura": /otra empresa/,
    "Rechazado por seguridad: contiene la firma de prueba de virus (EICAR)": /revisión de seguridad/,
    "Cancelada ante el SAT": /cancelada ante el SAT/,
    "No se pudo abrir el archivo para leerlo": /No fue posible leer/,
    "El XML no es un CFDI: falta el nodo Comprobante": /no es una factura \(CFDI\) válida/,
    "Ya existe una factura con ese folio fiscal": /ya la habíamos recibido/,
  };
  for (const [interno, esperado] of Object.entries(casos)) assert.match(motivoParaCliente(interno), esperado, interno);
  // Un texto interno que no se reconoce nunca se muestra tal cual.
  const interno = "Nota del contador: revisar con Luis la categoría Viáticos (sugerencia IA 82%)";
  for (const texto of [motivoParaCliente(interno), vistaDeArchivo("error", interno).detalle, resultadoParaCliente(false, interno)]) {
    assert.ok(!/Luis|Viáticos|IA|82/.test(texto), texto);
    assert.match(texto, /No fue posible procesar este archivo/);
  }
  assert.match(motivoParaCliente(null), /No fue posible procesar/);
});

test("G8: al subir, el cliente recibe \"Recibido\" o el motivo; nunca importes, SAT ni categorías", () => {
  assert.equal(resultadoParaCliente(true, "Leída · SAT: vigente · IVA acreditable $1,600.00 · categoría sugerida: Papelería"), "Recibido");
  assert.equal(resultadoParaCliente(true, "Guardado para revisión"), "Recibido");
  assert.equal(resultadoParaCliente(false, "Pasa de 20 MB"), "Pasa de 20 MB");
  assert.equal(resultadoParaCliente(false, "Ya está en el repositorio"), "Esta factura ya la habíamos recibido.");
  assert.match(resultadoParaCliente(false, "Rechazado por seguridad: el PDF trae código JavaScript (/JavaScript o /JS)"), /^Rechazado por seguridad/);
});

test("G8: la página y la acción del portal solo usan las funciones del portal, no las tablas internas", () => {
  const pagina = leer("src", "app", "portal", "page.tsx");
  // Lo único de datos.ts es el perfil (para regresar al personal a su inicio); nada de facturas, categorías o bitácora.
  const importados = [...pagina.matchAll(/import \{([^}]+)\} from "@\/lib\/datos";/g)].flatMap((m) => m[1].split(",").map((x) => x.trim()));
  assert.deepEqual(importados, ["getPerfil"]);
  assert.match(pagina, /getClientePortal\(\)/);
  assert.match(pagina, /getArchivosPortal\(\)/);
  assert.ok(!/categor|sugerenc|bitacora|estado_revision|getFactura/i.test(pagina.replace(/\/\/.*$/gm, "")), "El portal no muestra datos internos");
  const datos = leer("src", "lib", "datos-usuarios.ts");
  const portal = datos.slice(datos.indexOf("// ---------- Portal del cliente (G8) ----------"), datos.indexOf("// ¿A la persona en sesión se le exige"));
  assert.deepEqual([...portal.matchAll(/\.rpc\("(\w+)"\)/g)].map((m) => m[1]), ["portal_cliente", "portal_archivos"]);
  assert.ok(!/\.from\(/.test(portal), "El portal no lee tablas directamente");
  // La acción: identifica al cliente con la base antes de usar la clave de servicio, y contesta en palabras del cliente.
  const acciones = leer("src", "app", "clientes", "[clienteId]", "acciones.ts");
  const accion = acciones.slice(acciones.indexOf("export async function subirPorPortal"), acciones.indexOf("// G3 (RNF-10)"));
  assert.ok(accion.indexOf('rpc("portal_cliente")') > 0 && accion.indexOf('rpc("portal_cliente")') < accion.indexOf("supabaseAdmin()"));
  assert.match(accion, /resultadoParaCliente\(/);
  assert.ok(!/formData\.get\("cliente/.test(accion), "El cliente no se toma del formulario");
});

test("/ayuda es para todos los roles con sesión y pide iniciar sesión a quien no la tiene", () => {
  for (const rol of ["administrador", "contador", "auxiliar", "cliente"]) {
    assert.equal(redireccionPara("/ayuda", sesion(rol)), null, rol);
  }
  assert.equal(redireccionPara("/ayuda", null), "/login");
});
