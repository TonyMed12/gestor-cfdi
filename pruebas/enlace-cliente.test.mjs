// J1. El enlace del cliente de principio a fin (RF-04, RNF-17): abre el enlace, pone la contraseña, sube y, si se
// equivoca cinco veces, el enlace se bloquea quince minutos.
// Corre las reglas reales (src/lib/enlace-reglas.ts: las mismas que usa la acción desbloquearEnlace) contra una base
// en memoria y un reloj que se adelanta a mano. No prueba Supabase ni el navegador: eso se prueba en pantalla.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  contrasenaCoincide, desbloquear, DIAS_VIGENCIA, generarContrasena, generarToken, hashContrasena, HORAS_SESION, MAX_INTENTOS,
  mensajeBloqueo, MENSAJE_CLIENTE_INACTIVO, MENSAJE_VENCIDO, MINUTOS_BLOQUEO, motivoParaNoRecibir, normalizarContrasena,
  sesionVigente, TOKEN_VALIDO, valorDeSesion,
} from "../src/lib/enlace-reglas.ts";
import { bloqueoPorIp, MAX_FALLOS_POR_IP } from "../src/lib/limite-ip.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const MIN = 60_000;
const CLAVE = Buffer.from("clave-de-prueba-del-servidor");

// Un despacho de prueba en memoria: la tabla enlace_acceso, los intentos por conexión, la cookie y el reloj.
function mundo() {
  const m = {
    reloj: new Date("2026-12-01T18:00:00Z").getTime(),
    enlaces: new Map(), // token -> fila de enlace_acceso (+ cliente_activo)
    fallosIp: new Map(), // conexión -> fechas de sus fallos
    cookies: new Map(), // conexión -> valor de la cookie de sesión
    comprobaciones: 0, // cuántas veces se comprobó una contraseña contra el hash
    generar(clienteActivo = true) {
      const token = generarToken();
      const contrasena = generarContrasena();
      m.enlaces.set(token, {
        password_hash: hashContrasena(contrasena), vence_en: new Date(m.reloj + DIAS_VIGENCIA * 86_400_000).toISOString(),
        intentos_fallidos: 0, bloqueado_hasta: null, cliente_activo: clienteActivo,
      });
      return { token, contrasena };
    },
    deps(conexion = "1.1.1.1", { lento = false } = {}) {
      return {
        ahora: () => m.reloj,
        bloqueoIp: async () => bloqueoPorIp((m.fallosIp.get(conexion) ?? []).map((t) => new Date(t)), new Date(m.reloj)),
        registrarFalloIp: async () => { m.fallosIp.set(conexion, [...(m.fallosIp.get(conexion) ?? []), m.reloj]); },
        buscar: async (token) => {
          const fila = m.enlaces.get(token);
          const leida = fila ? { ...fila } : null;
          if (lento) await new Promise((r) => setTimeout(r, 5)); // deja que otros intentos lean el mismo contador
          return leida;
        },
        reservar: async (token, visto, nuevo) => {
          const fila = m.enlaces.get(token);
          if (!fila || fila.intentos_fallidos !== visto.intentos_fallidos || fila.bloqueado_hasta !== visto.bloqueado_hasta) return false;
          Object.assign(fila, nuevo);
          m.comprobaciones++;
          return true;
        },
        reiniciar: async (token) => Object.assign(m.enlaces.get(token), { intentos_fallidos: 0, bloqueado_hasta: null }),
        abrirSesion: async (token) => { m.cookies.set(conexion, valorDeSesion(token, m.reloj, CLAVE)); },
      };
    },
    intentar: (token, contrasena, conexion) => desbloquear(m.deps(conexion), token, contrasena),
    // Lo mismo que revisa subirXmlPorEnlace antes de guardar.
    puedeSubir: (token, conexion = "1.1.1.1") =>
      motivoParaNoRecibir(m.enlaces.get(token) ?? null, sesionVigente(m.cookies.get(conexion), token, CLAVE, m.reloj), m.reloj),
  };
  return m;
}

