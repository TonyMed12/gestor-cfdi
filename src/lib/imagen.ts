// E7 (RF-16): preparación de la imagen antes del OCR y medida de su calidad.
// Trabaja sobre la imagen en escala de grises (un byte por punto: 0 negro, 255 blanco). Sin dependencias, para
// probarlo solo (pruebas/imagen.test.mjs). Decodificar y codificar imágenes es cosa de src/lib/ocr-motor.ts.

export type Gris = { ancho: number; alto: number; datos: Uint8Array };

// De RGBA a gris (luminancia). Lo transparente cuenta como papel blanco.
export function aGrises(rgba: Uint8Array | Uint8ClampedArray, ancho: number, alto: number): Gris {
  const datos = new Uint8Array(ancho * alto);
  for (let i = 0, j = 0; i < datos.length; i++, j += 4) {
    const a = rgba[j + 3] / 255;
    const luz = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2];
    datos[i] = Math.round(luz * a + 255 * (1 - a));
  }
  return { ancho, alto, datos };
}

function histograma(g: Gris): Uint32Array {
  const h = new Uint32Array(256);
  for (let i = 0; i < g.datos.length; i++) h[g.datos[i]]++;
  return h;
}

function percentil(h: Uint32Array, total: number, p: number): number {
  let acumulado = 0;
  for (let v = 0; v < 256; v++) {
    acumulado += h[v];
    if (acumulado >= total * p) return v;
  }
  return 255;
}

// Contraste: lleva el 2 % más oscuro a negro y el 2 % más claro a blanco.
export function estirarContraste(g: Gris): Gris {
  const h = histograma(g);
  const bajo = percentil(h, g.datos.length, 0.02);
  const alto = percentil(h, g.datos.length, 0.98);
  if (alto - bajo < 8) return g;
  const datos = new Uint8Array(g.datos.length);
  const escala = 255 / (alto - bajo);
  for (let i = 0; i < datos.length; i++) {
    const v = (g.datos[i] - bajo) * escala;
    datos[i] = v < 0 ? 0 : v > 255 ? 255 : v;
  }
  return { ...g, datos };
}

// Umbral de Otsu: el que mejor separa tinta y papel.
export function umbralOtsu(g: Gris): number {
  const h = histograma(g);
  const total = g.datos.length;
  let suma = 0;
  for (let v = 0; v < 256; v++) suma += v * h[v];
  let sumaFondo = 0, pesoFondo = 0, mejor = 0, umbral = 127;
  for (let v = 0; v < 256; v++) {
    pesoFondo += h[v];
    if (pesoFondo === 0) continue;
    const pesoFrente = total - pesoFondo;
    if (pesoFrente === 0) break;
    sumaFondo += v * h[v];
    const diferencia = sumaFondo / pesoFondo - (suma - sumaFondo) / pesoFrente;
    const varianza = pesoFondo * pesoFrente * diferencia * diferencia;
    if (varianza > mejor) {
      mejor = varianza;
      umbral = v;
    }
  }
  // +1: la tinta es "menor que el umbral" (también en una imagen ya binaria, donde la tinta vale 0).
  return umbral + 1;
}

// Binarización adaptativa (Bradley): cada punto se compara con la media de su vecindad, así una sombra o una foto
// con luz dispareja no deja media página en negro.
export function binarizar(g: Gris, sensibilidad = 0.15): Gris {
  const { ancho, alto, datos } = g;
  const integral = new Float64Array((ancho + 1) * (alto + 1));
  for (let y = 0; y < alto; y++) {
    let fila = 0;
    for (let x = 0; x < ancho; x++) {
      fila += datos[y * ancho + x];
      integral[(y + 1) * (ancho + 1) + x + 1] = integral[y * (ancho + 1) + x + 1] + fila;
    }
  }
  const radio = Math.max(8, Math.round(Math.max(ancho, alto) / 48));
  const salida = new Uint8Array(datos.length);
  for (let y = 0; y < alto; y++) {
    const y0 = Math.max(0, y - radio), y1 = Math.min(alto, y + radio + 1);
    for (let x = 0; x < ancho; x++) {
      const x0 = Math.max(0, x - radio), x1 = Math.min(ancho, x + radio + 1);
      const suma = integral[y1 * (ancho + 1) + x1] - integral[y0 * (ancho + 1) + x1]
        - integral[y1 * (ancho + 1) + x0] + integral[y0 * (ancho + 1) + x0];
      const media = suma / ((y1 - y0) * (x1 - x0));
      salida[y * ancho + x] = datos[y * ancho + x] < media * (1 - sensibilidad) ? 0 : 255;
    }
  }
  return { ancho, alto, datos: salida };
}

