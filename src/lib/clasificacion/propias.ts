// CL-11: reglas que agrega el despacho (supabase/65). Se suman a las de fábrica sin reemplazarlas: de palabra y de
// concepto van primero en su capa, y un prefijo propio sustituye al de fábrica del mismo largo.
import { clasificarConcepto } from "./motor.ts";
import { normalizar, type ReglaDeTexto } from "./palabras.ts";
import type { ReglaDeMonto } from "./montos.ts";
import { esCategoriaDeIngreso } from "./tablas.ts";
import type { EntradaConcepto } from "./tipos.ts";

export type TipoDeRegla = "palabra" | "concepto" | "prefijo";

export const NOMBRE_DE_TIPO: Record<TipoDeRegla, string> = {
  palabra: "Palabras en la descripción",
  concepto: "Clave y palabras",
  prefijo: "Prefijo de clave",
};

export type ReglaPropia = {
  tipo: TipoDeRegla;
  prefijo: string; // vacío en las de palabra
  palabras: string[];
  excluye: string[];
  categoria: string; // nombre
};

export type ReglasPropias = {
  concepto: ReglaDeTexto[]; palabra: ReglaDeTexto[]; prefijos: Record<string, string>;
  aprendidos?: Set<string>; // RFC con regla por emisor aprendida y sin confirmar (CL-12)
  // Las de fábrica leídas de la base, sin las apagadas (supabase/69); sin ellas valen las del código.
  base?: Record<string, string>;
  tabla?: Record<string, string | null>;
  // supabase/70: cambios del despacho a los usos del CFDI (null: ese uso no sugiere nada) y reglas por monto.
  usos?: Record<string, string | null>;
  montos?: ReglaDeMonto[];
};

export const SIN_REGLAS_PROPIAS: ReglasPropias = { concepto: [], palabra: [], prefijos: {} };

// Las listas se escriben separadas por comas. Solo quedan letras y espacios, así que no pueden romper la expresión.
export const leerPalabras = (texto: string): string[] => [...new Set(texto.split(",").map(normalizar).filter(Boolean))];

export function motivoDeReglaInvalida(r: ReglaPropia): string | null {
  if (!r.categoria) return "Falta elegir una categoría.";
  if (r.tipo !== "palabra") {
    if (!/^(\d{2}){1,4}$/.test(r.prefijo)) return "El prefijo de la clave debe tener 2, 4, 6 u 8 dígitos.";
    if (r.tipo === "prefijo" && r.prefijo.length === 8) return "Para una clave completa se usa la pantalla «Claves del SAT».";
    if (r.tipo === "prefijo" && esCategoriaDeIngreso(r.categoria)) return "Una regla por prefijo solo admite categorías de gasto.";
  }
  if (r.tipo !== "prefijo") {
    if (r.palabras.length === 0) return "Falta al menos una palabra.";
    if ([...r.palabras, ...r.excluye].some((p) => p.length < 3)) return "Cada palabra debe tener al menos 3 letras.";
  }
  return null;
}

export function armarReglas(reglas: ReglaPropia[]): ReglasPropias {
  const texto = (r: ReglaPropia): ReglaDeTexto => ({
    categoria: r.categoria,
    palabras: r.palabras,
    excluye: r.excluye.length ? r.excluye : undefined,
    prefijos: r.tipo === "concepto" ? [r.prefijo] : undefined,
  });
  return {
    concepto: reglas.filter((r) => r.tipo === "concepto").map(texto),
    palabra: reglas.filter((r) => r.tipo === "palabra").map(texto),
    // Si hay dos del mismo prefijo, gana la primera de la lista.
    prefijos: Object.fromEntries(
      reglas.filter((r) => r.tipo === "prefijo").reverse().map((r) => [r.prefijo, r.categoria]),
    ),
  };
}

export type ConceptoDePrueba = { entrada: Omit<EntradaConcepto, "reglas">; aprobado: boolean };
export type Cambio<T> = { concepto: T; antes?: string; despues?: string };

// «Probar»: qué conceptos ya guardados se propondrían en otra categoría con unas reglas distintas.
export function cambiosEntre<T extends ConceptoDePrueba>(conceptos: T[], antes: ReglasPropias, despues: ReglasPropias): Cambio<T>[] {
  return conceptos.flatMap((concepto) => {
    const a = clasificarConcepto({ ...concepto.entrada, reglas: antes }).categoria;
    const d = clasificarConcepto({ ...concepto.entrada, reglas: despues }).categoria;
    return a === d ? [] : [{ concepto, antes: a, despues: d }];
  });
}

export function cambiosPorRegla<T extends ConceptoDePrueba>(
  conceptos: T[], actuales: ReglaPropia[], nueva: ReglaPropia,
  otras?: Pick<ReglasPropias, "base" | "tabla" | "aprendidos" | "usos" | "montos">,
): Cambio<T>[] {
  const { base, tabla, aprendidos, usos, montos } = otras ?? {};
  const comunes = { base, tabla, aprendidos, usos, montos };
  return cambiosEntre(conceptos, { ...armarReglas(actuales), ...comunes }, { ...armarReglas([nueva, ...actuales]), ...comunes });
}
