// E5 (RF-14): OCR local de escaneos e imágenes. Convierte la página del PDF en imagen (pdfjs + @napi-rs/canvas),
// la prepara (src/lib/imagen.ts, E7) y la lee con tesseract.js (modelo en español incluido en el paquete).
// Los datos fiscales no salen del servidor (RNF). Sin "server-only" para poder probarlo con node --test y medir la
// precisión (pruebas/precision); solo se usa en el servidor, a través de src/lib/ocr.ts.
import path from "node:path";
import { createWorker, PSM, type Worker } from "tesseract.js";
import { aGrises, girarCuartos, reducir, type Gris } from "./imagen.ts";
import type { Palabra } from "./confianza.ts";
import { rfcConDigitoValido, repararRfc } from "./lectura-factura.ts";
import { abrirPdf } from "./pdf-texto.ts";

const CARPETA_IDIOMA = path.join(process.cwd(), "node_modules", "@tesseract.js-data", "spa", "4.0.0_best_int");

// Resolución a la que se convierte una página de PDF y lado mayor al que se llevan las fotos (carta a 200 ppp ≈ 2200).
export const PPP_PDF = 200;
const LADO_OBJETIVO = 2200;
const LADO_MAXIMO = 3000;
export const MAX_PAGINAS_OCR = 3;

async function lienzos() {
  return import("@napi-rs/canvas");
}

// Foto o imagen escaneada → grises. Las chicas se amplían (hasta el triple) y las muy grandes se reducen.
export async function imagenAGris(bytes: Uint8Array): Promise<{ gris: Gris; anchoOriginal: number; altoOriginal: number }> {
  const { createCanvas, loadImage } = await lienzos();
  const imagen = await loadImage(Buffer.from(bytes));
  const lado = Math.max(imagen.width, imagen.height);
  const escala = lado > LADO_MAXIMO ? LADO_MAXIMO / lado : lado < LADO_OBJETIVO ? Math.min(3, LADO_OBJETIVO / lado) : 1;
  const ancho = Math.round(imagen.width * escala), alto = Math.round(imagen.height * escala);
  const lienzo = createCanvas(ancho, alto);
  const ctx = lienzo.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, ancho, alto);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(imagen, 0, 0, ancho, alto);
  return { gris: aGrises(ctx.getImageData(0, 0, ancho, alto).data, ancho, alto), anchoOriginal: imagen.width, altoOriginal: imagen.height };
}

// Páginas de un PDF → grises (las primeras `maximo`). Sirve para PDF escaneados, que solo traen imágenes.
export async function paginasDePdf(bytes: Uint8Array, maximo = MAX_PAGINAS_OCR, ppp = PPP_PDF): Promise<Gris[]> {
  const { createCanvas } = await lienzos();
  const doc = await abrirPdf(bytes);
  const paginas: Gris[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, maximo); i++) {
    const pagina = await doc.getPage(i);
    let vista = pagina.getViewport({ scale: ppp / 72 });
    const lado = Math.max(vista.width, vista.height);
    if (lado > LADO_MAXIMO) vista = pagina.getViewport({ scale: (ppp / 72) * (LADO_MAXIMO / lado) });
    const ancho = Math.ceil(vista.width), alto = Math.ceil(vista.height);
    const lienzo = createCanvas(ancho, alto);
    const ctx = lienzo.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, ancho, alto);
    // pdfjs dibuja sobre el lienzo de @napi-rs/canvas (mismo contrato que el del navegador).
    await pagina.render({
      canvasContext: ctx as unknown as CanvasRenderingContext2D,
      canvas: lienzo as unknown as HTMLCanvasElement,
      viewport: vista,
    }).promise;
    paginas.push(aGrises(ctx.getImageData(0, 0, ancho, alto).data, ancho, alto));
  }
  return paginas;
}

type Lienzo = Awaited<ReturnType<typeof grisALienzo>>;

async function grisALienzo(g: Gris) {
  const { createCanvas } = await lienzos();
  const lienzo = createCanvas(g.ancho, g.alto);
  const ctx = lienzo.getContext("2d");
  const datos = ctx.createImageData(g.ancho, g.alto);
  for (let i = 0, j = 0; i < g.datos.length; i++, j += 4) {
    datos.data[j] = datos.data[j + 1] = datos.data[j + 2] = g.datos[i];
    datos.data[j + 3] = 255;
  }
  ctx.putImageData(datos, 0, 0);
  return lienzo;
}