test("J1: el contador genera el enlace: token de 48 caracteres y contraseña de 10 que no se guarda en claro", () => {
  for (let i = 0; i < 50; i++) {
    const token = generarToken();
    const contrasena = generarContrasena();
    assert.match(token, TOKEN_VALIDO);
    assert.match(contrasena, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10}$/); // sin I, L, O, 0 ni 1
    const hash = hashContrasena(contrasena);
    assert.ok(!hash.includes(contrasena));
    assert.match(hash, /^scrypt\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
    assert.equal(contrasenaCoincide(contrasena, hash), true);
    assert.equal(contrasenaCoincide(contrasena + "X", hash), false);
  }
  assert.notEqual(hashContrasena("ABCDEFGHJK"), hashContrasena("ABCDEFGHJK")); // cada hash lleva su sal
  assert.equal(DIAS_VIGENCIA, 30);
});

test("J1: recorrido completo: abre el enlace, pone la contraseña y ya puede subir", async () => {
  const m = mundo();
  const { token, contrasena } = m.generar();
  // Sin contraseña todavía no puede subir.
  assert.equal(m.puedeSubir(token), "La contraseña es necesaria para continuar.");
  // La escribe como la dictaron: en minúsculas y con espacios alrededor.
  assert.deepEqual(await m.intentar(token, `  ${contrasena.toLowerCase()} `), {});
  assert.equal(m.puedeSubir(token), null);
  // Otra persona (otra conexión, sin la cookie) no puede subir con solo conocer el enlace.
  assert.equal(m.puedeSubir(token, "9.9.9.9"), "La contraseña es necesaria para continuar.");
  // La sesión dura dos horas.
  m.reloj += HORAS_SESION * 60 * MIN - 1000;
  assert.equal(m.puedeSubir(token), null);
  m.reloj += 2000;
  assert.equal(m.puedeSubir(token), "La contraseña es necesaria para continuar.");
});

test("J1: la contraseña incorrecta cinco veces bloquea el enlace quince minutos", async () => {
  const m = mundo();
  const { token, contrasena } = m.generar();
  assert.equal(MAX_INTENTOS, 5);
  assert.equal(MINUTOS_BLOQUEO, 15);
  for (let i = 1; i <= 4; i++) {
    const r = await m.intentar(token, "INCORRECTA");
    const quedan = 5 - i;
    assert.equal(r.error, `La contraseña no es correcta. ${quedan === 1 ? "Queda 1 intento" : `Quedan ${quedan} intentos`}.`);
    assert.equal(m.enlaces.get(token).bloqueado_hasta, null, `intento ${i}`);
  }
  // El quinto fallo bloquea.
  assert.equal((await m.intentar(token, "INCORRECTA")).error, "Demasiados intentos. Es necesario esperar 15 minutos y volver a intentar.");
  assert.equal(new Date(m.enlaces.get(token).bloqueado_hasta).getTime(), m.reloj + 15 * MIN);
  // Bloqueado, ni la contraseña correcta entra, ni desde otra conexión; y no se comprueba contra el hash.
  const antes = m.comprobaciones;
  assert.equal((await m.intentar(token, contrasena)).error, "Demasiados intentos. Es necesario esperar 15 minutos y volver a intentar.");
  assert.equal((await m.intentar(token, contrasena, "2.2.2.2")).error, "Demasiados intentos. Es necesario esperar 15 minutos y volver a intentar.");
  assert.equal(m.comprobaciones, antes);
  assert.equal(m.puedeSubir(token), "La contraseña es necesaria para continuar.");
  // A los 10 minutos sigue bloqueado, y el mensaje dice cuánto falta.
  m.reloj += 10 * MIN;
  assert.equal((await m.intentar(token, contrasena, "3.3.3.3")).error, "Demasiados intentos. Es necesario esperar 5 minutos y volver a intentar.");
  m.reloj += 5 * MIN - 1000;
  assert.equal((await m.intentar(token, contrasena, "3.3.3.3")).error, "Demasiados intentos. Es necesario esperar 1 minuto y volver a intentar.");
  // Pasados los quince minutos, la contraseña correcta entra.
  m.reloj += 2000;
  assert.deepEqual(await m.intentar(token, contrasena, "3.3.3.3"), {});
  assert.equal(m.puedeSubir(token, "3.3.3.3"), null);
  assert.deepEqual({ ...m.enlaces.get(token), password_hash: undefined, vence_en: undefined },
    { password_hash: undefined, vence_en: undefined, intentos_fallidos: 0, bloqueado_hasta: null, cliente_activo: true });
});

