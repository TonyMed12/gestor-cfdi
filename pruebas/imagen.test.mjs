// E7 (RF-16): preparación de la imagen antes del OCR (grises, contraste, enderezado, binarización) y medida de
// calidad con su motivo. Sin OCR: las "páginas" son renglones de bloques negros dibujados en memoria, así que la
// prueba es rápida. La lectura real de escaneos se prueba en pruebas/ocr.test.mjs (PRUEBAS_OCR=1).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  aGrises, avisoCalidad, binarizar, estimarInclinacion, estirarContraste, girar, medirCalidad, medirRuido, prepararImagen, umbralOtsu,
} from "../src/lib/imagen.ts";
import { achicar, desenfocar, niveles, ruido, sombra } from "./precision/degradar.mjs";

// Página blanca con renglones de "letras" (bloques negros de 12 × 22 puntos), como una hoja a ~200 ppp.
function pagina(ancho = 1200, alto = 1500) {
  const datos = new Uint8Array(ancho * alto).fill(255);
  for (let y = 120; y < alto - 120; y += 56) {
    for (let x = 100; x < ancho - 100; x += 20) {
      if (((x / 20) | 0) % 7 === 6) continue; // espacio entre palabras
      for (let dy = 0; dy < 22; dy++) for (let dx = 0; dx < 12; dx++) datos[(y + dy) * ancho + x + dx] = 20;
    }
  }
  return { ancho, alto, datos };
}
const HOJA = pagina();

test("E7: de color a grises; lo transparente cuenta como papel", () => {
  const rgba = new Uint8Array([255, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 0]);
  assert.deepEqual([...aGrises(rgba, 4, 1).datos], [76, 0, 255, 255]);
});

test("E7: una hoja limpia tiene calidad suficiente", () => {
  const c = medirCalidad(HOJA);
  assert.equal(c.suficiente, true, c.motivos.join(", "));
  assert.deepEqual(c.motivos, []);
  assert.equal(avisoCalidad(c), null);
  assert.ok(c.altoLetra >= 18 && c.altoLetra <= 26, `alto de letra ${c.altoLetra}`);
});

test("E7: avisa con el motivo: borrosa, muy oscura, resolución baja, deslavada, sin texto", () => {
  const motivos = (g) => medirCalidad(g).motivos;
  assert.deepEqual(motivos(desenfocar(HOJA, 6)), ["imagen borrosa"]);
  assert.ok(motivos(niveles(HOJA, 0.12, 0)).includes("muy oscura"));
  assert.deepEqual(motivos(achicar(HOJA, 4)), ["resolución baja"]);
  assert.ok(motivos(niveles(HOJA, 0.1, 225)).includes("muy clara o deslavada"));
  assert.deepEqual(motivos({ ancho: 1200, alto: 1500, datos: new Uint8Array(1200 * 1500).fill(250) }), ["muy clara o deslavada"]);
  assert.equal(avisoCalidad(medirCalidad(achicar(HOJA, 4))), "La calidad de la imagen no alcanza para leerla bien: resolución baja.");
  assert.equal(
    avisoCalidad({ ...medirCalidad(HOJA), suficiente: false, motivos: ["muy oscura", "imagen borrosa", "resolución baja"] }),
    "La calidad de la imagen no alcanza para leerla bien: muy oscura, imagen borrosa y resolución baja.",
  );
});

test("E7: un defecto leve no se rechaza (oscura pero legible, poco ruido, desenfoque ligero)", () => {
  for (const [nombre, g] of [["oscura", niveles(HOJA, 0.5, 0)], ["ruido", ruido(HOJA, 20, 3)], ["desenfoque", desenfocar(HOJA, 1)]]) {
    assert.equal(medirCalidad(g).suficiente, true, `${nombre}: ${medirCalidad(g).motivos.join(", ")}`);
  }
});

test("E7: mide la inclinación y endereza la página", () => {
  for (const grados of [3, -7, 11.5, -0.8]) {
    const torcida = girar(HOJA, grados);
    const medida = estimarInclinacion(binarizar(torcida));
    assert.ok(Math.abs(medida - grados) <= 0.3, `giro de ${grados}°, medido ${medida}°`);
    const p = prepararImagen(torcida);
    assert.ok(Math.abs(p.inclinacion - grados) <= 0.3);
    // Enderezada: los renglones vuelven a ser horizontales (la inclinación que queda es casi cero).
    assert.ok(Math.abs(estimarInclinacion(p.binaria)) <= 0.3);
    assert.equal(p.calidad.suficiente, true, p.calidad.motivos.join(", "));
  }
  assert.equal(estimarInclinacion(binarizar(HOJA)), 0);
  assert.equal(girar(HOJA, 0), HOJA);
});

test("E7: el contraste se estira y la binarización aguanta una sombra", () => {
  const apagada = niveles(HOJA, 0.4, 60); // tinta en 68, papel en 162
  const estirada = estirarContraste(apagada);
  assert.ok(Math.min(...estirada.datos.subarray(0, 5000)) >= 0);
  assert.equal(estirada.datos[0], 255);
  assert.equal(estirada.datos[125 * 1200 + 105], 0);

  // Con sombra, un umbral único deja en negro el lado oscuro; la binarización por vecindad conserva las letras.
  const sombreada = sombra(HOJA, 0.75);
  const tinta = (g) => g.datos.reduce((s, v) => s + (v === 0 ? 1 : 0), 0) / g.datos.length;
  const real = tinta(binarizar(HOJA));
  assert.ok(Math.abs(tinta(binarizar(sombreada)) - real) < 0.02, "la tinta medida con sombra es la de la hoja");
  const umbral = umbralOtsu(sombreada);
  const global = sombreada.datos.reduce((s, v) => s + (v < umbral ? 1 : 0), 0) / sombreada.datos.length;
  assert.ok(global > real * 1.5, "un umbral único cuenta la sombra como tinta");
  // La sombra tampoco confunde al enderezado ni a la medida de calidad.
  const p = prepararImagen(girar(sombreada, 4));
  assert.ok(Math.abs(p.inclinacion - 4) <= 0.3, `inclinación con sombra: ${p.inclinacion}`);
});

test("E7: el ruido de grano se mide y se suaviza antes de leer", () => {
  assert.equal(medirRuido(HOJA), 0);
  const ruidosa = ruido(HOJA, 28, 7);
  assert.ok(medirRuido(ruidosa) >= 5);
  assert.ok(medirRuido(prepararImagen(ruidosa).imagen) < medirRuido(estirarContraste(ruidosa)));
});

test("T23: cuatro cuartos de vuelta devuelven la imagen original", async () => {
  const { girarCuartos } = await import("../src/lib/imagen.ts");
  const g = { ancho: 3, alto: 2, datos: Uint8Array.from([1, 2, 3, 4, 5, 6]) };
  assert.deepEqual([...girarCuartos(g, 1).datos], [4, 1, 5, 2, 6, 3]);
  assert.deepEqual([...girarCuartos(girarCuartos(g, 1), 3).datos], [...g.datos]);
  assert.deepEqual([...girarCuartos(g, 2).datos], [6, 5, 4, 3, 2, 1]);
});