export async function grisAPng(g: Gris): Promise<Buffer> {
  return (await grisALienzo(g)).toBuffer("image/png");
}

export type TextoOcr = { texto: string; palabras: Palabra[]; confianza: number };

type Caja = { x0: number; y0: number; x1: number; y1: number };
type PalabraConCaja = Palabra & { caja: Caja };

// Recorte de una palabra de la página, con margen (en altos de letra) y ampliado `escala` veces.
async function recortar(pagina: Lienzo, caja: Caja, margen: number, escala: number): Promise<Buffer> {
  const { createCanvas } = await lienzos();
  const m = Math.round((caja.y1 - caja.y0) * margen);
  const x = Math.max(0, caja.x0 - m), y = Math.max(0, caja.y0 - m);
  const ancho = Math.min(pagina.width, caja.x1 + m) - x, alto = Math.min(pagina.height, caja.y1 + m) - y;
  const lienzo = createCanvas(Math.max(1, Math.round(ancho * escala)), Math.max(1, Math.round(alto * escala)));
  const ctx = lienzo.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(pagina, x, y, ancho, alto, 0, 0, lienzo.width, lienzo.height);
  return lienzo.toBuffer("image/png");
}

const TAB = String.fromCharCode(9);
const SALTO = String.fromCharCode(10);
// Modo de página de tesseract: texto disperso (no supone párrafos; va mejor con facturas).
// OCR_MODO_PAGINA lo cambia para medir (pruebas/precision).
const MODO_PAGINA = (process.env.OCR_MODO_PAGINA as PSM | undefined) ?? PSM.SPARSE_TEXT;

// Texto por posición: tesseract separa en bloques las columnas de una factura (rótulos por un lado, valores por
// otro), así que los renglones se rearman con la caja de cada palabra: misma altura = mismo renglón, de izquierda
// a derecha, con tabulador donde hay un hueco de columna. Igual que leerTextoPdfOrdenado con un PDF.
export function textoPorPosicion(cajas: { texto: string; caja: Caja }[]): string {
  const palabras = cajas
    .map((c) => ({ ...c, centro: (c.caja.y0 + c.caja.y1) / 2, alto: Math.max(1, c.caja.y1 - c.caja.y0) }))
    .sort((a, b) => a.centro - b.centro);
  const renglones: (typeof palabras)[] = [];
  for (const p of palabras) {
    const ultimo = renglones[renglones.length - 1];
    const centro = ultimo ? ultimo.reduce((s, x) => s + x.centro, 0) / ultimo.length : 0;
    const alto = ultimo ? ultimo.reduce((s, x) => s + x.alto, 0) / ultimo.length : 0;
    if (ultimo && Math.abs(p.centro - centro) <= Math.min(alto, p.alto) * 0.6) ultimo.push(p);
    else renglones.push([p]);
  }
  return renglones.map((r) => {
    r.sort((a, b) => a.caja.x0 - b.caja.x0);
    let linea = "";
    r.forEach((p, i) => {
      if (i > 0) linea += p.caja.x0 - r[i - 1].caja.x1 > Math.min(p.alto, r[i - 1].alto) * 1.6 ? TAB : " ";
      linea += p.texto;
    });
    return linea;
  }).join(SALTO) + SALTO;
}

