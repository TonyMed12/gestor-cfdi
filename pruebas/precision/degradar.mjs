// M3: defectos de escaneo simulados sobre una imagen en grises ({ ancho, alto, datos }): giro, ruido, desenfoque,
// oscurecer, deslavar, sombra y baja resolución. Todo con semilla, para que el conjunto sintético sea siempre igual.
import { girar } from "../../src/lib/imagen.ts";
import { azar } from "../pdf-sinteticos/generar.mjs";

const limitar = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

export function ruido(g, fuerza, semilla = 1) {
  const r = azar(semilla);
  const datos = new Uint8Array(g.datos.length);
  for (let i = 0; i < datos.length; i++) {
    // suma de tres uniformes: parecido a ruido gaussiano
    datos[i] = limitar(g.datos[i] + (r() + r() + r() - 1.5) * fuerza * 2);
  }
  return { ...g, datos };
}

// Desenfoque de caja de radio `radio`, dos pasadas (se parece a un desenfoque gaussiano).
export function desenfocar(g, radio) {
  let actual = g;
  for (let pasada = 0; pasada < 2; pasada++) {
    const { ancho, alto } = actual;
    const horizontal = new Uint8Array(ancho * alto);
    for (let y = 0; y < alto; y++) {
      let suma = 0;
      for (let x = -radio; x <= radio; x++) suma += actual.datos[y * ancho + Math.min(ancho - 1, Math.max(0, x))];
      for (let x = 0; x < ancho; x++) {
        horizontal[y * ancho + x] = suma / (2 * radio + 1);
        suma += actual.datos[y * ancho + Math.min(ancho - 1, x + radio + 1)] - actual.datos[y * ancho + Math.max(0, x - radio)];
      }
    }
    const vertical = new Uint8Array(ancho * alto);
    for (let x = 0; x < ancho; x++) {
      let suma = 0;
      for (let y = -radio; y <= radio; y++) suma += horizontal[Math.min(alto - 1, Math.max(0, y)) * ancho + x];
      for (let y = 0; y < alto; y++) {
        vertical[y * ancho + x] = suma / (2 * radio + 1);
        suma += horizontal[Math.min(alto - 1, y + radio + 1) * ancho + x] - horizontal[Math.max(0, y - radio) * ancho + x];
      }
    }
    actual = { ancho, alto, datos: vertical };
  }
  return actual;
}

// v → v * ganancia + desplazamiento (oscurecer: 0.35, 0; deslavar: 0.25, 190).
export function niveles(g, ganancia, desplazamiento) {
  const datos = new Uint8Array(g.datos.length);
  for (let i = 0; i < datos.length; i++) datos[i] = limitar(g.datos[i] * ganancia + desplazamiento);
  return { ...g, datos };
}

// Sombra: la página se oscurece hacia la derecha y abajo, como una foto con mala luz.
export function sombra(g, fuerza = 0.55) {
  const datos = new Uint8Array(g.datos.length);
  for (let y = 0; y < g.alto; y++) {
    for (let x = 0; x < g.ancho; x++) {
      const f = 1 - fuerza * ((x / g.ancho) * 0.7 + (y / g.alto) * 0.3);
      datos[y * g.ancho + x] = g.datos[y * g.ancho + x] * f;
    }
  }
  return { ...g, datos };
}

// Reduce a 1/factor del tamaño (escaneo de baja resolución).
export function achicar(g, factor) {
  const ancho = Math.floor(g.ancho / factor), alto = Math.floor(g.alto / factor);
  const datos = new Uint8Array(ancho * alto);
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const x0 = Math.floor(x * factor), y0 = Math.floor(y * factor), x1 = Math.max(x0 + 1, Math.floor((x + 1) * factor)), y1 = Math.max(y0 + 1, Math.floor((y + 1) * factor));
      let suma = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) suma += g.datos[yy * g.ancho + xx];
      datos[y * ancho + x] = suma / ((y1 - y0) * (x1 - x0));
    }
  }
  return { ancho, alto, datos };
}

// Defectos del conjunto sintético. `legible`: si se espera que UUID, RFC y total se lean.
export const DEFECTOS = [
  { nombre: "limpio", legible: true, aplicar: (g) => g },
  { nombre: "torcido-3", legible: true, aplicar: (g) => girar(g, 3) },
  { nombre: "torcido-menos-7", legible: true, aplicar: (g) => girar(g, -7) },
  { nombre: "ruido", legible: true, aplicar: (g, s) => ruido(g, 28, s) },
  { nombre: "torcido-y-ruido", legible: true, aplicar: (g, s) => ruido(girar(g, -2.5), 20, s) },
  { nombre: "sombra", legible: true, aplicar: (g, s) => ruido(sombra(g), 8, s) },
  { nombre: "oscuro", legible: true, aplicar: (g, s) => ruido(niveles(g, 0.5, 0), 6, s) },
  { nombre: "desenfoque-leve", legible: true, aplicar: (g, s) => ruido(desenfocar(g, 1), 8, s) },
  { nombre: "baja-resolucion", legible: true, aplicar: (g) => achicar(g, 1.6) },
  { nombre: "borroso", legible: false, aplicar: (g, s) => ruido(desenfocar(g, 5), 6, s) },
  { nombre: "muy-oscuro", legible: false, aplicar: (g, s) => ruido(niveles(g, 0.12, 0), 4, s) },
  { nombre: "resolucion-minima", legible: false, aplicar: (g) => achicar(g, 4.5) },
];