// Reduce la imagen promediando bloques (para medir rápido).
export function reducir(g: Gris, factor: number): Gris {
  if (factor <= 1) return g;
  const ancho = Math.floor(g.ancho / factor), alto = Math.floor(g.alto / factor);
  const datos = new Uint8Array(ancho * alto);
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      let suma = 0;
      for (let dy = 0; dy < factor; dy++) {
        for (let dx = 0; dx < factor; dx++) suma += g.datos[(y * factor + dy) * g.ancho + x * factor + dx];
      }
      datos[y * ancho + x] = suma / (factor * factor);
    }
  }
  return { ancho, alto, datos };
}

// Inclinación del texto en grados (positivo: girado en el sentido del reloj), entre -`maximo` y `maximo`.
// Prueba ángulos y se queda con el que deja los renglones más marcados (perfil de proyección).
export function estimarInclinacion(g: Gris, maximo = 15): number {
  const chica = reducir(g, Math.max(1, Math.floor(Math.max(g.ancho, g.alto) / 700)));
  const umbral = umbralOtsu(chica);
  const xs: number[] = [], ys: number[] = [];
  for (let y = 0; y < chica.alto; y++) {
    for (let x = 0; x < chica.ancho; x++) {
      if (chica.datos[y * chica.ancho + x] < umbral) {
        xs.push(x);
        ys.push(y);
      }
    }
  }
  if (xs.length < 50) return 0;
  const filas = chica.alto + chica.ancho;
  const nitidezDe = (grados: number) => {
    const rad = (grados * Math.PI) / 180, seno = Math.sin(rad), coseno = Math.cos(rad);
    const perfil = new Uint32Array(filas * 2);
    for (let i = 0; i < xs.length; i++) perfil[Math.round(ys[i] * coseno - xs[i] * seno) + filas]++;
    let suma = 0;
    for (let i = 0; i < perfil.length; i++) suma += perfil[i] * perfil[i];
    return suma;
  };
  let mejor = 0, valor = -1;
  for (let a = -maximo; a <= maximo; a += 0.5) {
    const v = nitidezDe(a);
    if (v > valor) {
      valor = v;
      mejor = a;
    }
  }
  for (let a = mejor - 0.4; a <= mejor + 0.4; a += 0.1) {
    const v = nitidezDe(a);
    if (v > valor) {
      valor = v;
      mejor = a;
    }
  }
  return Math.round(mejor * 10) / 10;
}

// T23: gira en cuartos de vuelta exactos (1 = 90° en el sentido del reloj), sin perder puntos ni recortar.
export function girarCuartos(g: Gris, veces: number): Gris {
  const n = ((veces % 4) + 4) % 4;
  if (n === 0) return g;
  const { ancho, alto, datos } = g;
  const an = n === 2 ? ancho : alto, al = n === 2 ? alto : ancho;
  const salida = new Uint8Array(datos.length);
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const nx = n === 1 ? alto - 1 - y : n === 2 ? ancho - 1 - x : y;
      const ny = n === 1 ? x : n === 2 ? alto - 1 - y : ancho - 1 - x;
      salida[ny * an + nx] = datos[y * ancho + x];
    }
  }
  return { ancho: an, alto: al, datos: salida };
}

// Gira la imagen `grados` (positivo: en el sentido del reloj) alrededor del centro; lo que queda fuera es papel blanco.
export function girar(g: Gris, grados: number): Gris {
  if (Math.abs(grados) < 0.05) return g;
  const { ancho, alto, datos } = g;
  const rad = (grados * Math.PI) / 180, seno = Math.sin(rad), coseno = Math.cos(rad);
  const cx = ancho / 2, cy = alto / 2;
  const salida = new Uint8Array(datos.length);
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      // punto de origen (giro inverso)
      const ox = (x - cx) * coseno + (y - cy) * seno + cx;
      const oy = -(x - cx) * seno + (y - cy) * coseno + cy;
      const x0 = Math.floor(ox), y0 = Math.floor(oy);
      if (x0 < 0 || y0 < 0 || x0 >= ancho - 1 || y0 >= alto - 1) {
        salida[y * ancho + x] = 255;
        continue;
      }
      const fx = ox - x0, fy = oy - y0, i = y0 * ancho + x0;
      salida[y * ancho + x] =
        (datos[i] * (1 - fx) + datos[i + 1] * fx) * (1 - fy) + (datos[i + ancho] * (1 - fx) + datos[i + ancho + 1] * fx) * fy;
    }
  }
  return { ancho, alto, datos: salida };
}