// Datos que el modelo en español lee mal por mezclar letras y números (tiende a "leer palabras"): se vuelven a leer
// solos, con los caracteres posibles limitados y varios recortes distintos de la misma palabra (margen, ampliación,
// modo). Solo cuentan las relecturas con la forma esperada. Con caracteres limitados tesseract no da confianza
// (devuelve 0), así que la confianza sale de cuántas relecturas coinciden.
type Recorte = { margen: number; escala: number; modo: PSM };
type Relectura = {
  es: (t: string) => boolean;
  bueno: (t: string) => boolean;
  arreglar: (t: string) => string;
  caracteres: string;
  recortes: Recorte[];
  // Confianza de un dato releído (el UUID no la usa: la suya sale de la votación).
  confianza: number;
};
const RECORTES_BASICOS: Recorte[] = [
  { margen: 1, escala: 1, modo: PSM.SINGLE_LINE },
  { margen: 0.4, escala: 1, modo: PSM.SINGLE_LINE },
];
const UUID_OK = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/;
const RELECTURA_UUID: Relectura = {
  // Folio fiscal: 8-4-4-4-12 en hexadecimal. No tiene dígito verificador: se decide por votación entre relecturas.
  es: (t) => t.replace(/[^0-9A-Za-z]/g, "").length >= 26 && (t.match(/[-–—_~.]/g)?.length ?? 0) >= 2,
  bueno: (t) => UUID_OK.test(t),
  arreglar: (t) => t.toUpperCase(),
  caracteres: "0123456789ABCDEF-",
  recortes: [
    ...RECORTES_BASICOS,
    { margen: 0.6, escala: 2, modo: PSM.SINGLE_WORD },
    { margen: 0.8, escala: 1.5, modo: PSM.SINGLE_LINE },
    { margen: 0.6, escala: 2, modo: PSM.SINGLE_LINE },
  ],
  confianza: 0,
};
const RELECTURAS: Relectura[] = [
  RELECTURA_UUID,
  {
    // RFC: 12 o 13 caracteres; la relectura solo cuenta si el dígito verificador coincide. Aun así queda marcada
    // para revisión (confianza 65): el dígito deja pasar uno de cada once errores (medido en pruebas/precision).
    es: (t) => /^[A-ZÑ&0-9?€$¢£§()[\]{}|!.,:;'"*-]{11,16}$/i.test(t) && (t.match(/\d/g)?.length ?? 0) >= 5
      && (t.match(/[A-Za-zÑñ&]/g)?.length ?? 0) >= 3 && !/^[\d.,$-]+$/.test(t),
    bueno: (t) => /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(t) && rfcConDigitoValido(t),
    arreglar: (t) => repararRfc(t) ?? t,
    caracteres: "ABCDEFGHIJKLMNÑOPQRSTUVWXYZ&0123456789",
    recortes: RECORTES_BASICOS,
    confianza: 65,
  },
  {
    // Importes: 1,234.56. Se comprueban después con la suma de subtotal e impuestos (src/lib/confianza.ts).
    es: (t) => /^\$?[\d.,]{4,}$/.test(t),
    bueno: (t) => /^\$?(\d{1,3}(,\d{3})+|\d+)\.\d{2}$/.test(t),
    arreglar: (t) => t,
    caracteres: "0123456789.,$",
    recortes: RECORTES_BASICOS,
    confianza: 75,
  },
];
const MAX_RELECTURAS = 14;
const CONFIANZA_SIN_RELEER = 90;

// Votación carácter por carácter entre lecturas del mismo largo. Devuelve el texto ganador y cuántas coinciden con él.
export function votar(lecturas: string[]): { texto: string; iguales: number } {
  let texto = "";
  for (let i = 0; i < lecturas[0].length; i++) {
    const cuenta = new Map<string, number>();
    for (const l of lecturas) cuenta.set(l[i], (cuenta.get(l[i]) ?? 0) + 1);
    texto += [...cuenta].sort((a, b) => b[1] - a[1])[0][0];
  }
  return { texto, iguales: lecturas.filter((l) => l === texto).length };
}

// Confianza del UUID según la votación: alta solo si al menos cuatro lecturas coinciden por completo y ninguna
// discrepa (con tres iguales, o con una discrepante, el conjunto sintético dio UUID mal leídos).
export function confianzaDeVoto(lecturas: number, iguales: number): number {
  if (lecturas >= 4 && iguales === lecturas) return 93;
  if (lecturas >= 3 && iguales >= lecturas - 1) return 78;
  if (iguales >= 2) return 70;
  return 55;
}

// T23: con esta confianza media la página ya está al derecho; para girarla, la otra posición debe ganar por este margen.
const CONFIANZA_AL_DERECHO = 70;
const VENTAJA_PARA_GIRAR = 12;
export const CONFIANZA_MINIMA_PAGINA = 35;

// Un motor de OCR abierto para leer varias imágenes seguidas. Hay que cerrarlo al terminar.
export async function abrirMotor() {
  const worker: Worker = await createWorker("spa", 1, { langPath: CARPETA_IDIOMA, gzip: true, cacheMethod: "none" });

  async function leerPagina(png: Buffer): Promise<{ cajas: PalabraConCaja[]; confianza: number }> {
    await worker.setParameters({ tessedit_pageseg_mode: MODO_PAGINA, tessedit_char_whitelist: "" });
    const { data } = await worker.recognize(png, {}, { text: true, blocks: true });
    const cajas: PalabraConCaja[] = (data.blocks ?? []).flatMap((b) =>
      b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words.map((w) => ({ texto: w.text, confianza: w.confidence, caja: w.bbox })))))
      .filter((c) => c.texto.trim());
    return { cajas, confianza: data.confidence };
  }

  async function releer(pagina: Lienzo, c: PalabraConCaja, tipo: Relectura, r: Recorte): Promise<string> {
    await worker.setParameters({ tessedit_pageseg_mode: r.modo, tessedit_char_whitelist: tipo.caracteres });
    const { data } = await worker.recognize(await recortar(pagina, c.caja, r.margen, r.escala), {}, { text: true });
    return tipo.arreglar(data.text.replace(/\s/g, ""));
  }

  return {
    // Lee una imagen ya preparada: la página completa y, después, la relectura de UUID, RFC e importes dudosos.
    async leer(g: Gris): Promise<TextoOcr> {
      const pagina = await grisALienzo(g);
      const { cajas, confianza } = await leerPagina(pagina.toBuffer("image/png"));
      let relecturas = 0;
      for (const c of cajas) {
        const tipo = RELECTURAS.find((r) => r.es(c.texto));
        if (!tipo) continue;
        const actual = tipo.arreglar(c.texto);
        if (c.caja.x1 - c.caja.x0 < 4 || c.caja.y1 - c.caja.y0 < 4) continue;

        if (tipo === RELECTURA_UUID) {
          // UUID: siempre se relee con todos los recortes y se vota (la lectura de la página también vota).
          const lecturas = tipo.bueno(actual) ? [actual] : [];
          for (const r of tipo.recortes) {
            const t = await releer(pagina, c, tipo, r);
            if (tipo.bueno(t)) lecturas.push(t);
          }
          if (lecturas.length === 0) continue;
          const voto = votar(lecturas);
          c.texto = voto.texto;
          c.confianza = confianzaDeVoto(lecturas.length, voto.iguales);
          continue;
        }

        if (tipo.bueno(actual) && c.confianza >= CONFIANZA_SIN_RELEER) continue;
        if (relecturas++ >= MAX_RELECTURAS) continue;
        let nueva = "";
        for (const r of tipo.recortes) {
          nueva = await releer(pagina, c, tipo, r);
          if (tipo.bueno(nueva)) break;
        }
        if (!tipo.bueno(nueva)) continue;
        // Si las dos lecturas tienen buena forma y no coinciden, se queda la primera salvo que fuera dudosa.
        if (tipo.bueno(actual) && actual !== nueva && c.confianza >= 80) continue;
        c.confianza = tipo.bueno(actual) && actual === nueva ? Math.max(c.confianza, tipo.confianza) : tipo.confianza;
        c.texto = nueva;
      }
      return { texto: textoPorPosicion(cajas), palabras: cajas.map(({ texto, confianza: n }) => ({ texto, confianza: n })), confianza };
    },
    // T23 (RF-16): fotos de lado o de cabeza. Se lee una versión reducida; si al derecho se entiende mal, se prueban
    // las otras tres posiciones y gana la de mayor confianza media, siempre que supere claramente a la original.
    async orientar(g: Gris): Promise<{ imagen: Gris; cuartos: number; confianza: number }> {
      const chica = reducir(g, Math.max(1, Math.ceil(Math.max(g.ancho, g.alto) / 1600)));
      const medir = async (veces: number) => (await leerPagina(await grisAPng(girarCuartos(chica, veces)))).confianza;
      const derecha = await medir(0);
      let mejor = { cuartos: 0, confianza: derecha };
      if (derecha < CONFIANZA_AL_DERECHO) {
        for (const cuartos of [1, 2, 3]) {
          const confianza = await medir(cuartos);
          if (confianza > mejor.confianza && confianza > derecha + VENTAJA_PARA_GIRAR) mejor = { cuartos, confianza };
        }
      }
      return { imagen: girarCuartos(g, mejor.cuartos), ...mejor };
    },
    cerrar: () => worker.terminate(),
  };
}