test("J1: después del bloqueo hay cinco intentos nuevos; acertar borra los fallos anteriores", async () => {
  const m = mundo();
  const { token, contrasena } = m.generar();
  for (let i = 0; i < 5; i++) await m.intentar(token, "MAL", `10.0.0.${i}`);
  m.reloj += 15 * MIN + 1;
  // Cuatro fallos más no bloquean; el quinto sí.
  for (let i = 0; i < 4; i++) assert.match((await m.intentar(token, "MAL", `10.0.1.${i}`)).error, /no es correcta/);
  assert.equal(m.enlaces.get(token).bloqueado_hasta, null);
  assert.match((await m.intentar(token, "MAL", "10.0.1.9")).error, /Demasiados intentos/);
  m.reloj += 15 * MIN + 1;
  // Cuatro fallos, un acierto, y de nuevo cuatro fallos: no se bloquea, porque el acierto reinició la cuenta.
  for (let i = 0; i < 4; i++) await m.intentar(token, "MAL", `10.0.2.${i}`);
  assert.deepEqual(await m.intentar(token, contrasena, "10.0.2.9"), {});
  assert.equal(m.enlaces.get(token).intentos_fallidos, 0);
  for (let i = 0; i < 4; i++) assert.match((await m.intentar(token, "MAL", `10.0.3.${i}`)).error, /no es correcta/);
  assert.equal(m.enlaces.get(token).bloqueado_hasta, null);
  // El quinto intento, si es el correcto, entra y no deja el enlace bloqueado.
  assert.deepEqual(await m.intentar(token, contrasena, "10.0.3.9"), {});
  assert.equal(m.enlaces.get(token).bloqueado_hasta, null);
});

test("J1: muchos intentos a la vez no permiten probar más de cinco contraseñas (defecto corregido)", async () => {
  const m = mundo();
  const { token } = m.generar();
  // 40 intentos simultáneos desde 40 conexiones: todos leen el contador en cero antes de que alguno lo cambie.
  const respuestas = await Promise.all(
    Array.from({ length: 40 }, (_, i) => desbloquear(m.deps(`172.16.0.${i}`, { lento: true }), token, `MAL${i}`)),
  );
  // Solo se comprobó una contraseña; los demás se rechazaron sin compararla.
  assert.equal(m.comprobaciones, 1);
  assert.equal(respuestas.filter((r) => /no es correcta/.test(r.error)).length, 1);
  assert.equal(respuestas.filter((r) => r.error === "Hay otro intento en curso con este enlace. Es necesario volver a intentar.").length, 39);
  // Por tandas, en total nunca se comprueban más de cinco antes del bloqueo.
  for (let tanda = 0; tanda < 10; tanda++) {
    await Promise.all(Array.from({ length: 20 }, (_, i) => desbloquear(m.deps(`172.17.${tanda}.${i}`, { lento: true }), token, "MAL")));
  }
  assert.equal(m.comprobaciones, 5);
  assert.ok(m.enlaces.get(token).bloqueado_hasta);
});

