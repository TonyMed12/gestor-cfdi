// Reglas de la administración de usuarios (T3, RF-45 y RF-46). Sin dependencias de Next, para probarlas solas
// (pruebas/usuarios.test.mjs).

export const ROLES_USUARIO = ["administrador", "contador", "auxiliar", "cliente"] as const;
export const NOMBRE_ROL: Record<string, string> = {
  administrador: "Administrador", contador: "Contador", auxiliar: "Auxiliar", cliente: "Cliente (portal)",
};

// Sin letras ni números que se confundan al dictarlos (0/O, 1/l/I).
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";

// Contraseña temporal al azar. `azar(n)` da un entero entre 0 y n-1 (en el servidor, crypto.randomInt).
export function contrasenaTemporal(azar: (n: number) => number, largo = 14): string {
  return Array.from({ length: largo }, () => ALFABETO[azar(ALFABETO.length)]).join("");
}

// Devuelve el motivo por el que el cambio de rol no se permite, o null si se permite.
export function motivoNoCambiarRol(c: {
  esYo: boolean;
  rolActual: string;
  activo: boolean;
  rolNuevo: string;
  clienteId: string; // solo cuenta si el rol nuevo es "cliente"
  otrosAdministradoresActivos: number; // sin contar a la persona que se cambia
}): string | null {
  if (!(ROLES_USUARIO as readonly string[]).includes(c.rolNuevo)) return "Debe elegirse un rol.";
  if (c.rolNuevo === c.rolActual) return "La persona ya tiene ese rol.";
  if (c.esYo) return "No es posible cambiar el rol propio. Debe solicitarse a otro administrador.";
  if (c.rolActual === "administrador" && c.activo && c.otrosAdministradoresActivos === 0) {
    return "El despacho se quedaría sin administrador.";
  }
  if (c.rolNuevo === "cliente" && !c.clienteId) return "Debe elegirse a qué cliente pertenece esta cuenta del portal.";
  return null;
}

// Lo que la persona pierde con el cambio, para decirlo antes de confirmar.
export function consecuenciasDeCambiarRol(rolActual: string, rolNuevo: string): string[] {
  if (rolActual === rolNuevo) return [];
  const textos: string[] = [];
  const conAsignados = (r: string) => r === "contador" || r === "auxiliar";
  if (rolNuevo === "cliente") {
    textos.push("Deja de ver el trabajo del despacho: solo entrará al portal del cliente que elijas.");
    if (conAsignados(rolActual)) textos.push("Pierde sus clientes asignados.");
  }
  if (rolActual === "cliente") textos.push("Pierde el acceso al portal del cliente.");
  if (rolNuevo === "administrador") {
    textos.push("Verá todos los clientes y podrá administrar usuarios y la configuración.");
    if (conAsignados(rolActual)) textos.push("Su lista de clientes asignados se borra: el administrador ve a todos.");
  }
  if (conAsignados(rolNuevo) && !conAsignados(rolActual)) {
    textos.push("Empieza sin clientes asignados: se asignan en la columna \"Clientes\".");
  }
  if (rolNuevo === "auxiliar") textos.push("Ya no podrá aprobar, rechazar, cerrar periodos ni cambiar clientes.");
  if (rolActual === "administrador" && rolNuevo !== "administrador") {
    textos.push("Pierde la administración de usuarios, la configuración y la bitácora.");
  }
  return textos;
}
