// M2. Rendimiento de la lectura (RNF-01, RNF-02): un XML en menos de 5 s, un lote de 500 en menos de 5 min,
// un PDF o escaneo en menos de 60 s.
//
// Uso (desde la raíz del proyecto, Node 22.18 o superior):
//   node pruebas/rendimiento/lectura.mjs                       XML: uno y un lote de 500
//   node pruebas/rendimiento/lectura.mjs --lote=2000           otro tamaño de lote
//   node pruebas/rendimiento/lectura.mjs --pdf                 además, el motor de lectura de PDF con texto
//   node pruebas/rendimiento/lectura.mjs --escaneos=carpeta    además, OCR de cada .png/.jpg de la carpeta
//   node pruebas/rendimiento/lectura.mjs --sinteticos          además, OCR con la función de la app sobre los escaneos
//                                                              sintéticos de pruebas/precision (una semilla; tarda minutos)
//   node pruebas/rendimiento/lectura.mjs --exportar=carpeta    solo escribe los XML de prueba en esa carpeta y termina
//   node pruebas/rendimiento/lectura.mjs --guardar             deja el resultado en pruebas/rendimiento/resultados/
//
// Mide lo que exista al ejecutarlo: siempre leerCfdi (src/lib/cfdi.ts) y, si está, la validación contra el
// esquema del SAT (src/lib/validar-xsd.ts, tarea E1). Genera sus propios XML (datos inventados, válidos contra el
// XSD) en una carpeta temporal, los lee del disco como lo haría el servidor y al final los borra.
//
// Qué NO mide: la red, la subida al almacenamiento, la consulta al SAT ni el guardado en la base. Eso solo se
// puede medir con la aplicación desplegada (ver docs/47-rendimiento-lectura.md, "Medición de punta a punta").
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import { dirname, extname, join } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath, pathToFileURL } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
process.chdir(RAIZ); // validar-xsd.ts y el OCR buscan sus archivos desde la raíz del proyecto

const opcion = (nombre) => {
  const a = process.argv.find((x) => x === `--${nombre}` || x.startsWith(`--${nombre}=`));
  return a === undefined ? undefined : a.includes("=") ? a.slice(a.indexOf("=") + 1) : true;
};
const LOTE = Number(opcion("lote") ?? 500);
const LIMITES = { unXmlMs: 5_000, loteMs: 5 * 60_000, pdfMs: 60_000 }; // por lote de 500; se escala si el lote es otro

// ---------- XML de prueba ----------

const SELLO = "78sRebVjtTyeoXiz/ZAZb+Lt3BOGgkyvuxH9YEuD9sWaG6D1erUMrnPKzfI7mL09dfsTW38/MClExJf73r7llfsIPe/t6KoSO4OSQtJCMLOX1u9dpD92rkF3t0c9ZPyqXaG9aBaQZOMYNMDV6lS9G76tczYFDe1RV8mu5+bWSErx0H2TMzfZWGsJtWzoWUwGvC3RM/FjZuboqU0BwJOwDv4wdw4cSAkiCRaqkRHHbgQspvYdAz+UYaQO08E8SOw6uOnorpQGMv6un8VwRcRfT217fmix/PcILTqQ/wWDORZmDxZPswlG68njRrLBLOPAWLTrI/NwE3zSjEs1J3CPyQ==";
const EMISORES = [
  ["PDE150101XY2", "Papelería Demo SA de CV"],
  ["TDE180520QA7", "Telecomunicaciones Demo SA de CV"],
  ["GDE100315LM4", "Gasolinera Demo SA de CV"],
  ["SDE120808RT9", "Servicios Demo SC"],
  ["FDE090909ZZ1", "Ferretería Demo SA de CV"],
];
const PRODUCTOS = [
  ["14111507", "Papel para impresora"],
  ["44103103", "Tóner para impresora"],
  ["43211503", "Computadora portátil"],
  ["81112100", "Servicio de internet"],
  ["80131500", "Arrendamiento de oficina"],
];
const dinero = (centavos) => (centavos / 100).toFixed(2);
const dos = (n) => String(n).padStart(2, "0");