export type Calidad = {
  ancho: number;
  alto: number;
  brillo: number;      // media, 0 (negro) a 255 (blanco)
  contraste: number;   // distancia entre lo oscuro (5 %) y lo claro (95 %)
  nitidez: number;     // 0 a 1: qué tan bruscos son los bordes de las letras
  tinta: number;       // fracción de la página con tinta
  altoLetra: number;   // alto aproximado de un renglón de texto, en puntos de la imagen (0: no se pudo medir)
  suficiente: boolean;
  motivos: string[];   // por qué no alcanza: "imagen borrosa", "muy oscura", "resolución baja"...
};

// Límites de calidad (ajustados con el conjunto sintético de pruebas/precision; revisar con escaneos reales, M3).
export const LIMITES = { brilloMinimo: 80, contrasteMinimo: 60, nitidezMinima: 0.22, ladoMinimo: 900, letraMinima: 11, tintaMinima: 0.002 };

// Ruido del papel: diferencia típica (mediana) entre un punto y la media de sus cuatro vecinos. Las letras ocupan
// poca página, así que la mediana refleja el fondo.
export function medirRuido(g: Gris): number {
  const { ancho, alto, datos } = g;
  const cuenta = new Uint32Array(256);
  let n = 0;
  for (let y = 1; y < alto - 1; y += 3) {
    for (let x = 1; x < ancho - 1; x += 3) {
      const i = y * ancho + x;
      cuenta[Math.abs(datos[i] - ((datos[i - 1] + datos[i + 1] + datos[i - ancho] + datos[i + ancho]) >> 2))]++;
      n++;
    }
  }
  return percentil(cuenta, n, 0.5);
}

// Suaviza con la media de 3 × 3 (quita ruido de grano antes del OCR).
export function suavizar(g: Gris): Gris {
  const { ancho, alto, datos } = g;
  const salida = new Uint8Array(datos);
  for (let y = 1; y < alto - 1; y++) {
    for (let x = 1; x < ancho - 1; x++) {
      const i = y * ancho + x;
      salida[i] = (datos[i - ancho - 1] + datos[i - ancho] + datos[i - ancho + 1] + datos[i - 1] + datos[i] + datos[i + 1]
        + datos[i + ancho - 1] + datos[i + ancho] + datos[i + ancho + 1]) / 9;
    }
  }
  return { ancho, alto, datos: salida };
}