test("J1: enlace que no existe, con formato raro, vencido, de cliente desactivado o sin contraseña", async () => {
  const m = mundo();
  const { token, contrasena } = m.generar();
  for (const raro of ["", "abc", token.toUpperCase(), token + "0", "../" + token.slice(3), "' or 1=1 --"]) {
    assert.equal((await m.intentar(raro, contrasena, "5.5.5.1")).error, "Este enlace no es válido.", raro);
  }
  assert.equal((await m.intentar(generarToken(), contrasena, "5.5.5.2")).error, "Este enlace no es válido o ya fue reemplazado.");
  // Al regenerar el enlace, el anterior deja de existir y su sesión ya no sirve.
  await m.intentar(token, contrasena, "5.5.5.3");
  assert.equal(m.puedeSubir(token, "5.5.5.3"), null);
  const nuevo = m.generar();
  m.enlaces.delete(token);
  assert.equal(m.puedeSubir(token, "5.5.5.3"), "Este enlace no es válido o ya fue reemplazado.");
  assert.equal(m.puedeSubir(nuevo.token, "5.5.5.3"), "La contraseña es necesaria para continuar."); // la cookie era del anterior
  assert.equal((await m.intentar(nuevo.token, contrasena, "5.5.5.3")).error, "La contraseña no es correcta. Quedan 4 intentos.");
  // Cliente desactivado (H2): ni con la contraseña correcta, y no cuenta como intento.
  const inactivo = m.generar(false);
  assert.equal((await m.intentar(inactivo.token, inactivo.contrasena, "5.5.5.4")).error, MENSAJE_CLIENTE_INACTIVO);
  assert.equal(m.enlaces.get(inactivo.token).intentos_fallidos, 0);
  // Vencido (30 días): ni entra ni sube, aunque tuviera sesión abierta.
  const porVencer = m.generar();
  m.reloj += DIAS_VIGENCIA * 86_400_000 - 5 * MIN;
  assert.deepEqual(await m.intentar(porVencer.token, porVencer.contrasena, "5.5.5.5"), {});
  assert.equal(m.puedeSubir(porVencer.token, "5.5.5.5"), null);
  m.reloj += 6 * MIN;
  assert.equal(m.puedeSubir(porVencer.token, "5.5.5.5"), MENSAJE_VENCIDO);
  assert.equal((await m.intentar(porVencer.token, porVencer.contrasena, "5.5.5.5")).error, MENSAJE_VENCIDO);
  // Enlace viejo sin contraseña (script 14): hay que regenerarlo.
  const viejo = m.generar();
  m.enlaces.get(viejo.token).password_hash = null;
  assert.match((await m.intentar(viejo.token, "", "5.5.5.6")).error, /ya no tiene contraseña/);
});

test("J1 + G6: además del bloqueo por enlace, la conexión se bloquea a los 10 fallos entre varios enlaces", async () => {
  const m = mundo();
  const enlaces = Array.from({ length: 4 }, () => m.generar());
  // 3 fallos en cada uno de 3 enlaces (ninguno llega a 5) y uno más: 10 fallos de la misma conexión.
  for (let i = 0; i < MAX_FALLOS_POR_IP; i++) {
    assert.match((await m.intentar(enlaces[i % 3].token, "MAL", "8.8.8.8")).error, /no es correcta/);
  }
  assert.ok(enlaces.every((e) => m.enlaces.get(e.token).bloqueado_hasta === null));
  // El intento 11 de esa conexión se rechaza aunque la contraseña sea correcta y el enlace sea otro.
  assert.match((await m.intentar(enlaces[3].token, enlaces[3].contrasena, "8.8.8.8")).error, /Demasiados intentos desde esta conexión/);
  // Otra conexión sí entra a ese enlace.
  assert.deepEqual(await m.intentar(enlaces[3].token, enlaces[3].contrasena, "8.8.4.4"), {});
});