// Un CFDI 4.0 de ingreso con IVA al 16 %. i: número de archivo (da el UUID y varía los datos). conceptos: cuántos.
export function generarCfdi(i, conceptos) {
  const [rfc, nombre] = EMISORES[i % EMISORES.length];
  let subtotal = 0;
  let iva = 0;
  let nodos = "";
  for (let k = 0; k < conceptos; k++) {
    const [clave, descripcion] = PRODUCTOS[(i + k) % PRODUCTOS.length];
    const cantidad = 1 + ((i + k) % 5);
    const unitario = 10_000 + ((i * 37 + k * 101) % 90_000); // centavos
    const importe = cantidad * unitario;
    const impuesto = Math.round(importe * 0.16);
    subtotal += importe;
    iva += impuesto;
    nodos += `
    <cfdi:Concepto ClaveProdServ="${clave}" Cantidad="${cantidad}" ClaveUnidad="E48" Descripcion="${descripcion} ${k + 1}" ValorUnitario="${dinero(unitario)}" Importe="${dinero(importe)}" ObjetoImp="02">
      <cfdi:Impuestos>
        <cfdi:Traslados>
          <cfdi:Traslado Base="${dinero(importe)}" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.160000" Importe="${dinero(impuesto)}"/>
        </cfdi:Traslados>
      </cfdi:Impuestos>
    </cfdi:Concepto>`;
  }
  const fecha = `2026-${dos(1 + (i % 12))}-${dos(1 + (i % 28))}T${dos(8 + (i % 10))}:${dos(i % 60)}:00`;
  const uuid = `AA${String(i).padStart(6, "0")}-0000-4000-8000-${String(i).padStart(12, "0")}`;
  return `<?xml version="1.0" encoding="utf-8"?>
<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" Version="4.0" Sello="${SELLO}" NoCertificado="30001000000500003416" Certificado="JjsM0k1guZ7Mv4SBD7XtXMWxLSzdpBCrUPZN7ojgI8aUScfzqTzwxVpnXd8cg3Mth9ViVecLFQ2ebzz4Y7t/wc354JITnOeIBuL7q8cyvS0yLpZPqToQqOAVXmc6qWc3" Fecha="${fecha}" FormaPago="03" MetodoPago="PUE" SubTotal="${dinero(subtotal)}" Moneda="MXN" Total="${dinero(subtotal + iva)}" TipoDeComprobante="I" Exportacion="01" LugarExpedicion="64000">
  <cfdi:Emisor Rfc="${rfc}" Nombre="${nombre}" RegimenFiscal="601"/>
  <cfdi:Receptor Rfc="CEJ190312AB1" Nombre="Consultores Ejemplo SC" DomicilioFiscalReceptor="64000" RegimenFiscalReceptor="601" UsoCFDI="G03"/>
  <cfdi:Conceptos>${nodos}
  </cfdi:Conceptos>
  <cfdi:Impuestos TotalImpuestosTrasladados="${dinero(iva)}"/>
  <cfdi:Complemento>
    <tfd:TimbreFiscalDigital xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" Version="1.1" RfcProvCertif="SPR190613I52" SelloCFD="${SELLO}" NoCertificadoSAT="30001000000500003456" SelloSAT="${SELLO}" UUID="${uuid}" FechaTimbrado="${fecha}"/>
  </cfdi:Complemento>
</cfdi:Comprobante>
`;
}

// Mezcla parecida a la de un despacho: casi todos con 1 a 5 conceptos, uno de cada 10 con 20 y uno de cada 50 con 100.
const conceptosDe = (i) => (i % 50 === 49 ? 100 : i % 10 === 9 ? 20 : 1 + (i % 5));

// ---------- Medición ----------

const ms = (n) => (n < 10 ? n.toFixed(2) : n < 1000 ? n.toFixed(0) : (n / 1000).toFixed(2) + " s").replace(/(\d)$/, "$1 ms").replace(" s ms", " s");
const mediana = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const percentil = (xs, p) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * p))];
async function cronometrar(fn) {
  const t = performance.now();
  const valor = await fn();
  return { ms: performance.now() - t, valor };
}

const resultado = {
  fecha: new Date().toISOString(),
  equipo: {
    procesador: os.cpus()[0]?.model.trim(),
    nucleos_logicos: os.cpus().length,
    memoria_gb: Math.round(os.totalmem() / 2 ** 30),
    sistema: `${os.type()} ${os.release()} (${os.arch()})`,
    node: process.version,
  },
  lote: LOTE,
  mediciones: [],
};
function registrar(nombre, milisegundos, limiteMs, nota = "") {
  const cumple = limiteMs === undefined ? null : milisegundos <= limiteMs;
  resultado.mediciones.push({ nombre, ms: Math.round(milisegundos * 100) / 100, limite_ms: limiteMs ?? null, cumple, nota });
  const veredicto = cumple === null ? "" : cumple ? `  CUMPLE (límite ${ms(limiteMs)})` : `  NO CUMPLE (límite ${ms(limiteMs)})`;
  console.log(`  ${nombre.padEnd(62)} ${ms(milisegundos).padStart(10)}${veredicto}${nota ? `  [${nota}]` : ""}`);
}