// Mide la calidad de la imagen original (antes de mejorarla). `binaria`: la misma página ya binarizada y enderezada.
export function medirCalidad(g: Gris, binaria?: Gris): Calidad {
  const h = histograma(g);
  const total = g.datos.length;
  let suma = 0;
  for (let v = 0; v < 256; v++) suma += v * h[v];
  const brillo = suma / total;
  const oscuro = percentil(h, total, 0.05), claro = percentil(h, total, 0.95);
  // El texto ocupa poca página: el contraste se mide entre lo más oscuro (1 %) y el papel.
  const contraste = Math.max(claro - oscuro, claro - percentil(h, total, 0.01));

  // Nitidez: en los bordes más marcados, el salto entre puntos vecinos frente al contraste total.
  const { ancho, alto, datos } = g;
  const saltos = new Uint32Array(256);
  let bordes = 0;
  for (let y = 1; y < alto - 1; y += 2) {
    for (let x = 1; x < ancho - 1; x += 2) {
      const i = y * ancho + x;
      const salto = Math.max(Math.abs(datos[i + 1] - datos[i - 1]), Math.abs(datos[i + ancho] - datos[i - ancho])) >> 1;
      saltos[salto]++;
      bordes++;
    }
  }
  // media del 1 % de saltos más fuertes
  let faltan = Math.max(1, Math.round(bordes * 0.01)), acumulado = 0, cuenta = 0;
  for (let v = 255; v >= 0 && faltan > 0; v--) {
    const toma = Math.min(faltan, saltos[v]);
    acumulado += toma * v;
    cuenta += toma;
    faltan -= toma;
  }
  const nitidez = contraste > 0 ? Math.min(1, (acumulado / Math.max(1, cuenta)) / contraste) : 0;

  // Tinta y alto de renglón, con la página binarizada (y enderezada, si se pasa): así una sombra no cuenta como tinta.
  const tintas = (binaria ?? binarizar(g)).datos;
  let tinta = 0;
  const porFila = new Uint32Array(alto);
  for (let y = 0; y < alto; y++) {
    let n = 0;
    for (let x = 0; x < ancho; x++) if (tintas[y * ancho + x] === 0) n++;
    porFila[y] = n;
    tinta += n;
  }
  const tramos: number[] = [];
  let inicio = -1;
  for (let y = 0; y <= alto; y++) {
    const conTinta = y < alto && porFila[y] > ancho * 0.004;
    if (conTinta && inicio < 0) inicio = y;
    if (!conTinta && inicio >= 0) {
      tramos.push(y - inicio);
      inicio = -1;
    }
  }
  tramos.sort((a, b) => a - b);
  const utiles = tramos.filter((t) => t >= 3 && t < alto / 8);
  const altoLetra = utiles.length >= 3 ? utiles[Math.floor(utiles.length / 2)] : 0;

  const motivos: string[] = [];
  const fraccionTinta = tinta / total;
  if (brillo < LIMITES.brilloMinimo) motivos.push("muy oscura");
  if (contraste < LIMITES.contrasteMinimo) motivos.push(brillo > 170 ? "muy clara o deslavada" : "poco contraste");
  if (fraccionTinta < LIMITES.tintaMinima || fraccionTinta > 0.6) {
    if (!motivos.length) motivos.push("no se distingue texto");
  } else {
    if (nitidez < LIMITES.nitidezMinima) motivos.push("imagen borrosa");
    if (Math.max(ancho, alto) < LIMITES.ladoMinimo || (altoLetra > 0 && altoLetra < LIMITES.letraMinima)) motivos.push("resolución baja");
  }
  return {
    ancho, alto, brillo: Math.round(brillo), contraste, nitidez: Math.round(nitidez * 100) / 100,
    tinta: Math.round(fraccionTinta * 1000) / 1000, altoLetra, suficiente: motivos.length === 0, motivos,
  };
}

export type Preparada = { imagen: Gris; binaria: Gris; inclinacion: number; calidad: Calidad };

// Prepara la imagen para el OCR: mide la calidad, estira el contraste, endereza y binariza.
// `imagen` (grises enderezados) es la que se lee primero; `binaria` es el segundo intento (sombras, luz dispareja).
export function prepararImagen(original: Gris): Preparada {
  // 1) Ruido de grano: se suaviza (dos veces si es mucho) antes de todo lo demás.
  const ruido = medirRuido(original);
  let limpia = original;
  if (ruido >= RUIDO_ALTO) limpia = suavizar(limpia);
  if (ruido >= RUIDO_ALTO * 3) limpia = suavizar(limpia);
  // 2) Contraste, 3) inclinación (medida sobre la página binarizada: una sombra no la confunde) y 4) enderezado.
  const contrastada = estirarContraste(limpia);
  const inclinacion = estimarInclinacion(binarizar(contrastada));
  const imagen = girar(contrastada, -inclinacion);
  // 5) Binarización adaptativa, para el segundo intento de lectura.
  const binaria = binarizar(imagen);
  return { imagen, binaria, inclinacion, calidad: medirCalidad(girar(original, -inclinacion), binaria) };
}

// Ruido (medirRuido) a partir del cual se suaviza la imagen.
export const RUIDO_ALTO = 5;

// "La imagen no alcanza para leerse: imagen borrosa y resolución baja."
export function avisoCalidad(calidad: Calidad): string | null {
  if (calidad.suficiente) return null;
  const m = calidad.motivos;
  const lista = m.length === 1 ? m[0] : `${m.slice(0, -1).join(", ")} y ${m[m.length - 1]}`;
  return `La calidad de la imagen no alcanza para leerla bien: ${lista}.`;
}
