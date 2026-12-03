// Puente entre las pantallas y el motor de clasificación (src/lib/clasificacion). Las tablas viven en el motor.
import { clasificarConcepto } from "./clasificacion/motor.ts";
import type { EntradaConcepto, ResultadoClasificacion } from "./clasificacion/tipos.ts";
import type { OrigenClasificacion } from "./types";

export {
  CATEGORIAS_DE_INGRESO,
  categoriaDeIngresoDeClave,
  categoriaSugeridaDeClave,
  PREFIJOS,
  esCategoriaDeIngreso,
} from "./clasificacion/tablas.ts";

// El origen que ya muestran las pantallas. Las reglas de naturaleza (nómina, nota de crédito) cuentan como regla base.
export function origenDeResultado(r: ResultadoClasificacion): OrigenClasificacion | undefined {
  if (!r.categoria) return undefined;
  return r.origen === "mano" ? "regla" : r.origen === "emisor" ? "emisor" : r.origen === "prefijo" || r.origen === "palabra" || r.origen === "uso_cfdi" ? "division" : "base";
}

// Elige la categoría de un concepto, en este orden:
// 0) naturaleza del comprobante · 1) clave asignada a mano · 2) regla por emisor · 3) regla base ·
// 4) sugerencia por la clave · 5) sin clasificar.
export function elegirCategoria(p: EntradaConcepto): { categoria?: string; origen?: OrigenClasificacion } {
  const r = clasificarConcepto(p);
  return r.categoria ? { categoria: r.categoria, origen: origenDeResultado(r) } : {};
}