console.log(`\nEquipo: ${resultado.equipo.procesador}, ${resultado.equipo.nucleos_logicos} núcleos lógicos, ${resultado.equipo.memoria_gb} GB, ${resultado.equipo.sistema}, Node ${resultado.equipo.node}`);

// 1) Los XML de prueba, en disco.
// --exportar=carpeta: solo deja ahí los XML de prueba (para subirlos a la aplicación desplegada) y termina.
if (typeof opcion("exportar") === "string") {
  const destino = opcion("exportar");
  mkdirSync(destino, { recursive: true });
  for (let i = 0; i < LOTE; i++) writeFileSync(join(destino, `cfdi-${String(i).padStart(5, "0")}.xml`), generarCfdi(i, conceptosDe(i)));
  console.log(`${LOTE} XML de prueba escritos en ${destino}`);
  process.exit(0);
}
const carpeta = mkdtempSync(join(os.tmpdir(), "cfdi-rendimiento-"));
let bytes = 0;
for (let i = 0; i < LOTE; i++) {
  const xml = generarCfdi(i, conceptosDe(i));
  bytes += Buffer.byteLength(xml);
  writeFileSync(join(carpeta, `cfdi-${String(i).padStart(5, "0")}.xml`), xml);
}
const rutas = readdirSync(carpeta).sort().map((f) => join(carpeta, f));
console.log(`Lote: ${LOTE} XML generados (${(bytes / 2 ** 20).toFixed(1)} MB en total, ${Math.round(bytes / LOTE / 1024)} KB en promedio)\n`);

