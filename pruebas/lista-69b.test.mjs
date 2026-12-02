// F3. Lista 69-B del SAT: lectura del CSV oficial (Latin-1, filas de título) y redacción del aviso.
// Con LISTA_69B_REAL="ruta/al/Listado_Completo_69-B.csv" también se prueba contra el archivo oficial descargado.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { avisoLista69b, decodificar69b, fechaDeLista69b, filasCsv, leerLista69b } from "../src/lib/lista-69b.ts";

// Mismas tres filas iniciales y mismas columnas que el archivo oficial.
const OFICIAL = [
  `"Información actualizada al 31 de diciembre de 2025; los listados a que se hace mención, son de carácter público, y pueden ser consultados en el Portal",,,,,,,,,,,,,,,,,,,`,
  `Listado completo de contribuyentes (Artículo 69-B del CFF),,,,,,,,,,,,,,,,,,,`,
  `No,RFC,Nombre del Contribuyente,Situación del contribuyente,Número y fecha de oficio global de presunción SAT,Publicación página SAT presuntos,Número y fecha de oficio global de presunción DOF,Publicación DOF presuntos`,
  `1,AAA080808HL8,"ASESORES EN AVALÚOS Y ACTIVOS, S.A. DE C.V.",Definitivo,500-05-2018-16632 de fecha 1 de junio de 2018,01/06/2018,500-05-2018-16632 de fecha 1 de junio de 2018,25/06/2018`,
  `2,ZURC660122LUA,ZUÑIGA RAMIREZ CAROLINA,Presunto,500-05-2025-17046 de fecha 15 de mayo de 2025,15/05/2025,,`,
  `3,PEÑ&900101AB1,"COMERCIAL ""LA PEÑA"" & HIJOS",Desvirtuado,oficio,01/01/2020,,`,
  `4,BBB101010BB2,"NOMBRE EN`,
  `DOS LÍNEAS, S.C.",Sentencia Favorable,oficio,01/01/2021,,`,
  `,,,,,,,`,
].join("\r\n");

test("lee el archivo oficial en Latin-1: salta las filas de título, respeta comillas y acentos", () => {
  const texto = decodificar69b(new Uint8Array(Buffer.from(OFICIAL, "latin1")));
  const lista = leerLista69b(texto);
  assert.ok(!("error" in lista), JSON.stringify(lista));
  assert.equal(lista.fecha, "2025-12-31");
  assert.deepEqual(lista.filas, [
    { rfc: "AAA080808HL8", nombre: "ASESORES EN AVALÚOS Y ACTIVOS, S.A. DE C.V.", situacion: "Definitivo" },
    { rfc: "ZURC660122LUA", nombre: "ZUÑIGA RAMIREZ CAROLINA", situacion: "Presunto" },
    { rfc: "PEÑ&900101AB1", nombre: 'COMERCIAL "LA PEÑA" & HIJOS', situacion: "Desvirtuado" },
    { rfc: "BBB101010BB2", nombre: "NOMBRE EN DOS LÍNEAS, S.C.", situacion: "Sentencia Favorable" },
  ]);
  assert.equal(lista.descartadas, 0);
});

test("el mismo archivo guardado en UTF-8 (con marca BOM) se lee igual", () => {
  const enUtf8 = new Uint8Array(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(OFICIAL, "utf8")]));
  const lista = leerLista69b(decodificar69b(enUtf8));
  assert.equal(lista.filas[1].nombre, "ZUÑIGA RAMIREZ CAROLINA");
  assert.equal(lista.fecha, "2025-12-31");
});

test("tolera otro separador, columnas en otro orden, RFC en minúsculas, filas basura y RFC repetidos", () => {
  const texto = [
    "Listado 69-B. Información actualizada al 1 de marzo de 2026",
    "Situación del contribuyente;Nombre del Contribuyente;No;RFC",
    "Presunto;UNO SA DE CV;1; aaa010101aa1 ",
    "Definitivo;UNO SA DE CV;2;AAA010101AA1",
    "Presunto;SIN RFC;3;no es un rfc",
    "Total de registros;;;",
  ].join("\n");
  const lista = leerLista69b(texto);
  assert.deepEqual(lista.filas, [{ rfc: "AAA010101AA1", nombre: "UNO SA DE CV", situacion: "Definitivo" }]);
  assert.deepEqual({ f: lista.fecha, d: lista.descartadas, r: lista.repetidas }, { f: "2026-03-01", d: 2, r: 1 });
});

