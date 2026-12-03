// Métricas del motor contra un conjunto etiquetado (CL-08, sección 10 de docs/clasificacion-por-reglas.md).
// Informe de errores: node --experimental-strip-types pruebas/clasificacion/medir.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { clasificarConcepto } from "../../src/lib/clasificacion/motor.ts";
import { REGLAS_BASE } from "../../src/lib/reglas-base-claves.ts";

export const METAS = { cobertura: 90, precisionAlta: 97, precisionGlobal: 85 };

export const leerConjunto = () => JSON.parse(readFileSync(new URL("./conjunto.json", import.meta.url), "utf8"));

const porciento = (parte, total) => (total === 0 ? 100 : Math.round((1000 * parte) / total) / 10);

// Un caso con categoria nula espera que el motor no proponga nada; no cuenta en la cobertura.
export function medir(casos) {
  const filas = casos.map((c) => {
    const r = clasificarConcepto({
      clave: c.clave, descripcion: c.descripcion, relacion: c.relacion, tipoComprobante: c.tipo, base: REGLAS_BASE[c.clave],
    });
    return { ...c, propuesta: r.categoria ?? null, capa: r.capa, confianza: r.confianza, bien: (r.categoria ?? null) === c.categoria };
  });
  const clasificables = filas.filter((f) => f.categoria !== null);
  const propuestas = filas.filter((f) => f.propuesta !== null);
  const altas = propuestas.filter((f) => f.confianza >= 85);
  return {
    casos: filas.length,
    cobertura: porciento(clasificables.filter((f) => f.propuesta !== null).length, clasificables.length),
    precisionAlta: porciento(altas.filter((f) => f.bien).length, altas.length),
    altas: altas.length,
    precisionGlobal: porciento(propuestas.filter((f) => f.bien).length, propuestas.length),
    errores: filas.filter((f) => !f.bien),
  };
}

export function informe(conjunto) {
  const m = medir(conjunto.casos);
  return [
    `Conjunto ${conjunto.origen}: ${m.casos} conceptos`,
    ...(conjunto.origen === "contador" ? [] : [conjunto.nota]),
    `Cobertura: ${m.cobertura} % (meta ${METAS.cobertura} %)`,
    `Precisión de confianza Alta: ${m.precisionAlta} % en ${m.altas} (meta ${METAS.precisionAlta} %)`,
    `Precisión global: ${m.precisionGlobal} % (meta ${METAS.precisionGlobal} %)`,
    "",
    "Errores:",
    ...m.errores.map((e) => `  ${e.id} ${e.clave} «${e.descripcion}»: esperada ${e.categoria ?? "ninguna"}, propuesta ${e.propuesta ?? "ninguna"} (capa ${e.capa ?? "ninguna"})`),
  ].join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(informe(leerConjunto()));