try {
  // 2) Lo que exista al ejecutar: leerCfdi siempre; validación XSD si el archivo está y sus esquemas también.
  const importar = (ruta) => import(pathToFileURL(join(RAIZ, ruta)).href);
  const carga = await cronometrar(() => importar("src/lib/cfdi.ts"));
  const { leerCfdi } = carga.valor;
  let xsd = null;
  if (existsSync(join(RAIZ, "src/lib/validar-xsd.ts"))) {
    try {
      xsd = await importar("src/lib/validar-xsd.ts");
      if (typeof xsd.leerCfdiValidado !== "function" || typeof xsd.validarXsd !== "function") xsd = null;
    } catch (error) {
      console.log(`  (no se pudo cargar src/lib/validar-xsd.ts: ${String(error.message).slice(0, 120)})`);
    }
  }
  resultado.validacion_xsd = Boolean(xsd);
  console.log(xsd ? "Se mide: leerCfdi y la validación contra el esquema del SAT (leerCfdiValidado, validarXsd).\n" : "Se mide: leerCfdi. La validación contra el esquema del SAT (E1) todavía no está en src/lib/validar-xsd.ts.\n");

  const leerArchivo = (ruta) => readFileSync(ruta, "utf8");
  const comprobar = (leido, ruta) => {
    if (!leido || "error" in leido) throw new Error(`El XML de prueba ${ruta} no se leyó: ${leido?.error}`);
    if (leido.exclusion) throw new Error(`El XML de prueba ${ruta} quedó excluido: ${leido.exclusion}`);
  };

  console.log("Un XML (RNF-01: menos de 5 s)");
  // En frío: lo primero que hace el proceso, con la carga del lector incluida (peor caso tras un despliegue).
  const frio = await cronometrar(() => leerCfdi(leerArchivo(rutas[0])));
  comprobar(frio.valor, rutas[0]);
  registrar("leerCfdi, primer XML del proceso (carga del lector incluida)", carga.ms + frio.ms, LIMITES.unXmlMs);
  const tiempos = [];
  for (const ruta of rutas.slice(0, Math.min(200, LOTE))) {
    const r = await cronometrar(() => leerCfdi(leerArchivo(ruta)));
    comprobar(r.valor, ruta);
    tiempos.push(r.ms);
  }
  registrar("leerCfdi, un XML ya en marcha (mediana)", mediana(tiempos), LIMITES.unXmlMs);
  registrar("leerCfdi, un XML ya en marcha (el más lento de 200)", Math.max(...tiempos), LIMITES.unXmlMs);
  const grande = generarCfdi(999_999, 2000);
  const rGrande = await cronometrar(() => leerCfdi(grande));
  comprobar(rGrande.valor, "grande");
  registrar(`leerCfdi, un XML de 2,000 conceptos (${(Buffer.byteLength(grande) / 2 ** 20).toFixed(1)} MB)`, rGrande.ms, LIMITES.unXmlMs);
  if (xsd) {
    const primero = await cronometrar(() => xsd.leerCfdiValidado(leerArchivo(rutas[0])));
    comprobar(primero.valor, rutas[0]);
    registrar("con esquema del SAT, primer XML (carga de los XSD incluida)", primero.ms, LIMITES.unXmlMs);
    const conXsd = [];
    for (const ruta of rutas.slice(0, Math.min(20, LOTE))) {
      const r = await cronometrar(() => xsd.leerCfdiValidado(leerArchivo(ruta)));
      comprobar(r.valor, ruta);
      conXsd.push(r.ms);
    }
    registrar("con esquema del SAT, un XML ya en marcha (mediana de 20)", mediana(conXsd), LIMITES.unXmlMs);
    registrar("con esquema del SAT, un XML ya en marcha (el más lento de 20)", Math.max(...conXsd), LIMITES.unXmlMs);
    const rGrandeXsd = await cronometrar(() => xsd.leerCfdiValidado(grande));
    comprobar(rGrandeXsd.valor, "grande");
    registrar("con esquema del SAT, un XML de 2,000 conceptos", rGrandeXsd.ms, LIMITES.unXmlMs);
  }

  const limiteLote = (LIMITES.loteMs * LOTE) / 500;
  console.log(`\nLote de ${LOTE} XML (RNF-01: 500 en menos de 5 min)`);
  const lote = await cronometrar(() => {
    for (const ruta of rutas) comprobar(leerCfdi(leerArchivo(ruta)), ruta);
  });
  registrar(`leerCfdi, ${LOTE} XML leídos del disco uno tras otro`, lote.ms, limiteLote, `${ms(lote.ms / LOTE)} por XML`);
  if (xsd) {
    // Como lo hace una subida de varios archivos: todos se validan en una corrida y luego se leen.
    const junto = await cronometrar(async () => {
      const xmls = rutas.map(leerArchivo);
      const fallas = await xsd.validarXsd(xmls);
      fallas.forEach((falla, i) => {
        if (falla) throw new Error(`El XML de prueba ${rutas[i]} no cumple el esquema: ${falla.motivo}`);
      });
      xmls.forEach((xml, i) => comprobar(leerCfdi(xml), rutas[i]));
    });
    registrar(`con esquema del SAT, ${LOTE} XML validados en una corrida`, junto.ms, limiteLote, `${ms(junto.ms / LOTE)} por XML`);
    // Peor caso: cada archivo se valida por separado (los esquemas se compilan cada vez).
    const muestra = rutas.slice(0, Math.min(50, LOTE));
    const separado = await cronometrar(async () => {
      for (const ruta of muestra) comprobar(await xsd.leerCfdiValidado(leerArchivo(ruta)), ruta);
    });
    const estimado = (separado.ms / muestra.length) * LOTE;
    registrar(`con esquema del SAT, uno por uno (estimado para ${LOTE} con ${muestra.length} medidos)`, estimado, limiteLote, `${ms(separado.ms / muestra.length)} por XML`);
  }

  // 3) PDF con texto: el mismo motor y la misma llamada que src/lib/pdf.ts (leerTextoPdf). Ese archivo no se puede
  //    importar fuera de Next (usa "server-only" y el alias @/), así que aquí se mide el motor, no la función.
  if (opcion("pdf")) {
    console.log("\nPDF con texto (RNF-02: menos de 60 s)");
    const { PDFDocument, StandardFonts } = await import("pdf-lib");
    const pdf = await PDFDocument.create();
    const fuente = await pdf.embedFont(StandardFonts.Helvetica);
    for (let p = 0; p < 3; p++) {
      const pagina = pdf.addPage([612, 792]);
      for (let r = 0; r < 45; r++) {
        pagina.drawText(`Folio Fiscal: AA000001-0000-4000-8000-000000000001  Concepto ${p * 45 + r + 1}  Importe 1,234.56`, { x: 40, y: 760 - r * 16, size: 9, font: fuente });
      }
    }
    const bytesPdf = await pdf.save();
    const leerPdf = async () => {
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const doc = await pdfjs.getDocument({ data: new Uint8Array(bytesPdf), useWorkerFetch: false, verbosity: 0 }).promise;
      let letras = 0;
      for (let i = 1; i <= doc.numPages; i++) {
        const contenido = await (await doc.getPage(i)).getTextContent();
        for (const it of contenido.items) if ("str" in it) letras += it.str.length;
      }
      if (letras < 1000) throw new Error("El PDF de prueba no devolvió texto");
    };
    registrar("texto de un PDF de 3 páginas, primera vez (carga de pdfjs incluida)", (await cronometrar(leerPdf)).ms, LIMITES.pdfMs);
    registrar("texto de un PDF de 3 páginas, ya en marcha", (await cronometrar(leerPdf)).ms, LIMITES.pdfMs);
  }

  // 4) Escaneos (E5): OCR con la misma configuración que src/lib/ocr.ts sobre las imágenes de una carpeta.
  //    Sin imágenes reales no hay medición que valga: se deja lista para cuando exista el conjunto de escaneos (M3).
  const carpetaEscaneos = opcion("escaneos");
  if (typeof carpetaEscaneos === "string") {
    console.log("\nEscaneos con OCR (RNF-02: menos de 60 s por archivo)");
    const imagenes = readdirSync(carpetaEscaneos).filter((f) => [".png", ".jpg", ".jpeg"].includes(extname(f).toLowerCase()));
    if (imagenes.length === 0) console.log("  (la carpeta no tiene imágenes .png, .jpg ni .jpeg)");
    const { createWorker } = await import("tesseract.js");
    const idioma = join(RAIZ, "node_modules", "@tesseract.js-data", "spa", "4.0.0_best_int");
    const tiemposOcr = [];
    for (const imagen of imagenes) {
      const r = await cronometrar(async () => {
        const worker = await createWorker("spa", 1, { langPath: idioma, gzip: true, cacheMethod: "none" });
        try {
          return (await worker.recognize(readFileSync(join(carpetaEscaneos, imagen)))).data.text.length;
        } finally {
          await worker.terminate();
        }
      });
      tiemposOcr.push(r.ms);
      registrar(`OCR de ${imagen} (${r.valor} caracteres)`, r.ms, LIMITES.pdfMs);
    }
    if (tiemposOcr.length > 1) {
      registrar(`OCR, mediana de ${tiemposOcr.length} imágenes`, mediana(tiemposOcr), LIMITES.pdfMs);
      registrar(`OCR, percentil 95 de ${tiemposOcr.length} imágenes`, percentil(tiemposOcr, 0.95), LIMITES.pdfMs);
    }
  }

  // 5) Escaneos sintéticos (M3): la lectura real de la app (leerPaginasOcr de src/lib/leer-documento.ts) sobre las
  //    páginas con defectos que genera pruebas/precision/conjunto.mjs. Solo si esos archivos existen.
  if (opcion("sinteticos")) {
    console.log("\nEscaneos sintéticos con la lectura de la app (RNF-02: menos de 60 s por archivo)");
    if (!existsSync(join(RAIZ, "pruebas/precision/conjunto.mjs")) || !existsSync(join(RAIZ, "src/lib/leer-documento.ts"))) {
      console.log("  (todavía no existen pruebas/precision/conjunto.mjs o src/lib/leer-documento.ts)");
    } else {
      const { casosSinteticos } = await importar("pruebas/precision/conjunto.mjs");
      const { leerPaginasOcr } = await importar("src/lib/leer-documento.ts");
      const tiemposOcr = [];
      let masLento = "";
      for await (const caso of casosSinteticos({ semillas: [1] })) {
        const paginas = await caso.paginas(); // generar la imagen no cuenta: en la app ya llega como archivo
        const t = await cronometrar(() => leerPaginasOcr(paginas));
        if (t.ms >= Math.max(0, ...tiemposOcr)) masLento = `${caso.id}, ${paginas.length} pág.`;
        tiemposOcr.push(t.ms);
      }
      registrar(`OCR de la app, mediana de ${tiemposOcr.length} escaneos sintéticos`, mediana(tiemposOcr), LIMITES.pdfMs);
      registrar(`OCR de la app, percentil 95 de ${tiemposOcr.length}`, percentil(tiemposOcr, 0.95), LIMITES.pdfMs);
      registrar("OCR de la app, el más lento", Math.max(...tiemposOcr), LIMITES.pdfMs, masLento);
    }
  }
} finally {
  rmSync(carpeta, { recursive: true, force: true });
}

const incumplidas = resultado.mediciones.filter((m) => m.cumple === false);
console.log(incumplidas.length ? `\n${incumplidas.length} medición(es) fuera del límite.` : "\nTodas las mediciones con límite cumplen.");
if (opcion("guardar")) {
  const destino = join(RAIZ, "pruebas", "rendimiento", "resultados");
  mkdirSync(destino, { recursive: true });
  const archivo = join(destino, `lectura-${resultado.fecha.slice(0, 19).replace(/[:T]/g, "-")}.json`);
  writeFileSync(archivo, JSON.stringify(resultado, null, 2) + "\n");
  console.log(`Resultado guardado en ${archivo}`);
}
process.exitCode = incumplidas.length ? 1 : 0;