test("sin fila de encabezados: toma la columna del RFC y las dos siguientes", () => {
  const lista = leerLista69b("1,AAA010101AA1,UNO SA DE CV,Presunto\n2,BBB010101BB2,DOS SC,Definitivo\n");
  assert.equal(lista.filas.length, 2);
  assert.equal(lista.filas[1].situacion, "Definitivo");
  assert.equal(lista.fecha, null); // sin fecha en el archivo: la pantalla la pide
});

test("un archivo que no es la lista devuelve un error en palabras", () => {
  assert.match(leerLista69b("").error, /vacío/);
  assert.match(leerLista69b("<html><body>Error 404</body></html>").error, /no parece la lista 69-B/);
  assert.match(leerLista69b("No,RFC,Nombre\n1,AAA010101AA1,UNO").error, /situación/);
  assert.match(leerLista69b("No,RFC,Nombre,Situación\n").error, /ningún RFC/);
});

test("fecha de la lista: con mes en letra, con diagonales y fechas imposibles", () => {
  assert.equal(fechaDeLista69b("Información actualizada al 30 de septiembre de 2024; los listados…"), "2024-09-30");
  assert.equal(fechaDeLista69b("INFORMACIÓN ACTUALIZADA AL 05/01/2026"), "2026-01-05");
  assert.equal(fechaDeLista69b("Información actualizada al 31 de febrero de 2026"), null);
  assert.equal(fechaDeLista69b("Listado completo"), null);
});

test("filasCsv: comillas dobles escapadas y última fila sin salto de línea", () => {
  assert.deepEqual(filasCsv('a,"b ""c"", d",e\r\nf,,g'), [["a", 'b "c", d', "e"], ["f", "", "g"]]);
});

test("el aviso es una revisión, no una acusación, y dice la situación y la fecha de la lista", () => {
  const base = { rfc: "AAA010101AA1", nombre: "UNO SA DE CV", fechaLista: "2025-12-31" };
  for (const situacion of ["Presunto", "Definitivo", "Desvirtuado", "Sentencia Favorable"]) {
    const aviso = avisoLista69b({ ...base, situacion });
    assert.ok(aviso.texto.includes(`«${situacion}»`), aviso.texto);
    assert.ok(aviso.texto.includes("31 de diciembre de 2025"), aviso.texto);
    assert.ok(aviso.texto.includes("AAA010101AA1"));
    // Nada de afirmar que el emisor o la factura son falsos.
    assert.doesNotMatch(`${aviso.titulo} ${aviso.texto}`, /factura falsa|es falsa|fraude|simulad|EFOS|delito|ilegal/i);
    assert.equal(aviso.aclarado, situacion === "Desvirtuado" || situacion === "Sentencia Favorable");
  }
  assert.match(avisoLista69b({ ...base, situacion: "Presunto" }).texto, /No es una conclusión/);
  assert.match(avisoLista69b({ ...base, situacion: "Definitivo" }).texto, /Conviene revisar/);
  assert.match(avisoLista69b({ ...base, situacion: "Desvirtuado" }).texto, /solo como referencia/);
});

const real = process.env.LISTA_69B_REAL;
test("archivo oficial descargado del SAT (solo con LISTA_69B_REAL)", { skip: real ? false : "define LISTA_69B_REAL con la ruta del CSV oficial" }, () => {
  const lista = leerLista69b(decodificar69b(new Uint8Array(readFileSync(real))));
  assert.ok(!("error" in lista), JSON.stringify(lista));
  assert.match(lista.fecha, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(lista.filas.length > 10_000, `solo ${lista.filas.length} filas`);
  assert.ok(lista.descartadas < lista.filas.length / 100, `${lista.descartadas} filas descartadas`);
  const situaciones = new Set(lista.filas.map((f) => f.situacion));
  for (const s of situaciones) assert.match(s, /^(Presunto|Desvirtuado|Definitivo|Sentencia Favorable)$/);
  assert.ok(lista.filas.every((f) => f.nombre && !f.nombre.includes("�")), "nombres sin caracteres rotos");
  console.log(`  lista real: ${lista.filas.length} contribuyentes, corte ${lista.fecha}, descartadas ${lista.descartadas}, repetidas ${lista.repetidas}, situaciones: ${[...situaciones].join(", ")}`);
});
