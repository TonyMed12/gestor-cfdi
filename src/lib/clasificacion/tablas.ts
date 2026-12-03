// Datos de partida del motor de clasificación (docs/clasificacion-por-reglas.md). Sin dependencias.

import { PREFIJOS } from "./prefijos.ts";

export { PREFIJOS };

// Sugerencia de categoría por la jerarquía de la clave del SAT (CL-02): clase (6 dígitos), familia (4) y segmento (2).
// Gana el prefijo más largo, aunque diga «sin sugerencia». Todas son categorías de gasto: solo se usan en gastos.
const NIVELES = [
  { digitos: 6, nombre: "Clase", articulo: "la clase", confianza: 70 },
  { digitos: 4, nombre: "Familia", articulo: "la familia", confianza: 60 },
  { digitos: 2, nombre: "Segmento", articulo: "el segmento", confianza: 50 },
] as const;

// `propios`: prefijos del despacho (CL-11), que reemplazan al de fábrica del mismo largo.
export function prefijoDeClave(clave: string, propios?: Record<string, string>, deFabrica: Record<string, string | null> = PREFIJOS) {
  for (const nivel of NIVELES) {
    const prefijo = clave.slice(0, nivel.digitos);
    const propio = propios && Object.hasOwn(propios, prefijo);
    if (!propio && !Object.hasOwn(deFabrica, prefijo)) continue;
    const categoria = propio ? propios[prefijo] : deFabrica[prefijo];
    return categoria ? { ...nivel, prefijo, categoria } : null;
  }
  return null;
}

export const categoriaSugeridaDeClave = (
  clave: string, propios?: Record<string, string>, deFabrica?: Record<string, string | null>,
): string | null => prefijoDeClave(clave, propios, deFabrica)?.categoria ?? null;

// Categorías de ingreso de la lista inicial (10-categorias-iniciales.sql). Las demás son de gasto.
// Una factura emitida es un ingreso del cliente y una recibida es un gasto (salvo la nómina, ver naturaleza.ts),
// así que una categoría de gasto nunca se propone en un ingreso, ni una de ingreso en un gasto.
export const CATEGORIAS_DE_INGRESO: ReadonlySet<string> = new Set([
  "Ventas de bienes",
  "Servicios prestados",
  "Otros ingresos",
]);

export const esCategoriaDeIngreso = (nombre: string): boolean => CATEGORIAS_DE_INGRESO.has(nombre);

// Ingreso sugerido para una factura emitida: los segmentos 70 a 94 del catálogo son servicios;
// los demás, bienes.
export const categoriaDeIngresoDeClave = (clave: string): string => {
  const segmento = Number(clave.slice(0, 2));
  return segmento >= 70 && segmento <= 94 ? "Servicios prestados" : "Ventas de bienes";
};

export const CATEGORIA_NOMINA = "Sueldos y salarios"; // script 58
export const CATEGORIA_NO_DEDUCIBLE = "Gastos no deducibles";
