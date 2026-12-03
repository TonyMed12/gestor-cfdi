// Genera src/lib/clasificacion/prefijos.ts desde scripts/prefijos-propuestos.json (CL-02) y comprueba cada prefijo
// contra el catálogo del SAT (scripts/clave-prod-serv.json). El JSON de prefijos es la fuente.
// Uso: node scripts/generar-prefijos.mjs   (después de editar el JSON)
// Criterio: docs/clasificacion-por-reglas.md, 4.2. Una categoría nula corta la búsqueda: esas claves no se sugieren.
import { readFileSync, writeFileSync } from "node:fs";

const leer = (nombre) => JSON.parse(readFileSync(new URL(`./${nombre}`, import.meta.url), "utf8"));
const reglas = leer("prefijos-propuestos.json");
const catalogo = leer("clave-prod-serv.json").map((c) => c.clave).filter((c) => c !== "01010101");

const vistos = new Set();
for (const r of reglas) {
  if (!/^(\d{2}){1,3}$/.test(r.prefijo)) throw new Error(`Prefijo no válido: ${r.prefijo}`);
  if (vistos.has(r.prefijo)) throw new Error(`Prefijo repetido: ${r.prefijo}`);
  if (!catalogo.some((c) => c.startsWith(r.prefijo))) throw new Error(`El prefijo ${r.prefijo} no existe en el catálogo del SAT`);
  vistos.add(r.prefijo);
}
reglas.sort((a, b) => a.prefijo.localeCompare(b.prefijo));

const lineas = [
  `// Categoría sugerida por prefijo de la clave del SAT: segmento (2 dígitos), familia (4) y clase (6): ${reglas.length} prefijos.`,
  "// Generado desde scripts/prefijos-propuestos.json con scripts/generar-prefijos.mjs: no editar a mano.",
  "// Gana el prefijo más largo; null significa «sin sugerencia» aunque el prefijo más corto tenga una.",
  "// Todas son categorías de gasto (solo se usan en gastos). Criterio: docs/clasificacion-por-reglas.md, 4.2.",
  "export const PREFIJOS: Record<string, string | null> = {",
  ...reglas.map((r) => `  ${JSON.stringify(r.prefijo)}: ${JSON.stringify(r.categoria)},${r.nota ? ` // ${r.nota}` : ""}`),
  "};",
  "",
];
writeFileSync(new URL("../src/lib/clasificacion/prefijos.ts", import.meta.url), lineas.join("\n"));

const mapa = new Map(reglas.map((r) => [r.prefijo, r.categoria]));
const sugerida = (clave) => [6, 4, 2].map((n) => clave.slice(0, n)).filter((p) => mapa.has(p)).map((p) => mapa.get(p))[0];
const cubiertas = catalogo.filter((c) => sugerida(c)).length;
console.log(`Listo: ${reglas.length} prefijos. Sugieren categoría a ${cubiertas} de ${catalogo.length} claves del catálogo (${((100 * cubiertas) / catalogo.length).toFixed(1)} %).`);
