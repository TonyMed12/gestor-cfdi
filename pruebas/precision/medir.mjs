// M3 (RNF-05): mide la precisión de la lectura de escaneos por campo (UUID, RFC, total) contra un conjunto etiquetado.
//
//   node pruebas/precision/medir.mjs sintetico             conjunto sintético (PDF de prueba convertidos en imagen con defectos)
//   node pruebas/precision/medir.mjs sintetico --rapido    una sola semilla (la mitad de los casos)
//   node pruebas/precision/medir.mjs sintetico --escribir  además deja las imágenes en pruebas/precision/sintetico/
//   node pruebas/precision/medir.mjs reales                escaneos reales de pruebas/precision/reales (etiquetas.json)
//
// Escribe el resultado en pruebas/precision/resultados/<conjunto>.json y lo imprime. Sale con código 1 si algún
// campo queda bajo el umbral (95 %). Solo el conjunto REAL decide el umbral: sus números se copian a
// src/lib/precision-ocr.ts. Ver pruebas/precision/LEEME.md.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cpus, totalmem } from "node:os";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIANZA_MINIMA } from "../../src/lib/confianza.ts";
import { leerDocumento, leerPaginasOcr } from "../../src/lib/leer-documento.ts";
import { UMBRAL_PRECISION } from "../../src/lib/precision-ocr.ts";
import { casosSinteticos } from "./conjunto.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const conjunto = process.argv[2] ?? "sintetico";
const opciones = new Set(process.argv.slice(3));
const CAMPOS = ["uuid", "rfc", "total"];

// Compara la lectura con la etiqueta. Por campo: bien (leído igual) y marcado (confianza baja, o no hubo factura).
function comparar(doc, esperado) {
  const f = doc.cfdi?.factura;
  const baja = (...campos) => !f || campos.some((c) => (doc.campos[c]?.confianza ?? 0) < CONFIANZA_MINIMA);
  return {
    uuid: { bien: f?.uuid_fiscal === esperado.uuid.toUpperCase(), marcado: baja("uuid_fiscal") },
    rfc: {
      bien: f?.rfc_emisor === esperado.rfc_emisor.toUpperCase() && f?.rfc_receptor === esperado.rfc_receptor.toUpperCase(),
      marcado: baja("rfc_emisor", "rfc_receptor"),
    },
    total: { bien: !!f && Math.round(Number(f.total) * 100) === Math.round(Number(esperado.total) * 100), marcado: baja("total") },
  };
}

async function* casosReales() {
  const carpeta = join(AQUI, "reales");
  const etiquetas = JSON.parse(readFileSync(join(carpeta, "etiquetas.json"), "utf8"));
  for (const e of etiquetas) {
    const ruta = join(carpeta, e.archivo);
    if (!existsSync(ruta)) throw new Error(`Falta el archivo ${e.archivo} (está en etiquetas.json)`);
    const tipo = extname(e.archivo).toLowerCase() === ".pdf" ? "pdf" : "imagen";
    yield {
      id: e.archivo, grupo: e.grupo ?? "reales", legible: e.legible !== false, esperado: e,
      leer: () => leerDocumento(new Uint8Array(readFileSync(ruta)), tipo),
    };
  }
}

async function* casosDelSintetico() {
  const carpeta = join(AQUI, "sintetico");
  const etiquetas = [];
  for await (const c of casosSinteticos({ semillas: opciones.has("--rapido") ? [1] : [1, 2] })) {
    if (opciones.has("--escribir")) {
      const { grisAPng } = await import("../../src/lib/ocr-motor.ts");
      mkdirSync(carpeta, { recursive: true });
      const paginas = await c.paginas();
      for (const [i, p] of paginas.entries()) {
        writeFileSync(join(carpeta, `${c.id}${paginas.length > 1 ? `-p${i + 1}` : ""}.png`), await grisAPng(p));
      }
      etiquetas.push({ archivo: `${c.id}.png`, grupo: c.grupo, legible: c.legible, ...c.esperado });
      writeFileSync(join(carpeta, "etiquetas.json"), JSON.stringify(etiquetas, null, 2));
    }
    yield { ...c, leer: async () => leerPaginasOcr(await c.paginas()) };
  }
}

const nuevo = () => Object.fromEntries(CAMPOS.map((c) => [c, { bien: 0, mal: 0, malSinMarcar: 0 }]));
const grupos = {};
const legibles = nuevo();
const ilegibles = { casos: 0, conAviso: 0, leidosMalSinMarcar: 0 };
const fallos = [];
let casos = 0;
let masLento = 0;
const inicio = Date.now();

