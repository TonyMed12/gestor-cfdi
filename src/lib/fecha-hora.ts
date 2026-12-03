// O-03: fecha y hora de la Ciudad de México para el tablero. Se arma por partes para que el texto sea el
// mismo en el servidor y en el navegador (sus tablas de idioma escriben "p. m." con espacios distintos).
const ZONA = "America/Mexico_City";

export function fechaHoraDeMexico(instante: Date): { fecha: string; hora: string } {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat("es-MX", {
      timeZone: ZONA, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    })
      .formatToParts(instante)
      .map((p) => [p.type, p.value]),
  );
  const h = Number(partes.hour);
  return {
    fecha: `${partes.weekday} ${partes.day} de ${partes.month}`,
    hora: `${h % 12 || 12}:${partes.minute} ${h < 12 ? "a. m." : "p. m."}`,
  };
}
