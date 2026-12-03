// T8: correo y teléfono del cliente, ambos opcionales. Sin dependencias (pruebas/contacto.test.mjs).
const CORREO = /^[^\s@,;?&]+@[^\s@,;?&]+\.[^\s@,;?&]+$/;

export type Contacto = { correo: string | null; telefono: string | null };

export function leerContacto(correo: string, telefono: string): Contacto | { error: string } {
  const c = correo.trim().toLowerCase();
  const t = telefono.trim();
  if (c && (c.length > 200 || !CORREO.test(c))) return { error: "El correo no tiene un formato válido." };
  if (t && (!/^[\d\s()+.-]+$/.test(t) || !/^\d{10,15}$/.test(t.replace(/\D/g, "")))) {
    return { error: "El teléfono debe tener de 10 a 15 dígitos." };
  }
  return { correo: c || null, telefono: t || null };
}
