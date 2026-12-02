// Texto de un PDF con texto seleccionable (E4). Dos lecturas:
// - leerTextoPdf: en el orden en que el PDF trae el texto (la que ya usaba el diseño original);
// - leerTextoPdfOrdenado: por posición en la página (de arriba abajo y de izquierda a derecha), con tabulador entre
//   columnas separadas. Es la que necesitan los diseños con tablas o dos columnas.
// Sin "server-only" para poder probarlo con node --test; solo se usa en el servidor (src/lib/pdf.ts).
import path from "node:path";

// Fuentes estándar de pdfjs: sin ellas, al convertir la página en imagen (E5) las letras Helvetica/Times salen mal.
const FUENTES = path.join(process.cwd(), "node_modules", "pdfjs-dist", "standard_fonts").split(path.sep).join("/") + "/";

export async function abrirPdf(bytes: Uint8Array) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // pdfjs transfiere el buffer que recibe y lo deja inutilizable: se pasa una copia para no romper el original.
  return pdfjs.getDocument({
    data: new Uint8Array(bytes), useWorkerFetch: false, standardFontDataUrl: FUENTES, verbosity: 0,
  }).promise;
}

export async function leerTextoPdf(bytes: Uint8Array): Promise<string> {
  const doc = await abrirPdf(bytes);
  let texto = "";
  for (let i = 1; i <= doc.numPages; i++) {
    const contenido = await (await doc.getPage(i)).getTextContent();
    let renglon = "";
    let y: number | null = null;
    for (const it of contenido.items) {
      if (!("str" in it)) continue;
      const alto = it.transform[5];
      if (y !== null && Math.abs(alto - y) > 2) {
        texto += renglon + "\n";
        renglon = "";
      }
      renglon += (renglon ? " " : "") + it.str;
      y = alto;
    }
    texto += renglon + "\n";
  }
  return texto;
}

type Trozo = { x: number; y: number; ancho: number; alto: number; texto: string };

export async function leerTextoPdfOrdenado(bytes: Uint8Array): Promise<string> {
  const doc = await abrirPdf(bytes);
  let texto = "";
  for (let i = 1; i <= doc.numPages; i++) {
    const contenido = await (await doc.getPage(i)).getTextContent();
    const trozos: Trozo[] = [];
    for (const it of contenido.items) {
      if (!("str" in it) || !it.str.trim()) continue;
      trozos.push({ x: it.transform[4], y: it.transform[5], ancho: it.width, alto: it.height || 10, texto: it.str });
    }
    // Renglones: trozos cuya línea base difiere menos de media altura de letra.
    trozos.sort((a, b) => b.y - a.y || a.x - b.x);
    const renglones: Trozo[][] = [];
    for (const t of trozos) {
      const ultimo = renglones[renglones.length - 1];
      if (ultimo && Math.abs(ultimo[0].y - t.y) <= Math.max(2, Math.min(ultimo[0].alto, t.alto) * 0.5)) ultimo.push(t);
      else renglones.push([t]);
    }
    for (const renglon of renglones) {
      renglon.sort((a, b) => a.x - b.x);
      let linea = "";
      let fin: number | null = null;
      for (const t of renglon) {
        if (fin !== null) {
          const letra = t.alto * 0.5;
          const hueco = t.x - fin;
          linea += hueco > letra * 2.5 ? "\t" : hueco > letra * 0.3 || !/\s$/.test(linea) && hueco > 0.5 ? " " : "";
        }
        linea += t.texto;
        fin = t.x + t.ancho;
      }
      texto += linea + "\n";
    }
    texto += "\n";
  }
  return texto;
}

// ¿El PDF trae texto, o es un escaneo (solo imágenes)? Menos de 40 letras o dígitos cuenta como escaneo (E5).
export function esTextoUtil(texto: string): boolean {
  return (texto.match(/[A-Za-z0-9]/g)?.length ?? 0) >= 40;
}
