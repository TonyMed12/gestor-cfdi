// Días hábiles en México (L4): para la fecha límite de respuesta de una solicitud ARCO (20 días hábiles).
// Sin dependencias, para probarlo solo (pruebas/arco.test.mjs). Las fechas son AAAA-MM-DD, sin horas: no dependen de
// la zona horaria.
//
// No son hábiles: sábados, domingos y los días de descanso obligatorio del artículo 74 de la Ley Federal del Trabajo:
// 1 de enero; primer lunes de febrero; tercer lunes de marzo; 1 de mayo; 16 de septiembre; tercer lunes de noviembre;
// 1 de octubre de cada seis años (transmisión del Poder Ejecutivo: 2024, 2030…) y 25 de diciembre.
// No incluye los días de jornada electoral ni los que el despacho declare inhábiles: si hace falta, la fecha límite
// queda un poco antes de lo que permite la ley, nunca después.

const aFecha = (texto: string) => {
  const [a, m, d] = texto.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d));
};
const aTexto = (fecha: Date) => fecha.toISOString().slice(0, 10);

// El n-ésimo lunes de un mes (mes de 1 a 12).
function lunes(anio: number, mes: number, n: number): string {
  const primero = new Date(Date.UTC(anio, mes - 1, 1));
  const hastaLunes = (8 - primero.getUTCDay()) % 7; // 0 si el día 1 es lunes
  return aTexto(new Date(Date.UTC(anio, mes - 1, 1 + hastaLunes + 7 * (n - 1))));
}

export function descansosObligatorios(anio: number): string[] {
  const dias = [
    `${anio}-01-01`, lunes(anio, 2, 1), lunes(anio, 3, 3), `${anio}-05-01`, `${anio}-09-16`, lunes(anio, 11, 3), `${anio}-12-25`,
  ];
  if ((anio - 2024) % 6 === 0) dias.push(`${anio}-10-01`);
  return dias.sort();
}

export const esFecha = (texto: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(texto) && !Number.isNaN(aFecha(texto).getTime()) && aTexto(aFecha(texto)) === texto;

export function esDiaHabil(fecha: string): boolean {
  const dia = aFecha(fecha).getUTCDay();
  return dia !== 0 && dia !== 6 && !descansosObligatorios(Number(fecha.slice(0, 4))).includes(fecha);
}

// La fecha que queda `dias` días hábiles después de `desde`. El día de inicio no cuenta: el plazo corre desde el
// día siguiente a aquel en que se recibió la solicitud.
export function sumarDiasHabiles(desde: string, dias: number): string {
  const fecha = aFecha(desde);
  for (let faltan = dias; faltan > 0; ) {
    fecha.setUTCDate(fecha.getUTCDate() + 1);
    if (esDiaHabil(aTexto(fecha))) faltan -= 1;
  }
  return aTexto(fecha);
}

// Días hábiles que faltan de `hoy` a `limite` (0 si es hoy; negativo si ya pasó).
export function diasHabilesHasta(hoy: string, limite: string): number {
  if (hoy === limite) return 0;
  const [inicio, fin, signo] = hoy < limite ? [hoy, limite, 1] : [limite, hoy, -1];
  const fecha = aFecha(inicio);
  let dias = 0;
  while (aTexto(fecha) < fin) {
    fecha.setUTCDate(fecha.getUTCDate() + 1);
    if (esDiaHabil(aTexto(fecha))) dias += 1;
  }
  return signo * dias;
}

// Hoy en el centro de México, AAAA-MM-DD.
export const hoyEnMexico = (ahora: Date = new Date()): string =>
  ahora.toLocaleDateString("sv-SE", { timeZone: "America/Mexico_City" });
