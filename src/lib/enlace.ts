import "server-only";
import { createHash, createHmac } from "node:crypto";
import { cookies } from "next/headers";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { bloqueoPorIp, MAX_FALLOS_POR_IP, MINUTOS_VENTANA_IP } from "@/lib/limite-ip";
import { sesionVigente, valorDeSesion, HORAS_SESION, type ContadorEnlace } from "@/lib/enlace-reglas";

// Enlace de envío del cliente (RF-04): token en la dirección + contraseña temporal + sesión firmada.
// Las reglas (contraseña, bloqueo, firma de la sesión) están en enlace-reglas.ts, sin Next ni Supabase, para probarlas
// de principio a fin (J1). Aquí queda lo que toca la base y las cookies.
export {
  contrasenaCoincide, DIAS_VIGENCIA, generarContrasena, generarToken, hashContrasena, HORAS_SESION, MAX_INTENTOS,
  MENSAJE_CLIENTE_INACTIVO, MINUTOS_BLOQUEO, normalizarContrasena,
} from "@/lib/enlace-reglas";

const NOMBRE_COOKIE = "sesion_enlace";

export type AccesoEnlace = {
  cliente_id: string;
  token: string;
  password_hash: string | null;
  vence_en: string;
  intentos_fallidos: number;
  bloqueado_hasta: string | null;
  cliente_activo: boolean; // H2: un cliente desactivado no recibe facturas nuevas, tampoco por su enlace
};

// Busca el acceso por token con la clave de servicio: la tabla no tiene políticas para usuarios.
export async function buscarAcceso(token: string): Promise<AccesoEnlace | null> {
  const { data } = await supabaseAdmin()
    .from("enlace_acceso")
    .select("cliente_id, token, password_hash, vence_en, intentos_fallidos, bloqueado_hasta, clientes(activo)")
    .eq("token", token)
    .maybeSingle();
  if (!data) return null;
  const { clientes, ...acceso } = data as typeof data & { clientes: { activo: boolean } | null };
  return { ...acceso, cliente_activo: clientes?.activo ?? false };
}

export const venció = (acceso: AccesoEnlace) => new Date(acceso.vence_en).getTime() < Date.now();

// La firma usa la clave de servicio (solo existe en el servidor). El token va dentro:
// al regenerar el enlace, las sesiones anteriores dejan de valer.
const clave = () => {
  const base = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base) throw new Error("Falta configurar la conexión con la base de datos. Debe avisarse a quien administra la instalación.");
  return createHash("sha256").update(`sesion-enlace:${base}`).digest();
};

export async function abrirSesion(token: string) {
  (await cookies()).set(NOMBRE_COOKIE, valorDeSesion(token, Date.now(), clave()), {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/enviar",
    maxAge: HORAS_SESION * 3600,
  });
}

export async function sesionValida(token: string): Promise<boolean> {
  return sesionVigente((await cookies()).get(NOMBRE_COOKIE)?.value, token, clave(), Date.now());
}

// ---------- Contador de intentos del enlace (J1) ----------
// Anota un intento solo si el contador sigue como se leyó: dos intentos simultáneos no cuentan como uno.
export async function reservarIntento(token: string, visto: ContadorEnlace, nuevo: ContadorEnlace): Promise<boolean> {
  let consulta = supabaseAdmin().from("enlace_acceso").update(nuevo)
    .eq("token", token).eq("intentos_fallidos", visto.intentos_fallidos);
  consulta = visto.bloqueado_hasta === null ? consulta.is("bloqueado_hasta", null) : consulta.eq("bloqueado_hasta", visto.bloqueado_hasta);
  const { data, error } = await consulta.select("token");
  if (error) {
    console.error("Intentos del enlace:", error.message);
    return false;
  }
  return data.length === 1;
}

export async function reiniciarIntentos(token: string) {
  await supabaseAdmin().from("enlace_acceso").update({ intentos_fallidos: 0, bloqueado_hasta: null }).eq("token", token);
}

// ---------- Límite por dirección IP (G6) ----------
// Se guarda una huella de la IP (HMAC con una clave del servidor), no la IP: así no se almacena la dirección del cliente.
export const huellaIp = (ip: string) =>
  createHmac("sha256", createHash("sha256").update(`ip-enlace:${clave().toString("hex")}`).digest()).update(ip).digest("hex");

// ¿Esta conexión ya agotó sus intentos? Si la tabla no se puede leer (por ejemplo, falta el script 25), no se bloquea:
// el bloqueo por enlace sigue funcionando y el error queda en el registro del servidor.
export async function bloqueoDeIp(ipHuella: string) {
  const desde = new Date(Date.now() - MINUTOS_VENTANA_IP * 60_000).toISOString();
  const { data, error } = await supabaseAdmin()
    .from("intento_enlace").select("creado_en").eq("ip_huella", ipHuella).gt("creado_en", desde)
    .order("creado_en", { ascending: false }).limit(MAX_FALLOS_POR_IP);
  if (error) {
    console.error("Límite por IP del enlace:", error.message);
    return { bloqueada: false } as const;
  }
  return bloqueoPorIp(data.map((d) => new Date(d.creado_en)), new Date());
}

// Registra un intento fallido de esta conexión y borra los de más de un día.
export async function registrarFalloDeIp(ipHuella: string) {
  const admin = supabaseAdmin();
  const { error } = await admin.from("intento_enlace").insert({ ip_huella: ipHuella });
  if (error) console.error("Límite por IP del enlace:", error.message);
  await admin.from("intento_enlace").delete().lt("creado_en", new Date(Date.now() - 86_400_000).toISOString());
}
