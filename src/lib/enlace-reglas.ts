// Reglas del enlace de envío del cliente (RF-04, J1), sin Next ni Supabase, para probarlas de principio a fin
// (pruebas/enlace-cliente.test.mjs). La parte que toca cookies y la base está en src/lib/enlace.ts (servidor).
import { createHmac, randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";
import { mensajeBloqueoIp } from "./limite-ip.ts";

export const DIAS_VIGENCIA = 30;
export const HORAS_SESION = 2;
export const MAX_INTENTOS = 5;
export const MINUTOS_BLOQUEO = 15;
// Sin I, L, O, 0 y 1: no se confunden al leerlas o dictarlas.
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export const TOKEN_VALIDO = /^[a-f0-9]{48}$/;
export const generarToken = () => randomBytes(24).toString("hex");

export const generarContrasena = () =>
  Array.from({ length: 10 }, () => ALFABETO[randomInt(ALFABETO.length)]).join("");

export const normalizarContrasena = (c: string) => c.trim().toUpperCase();

export function hashContrasena(contrasena: string) {
  const sal = randomBytes(16);
  return `scrypt$${sal.toString("hex")}$${scryptSync(contrasena, sal, 32).toString("hex")}`;
}

// Un hash guardado con formato raro (vacío, sin sal, no hexadecimal) nunca coincide; antes podía lanzar un error.
export function contrasenaCoincide(contrasena: string, guardado: string) {
  const [alg, salHex, hashHex, sobra] = guardado.split("$");
  if (alg !== "scrypt" || sobra !== undefined) return false;
  if (!/^([0-9a-f]{2})+$/i.test(salHex ?? "") || !/^([0-9a-f]{2}){16,}$/i.test(hashHex ?? "")) return false;
  const esperado = Buffer.from(hashHex, "hex");
  const obtenido = scryptSync(contrasena, Buffer.from(salHex, "hex"), esperado.length);
  return timingSafeEqual(obtenido, esperado);
}

// ---------- Sesión firmada (cookie) ----------
// Valor: <token>.<expira en ms>.<firma>. El token va dentro: al regenerar el enlace, las sesiones anteriores no valen.
const firmar = (datos: string, clave: Buffer) => createHmac("sha256", clave).update(datos).digest("base64url");

export function valorDeSesion(token: string, ahora: number, clave: Buffer) {
  const datos = `${token}.${ahora + HORAS_SESION * 3600_000}`;
  return `${datos}.${firmar(datos, clave)}`;
}

export function sesionVigente(valor: string | undefined, token: string, clave: Buffer, ahora: number): boolean {
  if (!valor) return false;
  const partes = valor.split(".");
  if (partes.length !== 3) return false;
  const [t, expira, sig] = partes;
  // La fecha debe ser un número: "NaN" o un texto no pasan (antes un valor no numérico no se rechazaba aquí).
  if (t !== token || !/^\d{1,16}$/.test(expira) || Number(expira) < ahora) return false;
  const obtenida = Buffer.from(sig);
  const esperada = Buffer.from(firmar(`${t}.${expira}`, clave));
  // Se comparan los bytes: timingSafeEqual lanza un error si los tamaños difieren (una cookie con acentos lo lograba).
  return obtenida.length === esperada.length && timingSafeEqual(obtenida, esperada);
}

// ---------- Desbloqueo con contraseña ----------
export type FilaEnlace = {
  password_hash: string | null;
  vence_en: string;
  intentos_fallidos: number;
  bloqueado_hasta: string | null;
  cliente_activo: boolean;
};
export type ContadorEnlace = Pick<FilaEnlace, "intentos_fallidos" | "bloqueado_hasta">;

export const MENSAJE_CLIENTE_INACTIVO =
  "Este enlace ya no recibe facturas porque el cliente está desactivado. Debe contactarse al contador.";
export const MENSAJE_VENCIDO = "Este enlace venció. Debe solicitarse uno nuevo al contador.";

export const mensajeBloqueo = (minutos: number) =>
  `Demasiados intentos. Es necesario esperar ${minutos} ${minutos === 1 ? "minuto" : "minutos"} y volver a intentar.`;

// Lo que el desbloqueo necesita de afuera (base, cookies, reloj). En las pruebas se sustituye por memoria.
export type DepsDesbloqueo = {
  ahora(): number;
  bloqueoIp(): Promise<{ bloqueada: false } | { bloqueada: true; minutos: number }>;
  registrarFalloIp(): Promise<void>;
  buscar(token: string): Promise<FilaEnlace | null>;
  // Guarda el contador nuevo solo si en la base sigue como se leyó (`visto`). Devuelve false si otro intento lo cambió
  // mientras tanto: así dos intentos simultáneos no cuentan como uno.
  reservar(token: string, visto: ContadorEnlace, nuevo: ContadorEnlace): Promise<boolean>;
  reiniciar(token: string): Promise<void>;
  abrirSesion(token: string): Promise<void>;
};

// El cliente escribe la contraseña temporal. Si acierta, recibe una sesión de unas horas.
// Dos límites (G6): por enlace (5 intentos fallidos, 15 minutos de bloqueo) y por conexión (10 intentos fallidos en
// 15 minutos, contando todos los enlaces). El de la conexión se revisa primero y aplica aunque la contraseña sea correcta.
// El intento se anota ANTES de comprobar la contraseña (y se borra si acierta): mandar muchos intentos a la vez no
// permite probar más de cinco contraseñas.
export async function desbloquear(deps: DepsDesbloqueo, token: string, contrasena: string): Promise<{ error?: string }> {
  const bloqueo = await deps.bloqueoIp();
  if (bloqueo.bloqueada) return { error: mensajeBloqueoIp(bloqueo.minutos) };
  // Cualquier rechazo marcado con "fallar" cuenta como intento fallido de esta conexión.
  const fallar = async (error: string) => {
    await deps.registrarFalloIp();
    return { error };
  };

  if (!TOKEN_VALIDO.test(token)) return fallar("Este enlace no es válido.");
  const acceso = await deps.buscar(token);
  if (!acceso) return fallar("Este enlace no es válido o ya fue reemplazado.");
  const ahora = deps.ahora();
  if (new Date(acceso.vence_en).getTime() < ahora) return { error: MENSAJE_VENCIDO };
  if (!acceso.cliente_activo) return { error: MENSAJE_CLIENTE_INACTIVO };
  if (!acceso.password_hash) return { error: "Este enlace ya no tiene contraseña. Debe solicitarse uno nuevo al contador." };

  const hasta = acceso.bloqueado_hasta ? new Date(acceso.bloqueado_hasta).getTime() : 0;
  if (hasta > ahora) return fallar(mensajeBloqueo(Math.max(1, Math.ceil((hasta - ahora) / 60_000))));

  // Se anota el intento antes de comprobar. Al quinto, el enlace queda bloqueado y el contador vuelve a cero.
  const intentos = acceso.intentos_fallidos + 1;
  const bloquear = intentos >= MAX_INTENTOS;
  const anotado = await deps.reservar(
    token,
    { intentos_fallidos: acceso.intentos_fallidos, bloqueado_hasta: acceso.bloqueado_hasta },
    {
      intentos_fallidos: bloquear ? 0 : intentos,
      bloqueado_hasta: bloquear ? new Date(ahora + MINUTOS_BLOQUEO * 60_000).toISOString() : null,
    },
  );
  if (!anotado) return { error: "Hay otro intento en curso con este enlace. Es necesario volver a intentar." };

  if (!contrasenaCoincide(normalizarContrasena(contrasena), acceso.password_hash)) {
    const quedan = MAX_INTENTOS - intentos;
    return fallar(
      bloquear
        ? mensajeBloqueo(MINUTOS_BLOQUEO)
        : `La contraseña no es correcta. ${quedan === 1 ? "Queda 1 intento" : `Quedan ${quedan} intentos`}.`,
    );
  }

  await deps.reiniciar(token);
  await deps.abrirSesion(token);
  return {};
}

// ¿Se puede subir por este enlace? Devuelve el motivo si no. `sesion`: la cookie firmada es válida para este token.
export function motivoParaNoRecibir(acceso: FilaEnlace | null, sesion: boolean, ahora: number): string | null {
  if (!acceso) return "Este enlace no es válido o ya fue reemplazado.";
  if (new Date(acceso.vence_en).getTime() < ahora) return MENSAJE_VENCIDO;
  if (!acceso.cliente_activo) return MENSAJE_CLIENTE_INACTIVO;
  if (!sesion) return "La contraseña es necesaria para continuar.";
  return null;
}
