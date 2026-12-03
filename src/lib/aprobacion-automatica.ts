// O-17: aprobación automática de facturas de bajo riesgo. Quien decide es la base (supabase/56), que vuelve a
// comprobar todo; aquí solo están los criterios que se le mandan y la validación del tope. Sin dependencias.
import { CRITERIO_ANOMALIAS } from "./anomalias.ts";
import { CATEGORIAS_DE_INGRESO } from "./categorias-por-defecto.ts";

export const TOPE_AUTO_POR_OMISION = 10_000;
export const TOPE_AUTO_MAXIMO = 10_000_000;

export const criterioDeAprobacion = () => ({
  ingreso: [...CATEGORIAS_DE_INGRESO],
  historial_minimo: CRITERIO_ANOMALIAS.historialMinimo,
  desviaciones: CRITERIO_ANOMALIAS.desviaciones,
  piso_relativo: CRITERIO_ANOMALIAS.pisoRelativo,
  dias_repetida: CRITERIO_ANOMALIAS.diasRepetida,
  forma_efectivo: CRITERIO_ANOMALIAS.formaPagoEfectivo,
});

export function leerTope(texto: string): { tope: number } | { error: string } {
  const limpio = texto.replace(/[$\s,]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(limpio)) return { error: "El tope debe ser una cantidad en pesos, por ejemplo 10000." };
  const tope = Number(limpio);
  if (tope <= 0) return { error: "El tope debe ser mayor que cero." };
  if (tope > TOPE_AUTO_MAXIMO) return { error: `El tope no puede pasar de $${TOPE_AUTO_MAXIMO.toLocaleString("es-MX")}.` };
  return { tope };
}

// Errores de devolver_a_revision, en palabras.
export function mensajeDevolver(codigo: string | undefined): string {
  if (codigo === "42501") return "Solo el administrador o el contador pueden devolver una factura a revisión.";
  if (codigo === "AA002") return "El motivo debe tener de 5 a 300 caracteres.";
  if (codigo === "AA003") return "Solo se devuelven las facturas aprobadas automáticamente.";
  if (codigo === "AA004") return "El periodo está cerrado: la factura ya no se devuelve a revisión.";
  return "No se pudo devolver la factura a revisión.";
}