test("J1: la sesión del enlace no se puede falsificar ni reutilizar en otro enlace", () => {
  const ahora = Date.now();
  const token = generarToken();
  const otro = generarToken();
  const valor = valorDeSesion(token, ahora, CLAVE);
  assert.equal(sesionVigente(valor, token, CLAVE, ahora), true);
  assert.equal(sesionVigente(valor, otro, CLAVE, ahora), false); // otro enlace
  assert.equal(sesionVigente(valor, token, Buffer.from("otra-clave"), ahora), false); // otra clave del servidor
  assert.equal(sesionVigente(valor, token, CLAVE, ahora + HORAS_SESION * 3600_000 + 1), false); // vencida
  assert.equal(sesionVigente(undefined, token, CLAVE, ahora), false);
  assert.equal(sesionVigente("", token, CLAVE, ahora), false);
  const [t, expira, firma] = valor.split(".");
  // Alargar la fecha, o quitarla, invalida la firma.
  assert.equal(sesionVigente(`${t}.${Number(expira) + 1}.${firma}`, token, CLAVE, ahora), false);
  assert.equal(sesionVigente(`${t}.NaN.${firma}`, token, CLAVE, ahora), false);
  assert.equal(sesionVigente(`${t}.Infinity.${firma}`, token, CLAVE, ahora), false);
  assert.equal(sesionVigente(`${otro}.${expira}.${firma}`, otro, CLAVE, ahora), false);
  assert.equal(sesionVigente(`${t}.${expira}`, token, CLAVE, ahora), false);
  assert.equal(sesionVigente(`${t}.${expira}.${firma}.x`, token, CLAVE, ahora), false);
  // Defecto corregido: una firma con acentos del mismo largo en letras hacía fallar la comparación con un error
  // (la página respondía con error 500); ahora simplemente no es válida.
  const conAcentos = "ñ".repeat(firma.length);
  assert.doesNotThrow(() => sesionVigente(`${t}.${expira}.${conAcentos}`, token, CLAVE, ahora));
  assert.equal(sesionVigente(`${t}.${expira}.${conAcentos}`, token, CLAVE, ahora), false);
});

test("J1: un hash guardado con formato raro nunca coincide (y no lanza error)", () => {
  for (const raro of ["", "scrypt", "scrypt$$", "scrypt$00$", "scrypt$zz$11", "scrypt$00$11", "md5$00$" + "11".repeat(32), "scrypt$00$" + "11".repeat(32) + "$x"]) {
    assert.doesNotThrow(() => contrasenaCoincide("ABC", raro), raro);
    assert.equal(contrasenaCoincide("ABC", raro), false, raro);
  }
  assert.equal(normalizarContrasena("  abcd2345xy \n"), "ABCD2345XY");
  assert.equal(mensajeBloqueo(1), "Demasiados intentos. Es necesario esperar 1 minuto y volver a intentar.");
});

test("J1: la aplicación usa estas mismas reglas (no una copia)", () => {
  const leer = (...p) => readFileSync(join(RAIZ, ...p), "utf8");
  const accion = leer("src", "app", "enviar", "[token]", "acciones.ts");
  assert.match(accion, /import \{ desbloquear \} from "@\/lib\/enlace-reglas"/);
  assert.match(accion, /return desbloquear\(/);
  const enlace = leer("src", "lib", "enlace.ts");
  assert.match(enlace, /sesionVigente\(/);
  assert.match(enlace, /valorDeSesion\(/);
  // El contador se cambia con condición (solo si sigue como se leyó): es lo que impide los intentos simultáneos.
  const reservar = enlace.slice(enlace.indexOf("export async function reservarIntento"), enlace.indexOf("export async function reiniciarIntentos"));
  assert.match(reservar, /\.eq\("intentos_fallidos", visto\.intentos_fallidos\)/);
  assert.match(reservar, /bloqueado_hasta/);
  // La cookie de la sesión no la lee el navegador y solo viaja a /enviar.
  assert.match(enlace, /httpOnly: true/);
  assert.match(enlace, /sameSite: "strict"/);
  assert.match(enlace, /path: "\/enviar"/);
  // Antes de guardar, la subida vuelve a revisar enlace, vigencia, cliente activo y sesión.
  const subir = leer("src", "app", "clientes", "[clienteId]", "acciones.ts");
  const cuerpo = subir.slice(subir.indexOf("export async function subirXmlPorEnlace"));
  const guarda = cuerpo.indexOf("guardarXmlDeCliente(");
  for (const paso of ["buscarAcceso(token)", "venció(acceso)", "cliente_activo", "sesionValida(token)"]) {
    const i = cuerpo.indexOf(paso);
    assert.ok(i > 0 && i < guarda, paso);
  }
});