for await (const caso of conjunto === "reales" ? casosReales() : casosDelSintetico()) {
  const t = Date.now();
  const doc = await caso.leer();
  masLento = Math.max(masLento, Date.now() - t);
  const r = comparar(doc, caso.esperado);
  casos++;
  if (!caso.legible) {
    // Un escaneo ilegible debe quedar por revisión (sin factura, o con los datos marcados), nunca leído mal en silencio.
    ilegibles.casos++;
    if (!doc.cfdi && doc.calidad && !doc.calidad.suficiente) ilegibles.conAviso++;
    if (CAMPOS.some((c) => !r[c].bien && !r[c].marcado)) ilegibles.leidosMalSinMarcar++;
  } else {
    grupos[caso.grupo] ??= nuevo();
    for (const c of CAMPOS) {
      for (const cuenta of [legibles[c], grupos[caso.grupo][c]]) {
        cuenta[r[c].bien ? "bien" : "mal"]++;
        if (!r[c].bien && !r[c].marcado) cuenta.malSinMarcar++;
      }
    }
    const malos = CAMPOS.filter((c) => !r[c].bien);
    if (malos.length) fallos.push({ caso: caso.id, campos: malos, sinFactura: doc.cfdi ? undefined : doc.motivo });
  }
  process.stderr.write(`\r${casos} casos…`);
}
process.stderr.write("\r");

if (casos === 0) {
  console.log(`El conjunto "${conjunto}" no tiene casos.${conjunto === "reales" ? " Agrega escaneos y sus etiquetas (pruebas/precision/LEEME.md)." : ""}`);
  process.exit(2);
}

const precision = (c) => (c.bien + c.mal === 0 ? null : Math.round((c.bien / (c.bien + c.mal)) * 1000) / 1000);
const resumen = (cuentas) => Object.fromEntries(CAMPOS.map((c) => [c, { ...cuentas[c], precision: precision(cuentas[c]) }]));
const resultado = {
  conjunto,
  aviso: conjunto === "reales"
    ? "Escaneos reales etiquetados a mano: este resultado decide el umbral (copiar a src/lib/precision-ocr.ts)."
    : "Conjunto SINTÉTICO (PDF de prueba convertidos en imagen con defectos simulados). No sustituye la medición con escaneos reales.",
  fecha: new Date().toISOString(),
  equipo: `${cpus()[0]?.model?.trim() ?? "?"} · ${cpus().length} núcleos · ${Math.round(totalmem() / 2 ** 30)} GB · Node ${process.version}`,
  umbral: UMBRAL_PRECISION,
  casos,
  segundosPorCaso: Math.round((Date.now() - inicio) / casos / 100) / 10,
  segundosCasoMasLento: Math.round(masLento / 100) / 10,
  legibles: resumen(legibles),
  porGrupo: Object.fromEntries(Object.entries(grupos).map(([g, c]) => [g, resumen(c)])),
  ilegibles,
  bajoUmbral: CAMPOS.filter((c) => precision(legibles[c]) === null || precision(legibles[c]) < UMBRAL_PRECISION),
  fallos,
};
mkdirSync(join(AQUI, "resultados"), { recursive: true });
writeFileSync(join(AQUI, "resultados", `${conjunto}${opciones.has("--rapido") ? "-rapido" : ""}.json`), JSON.stringify(resultado, null, 2) + "\n");

const pct = (n) => (n === null ? "—" : `${(n * 100).toFixed(1)} %`);
console.log(`\n${resultado.aviso}`);
console.log(`${casos} casos · ${resultado.segundosPorCaso} s por caso (el más lento: ${resultado.segundosCasoMasLento} s) · ${resultado.equipo}\n`);
console.log("Campo   Precisión   Bien  Mal  Mal sin marcar");
for (const c of CAMPOS) {
  const x = resultado.legibles[c];
  const veredicto = x.precision !== null && x.precision >= UMBRAL_PRECISION ? "cumple" : "BAJO EL UMBRAL → por confirmar";
  console.log(`${c.padEnd(7)} ${pct(x.precision).padStart(9)}  ${String(x.bien).padStart(5)} ${String(x.mal).padStart(4)}  ${String(x.malSinMarcar).padStart(6)}          ${veredicto}`);
}
console.log("\nPor grupo (UUID / RFC / total):");
for (const [g, c] of Object.entries(resultado.porGrupo)) {
  console.log(`  ${g.padEnd(20)} ${CAMPOS.map((k) => pct(c[k].precision).padStart(8)).join(" ")}`);
}
if (ilegibles.casos) {
  console.log(`\nIlegibles a propósito: ${ilegibles.casos} · sin factura y con aviso de calidad: ${ilegibles.conAviso} · leídos mal sin marcar: ${ilegibles.leidosMalSinMarcar}`);
}
console.log(`\nResultado guardado en pruebas/precision/resultados/`);
process.exit(resultado.bajoUmbral.length ? 1 : 0);
