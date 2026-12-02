// Retención de cinco años (L5, RNF-14): hasta qué fecha se conserva cada factura.
// Sin dependencias, para probarlo solo (pruebas/retencion.test.mjs). La misma regla está en la base
// (public.vence_retencion, supabase/39-eliminar-datos-y-retencion.sql), que es la que bloquea el borrado.
//
// Desde cuándo se cuenta: el artículo 30 del Código Fiscal de la Federación pide conservar la contabilidad cinco años
// a partir de que se presentó o debió presentarse la declaración del ejercicio. Se toma el 30 de abril del año
// siguiente al de la emisión (la fecha límite más tardía: 31 de marzo personas morales, 30 de abril personas físicas).
// Una factura emitida en 2026 se conserva hasta el 30 de abril de 2032 y se puede borrar desde el 1 de mayo de 2032.
export const ANIOS_RETENCION = 5;

// La fecha del CFDI se guarda como hora del centro de México con desfase fijo de -06:00 (igual que el periodo, C1).
const enMexico = (fecha: Date) => new Date(fecha.getTime() - 6 * 3600 * 1000).toISOString().slice(0, 10);

// Último día de retención (AAAA-MM-DD) de una factura, según su fecha de emisión guardada en la base (ISO).
export function venceRetencion(emitidoEn: string): string {
  const anio = Number(enMexico(new Date(emitidoEn)).slice(0, 4));
  return `${anio + 1 + ANIOS_RETENCION}-04-30`;
}

// ¿La factura sigue en retención hoy? El último día todavía cuenta.
export function enRetencion(emitidoEn: string, hoy: Date = new Date()): boolean {
  return venceRetencion(emitidoEn) >= enMexico(hoy);
}

const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

// "2032-04-30" → "30 de abril de 2032". Sin Date, para que la zona horaria no cambie el día.
export function fechaLarga(fecha: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha);
  return m ? `${Number(m[3])} de ${MESES[Number(m[2]) - 1]} de ${m[1]}` : fecha;
}

// Texto para la ficha de la factura: "Conservar hasta el 30 de abril de 2032 (en retención)".
export function textoRetencion(emitidoEn: string, hoy: Date = new Date()): string {
  const vence = venceRetencion(emitidoEn);
  return `${fechaLarga(vence)} (${enRetencion(emitidoEn, hoy) ? "en retención: no se puede borrar antes" : "retención vencida"})`;
}

// Lo mismo a partir de la fecha como viene en el CFDI ("2026-10-15T12:00:00", hora local sin desfase), para la ficha
// del archivo. Devuelve null si no hay fecha legible.
export function textoRetencionDeCfdi(fechaCfdi: string | null | undefined, hoy: Date = new Date()): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fechaCfdi ?? "");
  return m ? textoRetencion(`${m[1]}-${m[2]}-${m[3]}T12:00:00-06:00`, hoy) : null;
}

export type RetencionPorAnio = { anio: number; facturas: number; vence: string; enRetencion: boolean };

// Facturas por año de emisión con su vencimiento, para la pantalla de datos del cliente.
export function retencionPorAnio(fechasEmision: string[], hoy: Date = new Date()): RetencionPorAnio[] {
  const porAnio = new Map<number, { facturas: number; muestra: string }>();
  for (const f of fechasEmision) {
    const anio = Number(enMexico(new Date(f)).slice(0, 4));
    const fila = porAnio.get(anio) ?? { facturas: 0, muestra: f };
    fila.facturas += 1;
    porAnio.set(anio, fila);
  }
  return [...porAnio.entries()]
    .sort(([a], [b]) => a - b)
    .map(([anio, { facturas, muestra }]) => ({
      anio, facturas, vence: venceRetencion(muestra), enRetencion: enRetencion(muestra, hoy),
    }));
}
