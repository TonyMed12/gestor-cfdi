// T19 y T17: lo que la aplicación manda a las funciones de supabase/51 para que la base ordene, pagine y cuente con los
// mismos criterios que el resto del código. Se usa también en pruebas/bandeja-sql.test.mjs.
import { CRITERIO_ANOMALIAS } from "./anomalias.ts";
import { CATEGORIAS_DE_INGRESO, PREFIJOS } from "./categorias-por-defecto.ts";
import type { FiltrosBandeja } from "./filtros.ts";
import { palabrasParaLaBase } from "./clasificacion/palabras.ts";
import type { ReglasPropias } from "./clasificacion/propias.ts";
import { usosVigentes } from "./clasificacion/uso-cfdi.ts";
import { REGLAS_BASE } from "./reglas-base-claves.ts";

export const reglasParaLaBase = (propias?: ReglasPropias) => ({
  ingreso: [...CATEGORIAS_DE_INGRESO],
  // prefijos: supabase/60. divisiones: lo que entiende la función anterior a ese script (solo los segmentos).
  prefijos: { ...(propias?.tabla ?? PREFIJOS), ...propias?.prefijos }, // de fábrica y del despacho (CL-11)
  divisiones: Object.keys(PREFIJOS).filter((p) => p.length === 2 && PREFIJOS[p]),
  base: propias?.base ?? REGLAS_BASE,
  palabras: palabrasParaLaBase(propias), // supabase/61
  usos: usosVigentes(propias?.usos), // supabase/64, con los cambios del despacho (supabase/70)
});

export const filtrosParaLaBase = (f: FiltrosBandeja, ids?: string[]) => ({
  cliente: f.cliente,
  periodo: f.periodo,
  emisor: f.emisor,
  receptor: f.receptor,
  tipo: f.tipo,
  sat: f.estadoSat,
  min: f.montoMin,
  max: f.montoMax,
  ids,
});

export const criterioParaLaBase = (limite: number) => ({
  historial_minimo: CRITERIO_ANOMALIAS.historialMinimo,
  desviaciones: CRITERIO_ANOMALIAS.desviaciones,
  piso_relativo: CRITERIO_ANOMALIAS.pisoRelativo,
  dias_repetida: CRITERIO_ANOMALIAS.diasRepetida,
  forma_efectivo: CRITERIO_ANOMALIAS.formaPagoEfectivo,
  limite,
});

// La función todavía no existe en la base (falta el script 51): se calcula como antes.
export const faltaLaFuncion = (codigo?: string) => codigo === "PGRST202" || codigo === "42883";
