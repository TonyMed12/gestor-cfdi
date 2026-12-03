// A dónde puede entrar cada quien (G2 verificación en dos pasos, G8 portal del cliente). Reglas sin dependencias,
// para probarlas solas (pruebas/acceso.test.mjs). Las aplica src/proxy.ts en cada petición; la base las repite por su
// cuenta (scripts 34 y 35): esto decide la pantalla, RLS decide los datos.

export const RUTA_LOGIN = "/login";
export const RUTA_VERIFICACION = "/verificacion";
export const RUTA_PORTAL = "/portal";
export const RUTA_INICIO = "/dashboard";
export const RUTA_AYUDA = "/ayuda";

// Rutas que no piden cuenta. Cada una se protege sola:
//   /enviar/<token>   enlace del cliente (token + contraseña)
//   /api/correo/…     webhook del correo entrante (secreto compartido, J2)
//   /api/salud        estado del servicio para el monitor (L3)
//   /privacidad       aviso de privacidad
const PUBLICAS = ["/enviar/", "/api/correo/", "/api/salud", "/privacidad"];

const dentroDe = (ruta: string, base: string) => ruta === base || ruta.startsWith(`${base}/`);

export const esRutaPublica = (ruta: string) =>
  PUBLICAS.some((p) => (p.endsWith("/") ? ruta.startsWith(p) : dentroDe(ruta, p)));

export type SesionAcceso = {
  rol: string | null; // null: la cuenta no tiene fila en usuario
  exigeDosPasos: boolean; // usuario.exigir_dos_pasos: lo marca el administrador
  tieneFactor: boolean; // ya dio de alta su app de códigos (Supabase: nextLevel = aal2)
  nivel: string | null; // nivel de la sesión actual: "aal1" (solo contraseña) o "aal2" (pasó el segundo paso)
};

// ¿Falta el segundo paso en esta sesión? Sí, si se le exige o si ya tiene su app dada de alta, y la sesión es aal1.
export const faltaSegundoPaso = (s: SesionAcceso) => (s.exigeDosPasos || s.tieneFactor) && s.nivel !== "aal2";

// Nivel de la sesión que trae el token de Supabase (campo "aal"). No valida la firma: quien llama ya validó el token
// con Supabase (getUser). Devuelve null si el token no se puede leer.
export function nivelDeToken(token: string | null | undefined): string | null {
  try {
    const cuerpo = (token ?? "").split(".")[1];
    if (!cuerpo) return null;
    const base64 = cuerpo.replace(/-/g, "+").replace(/_/g, "/");
    const datos = JSON.parse(atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4))) as { aal?: unknown };
    return typeof datos.aal === "string" ? datos.aal : null;
  } catch {
    return null;
  }
}

// Página de inicio de cada rol.
export const inicioDe = (rol: string | null) => (rol === "cliente" ? RUTA_PORTAL : RUTA_INICIO);

// Devuelve la ruta a la que hay que mandar a la persona, o null si puede ver la que pidió.
// `sesion` es null cuando no ha iniciado sesión.
export function redireccionPara(ruta: string, sesion: SesionAcceso | null): string | null {
  if (esRutaPublica(ruta)) return null;
  if (!sesion) return ruta === RUTA_LOGIN ? null : RUTA_LOGIN;

  // G2: sin el segundo paso no se pasa de la pantalla de verificación (alta del factor o código).
  if (faltaSegundoPaso(sesion)) return dentroDe(ruta, RUTA_VERIFICACION) ? null : RUTA_VERIFICACION;

  const inicio = inicioDe(sesion.rol);
  if (ruta === RUTA_LOGIN || ruta === "/") return inicio;
  // Cualquiera puede entrar a /verificacion para activar o revisar su segundo paso, y a /ayuda para leer la guía.
  if (dentroDe(ruta, RUTA_VERIFICACION) || dentroDe(ruta, RUTA_AYUDA)) return null;
  // G8: el rol cliente solo ve su portal; el personal del despacho no entra al portal.
  const enPortal = dentroDe(ruta, RUTA_PORTAL);
  if (sesion.rol === "cliente") return enPortal ? null : RUTA_PORTAL;
  return enPortal ? RUTA_INICIO : null;
}
