// Lista 69-B del SAT (F3, RF-24): lectura del CSV oficial y redacción del aviso en la factura.
// Sin dependencias, para probarlo solo (pruebas/lista-69b.test.mjs).
//
// Formato del archivo oficial (confirmado con el archivo publicado, corte al 31 de diciembre de 2025):
//   - Codificación Latin-1 (Windows-1252), separado por comas, nombres con comas entre comillas.
//   - Fila 1: "Información actualizada al 31 de diciembre de 2025; …" (la fecha de la lista).
//   - Fila 2: título. Fila 3: encabezados: No, RFC, Nombre del Contribuyente, Situación del contribuyente, …oficios.
//   - Después, un contribuyente por fila. Situaciones: Presunto, Desvirtuado, Definitivo, Sentencia Favorable.
// El lector no depende de ese orden exacto: busca la fila de encabezados y las columnas por su nombre.

// Dirección oficial del archivo. Se puede cambiar con la variable de entorno SAT_URL_LISTA_69B.
export const URL_LISTA_69B = "http://omawww.sat.gob.mx/cifras_sat/Documents/Listado_Completo_69-B.csv";

export type Fila69b = { rfc: string; nombre: string; situacion: string };
export type Lista69b = {
  fecha: string | null; // AAAA-MM-DD de "Información actualizada al…"; null si el archivo no la trae
  filas: Fila69b[];
  descartadas: number; // filas de datos sin un RFC reconocible
  repetidas: number; // RFC que venían más de una vez (se conserva la última fila)
};

const RFC = /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/;
const sinAcentos = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// El archivo oficial viene en Latin-1; si alguien lo guardó de nuevo en UTF-8 (con o sin marca), también se lee.
export function decodificar69b(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^﻿/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

// Separa un CSV en filas y celdas: comillas, comillas dobles dentro de comillas y saltos de línea dentro de una celda.
export function filasCsv(texto: string, separador = ","): string[][] {
  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = "";
  let entreComillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (entreComillas) {
      if (c === '"' && texto[i + 1] === '"') { celda += '"'; i++; }
      else if (c === '"') entreComillas = false;
      else celda += c;
    } else if (c === '"' && celda === "") entreComillas = true;
    else if (c === separador) { fila.push(celda); celda = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      fila.push(celda); celda = "";
      filas.push(fila); fila = [];
    } else celda += c;
  }
  if (celda !== "" || fila.length > 0) { fila.push(celda); filas.push(fila); }
  return filas;
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const dos = (n: number) => String(n).padStart(2, "0");
const fechaValida = (anio: number, mes: number, dia: number) => {
  const f = new Date(Date.UTC(anio, mes - 1, dia));
  return f.getUTCFullYear() === anio && f.getUTCMonth() === mes - 1 && f.getUTCDate() === dia ? `${anio}-${dos(mes)}-${dos(dia)}` : null;
};

// Fecha de la lista: "Información actualizada al 31 de diciembre de 2025" (también "al 31/12/2025").
export function fechaDeLista69b(texto: string): string | null {
  const t = sinAcentos(texto);
  const larga = /actualizad[ao]s?\s+al?\s+(?:dia\s+)?(\d{1,2})\s+de\s+([a-z]+)\s+(?:de|del)\s+(\d{4})/.exec(t);
  if (larga) {
    const mes = MESES.indexOf(larga[2] === "setiembre" ? "septiembre" : larga[2]) + 1;
    if (mes > 0) return fechaValida(Number(larga[3]), mes, Number(larga[1]));
  }
  const corta = /actualizad[ao]s?\s+al?\s+(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(t);
  return corta ? fechaValida(Number(corta[3]), Number(corta[2]), Number(corta[1])) : null;
}

const limpiar = (t: string | undefined) => (t ?? "").replace(/\s+/g, " ").trim();
const aRfc = (t: string | undefined) => limpiar(t).toUpperCase().replace(/[\s-]/g, "");

// Lee el CSV de la lista 69-B. Devuelve las filas con RFC reconocible, o un error en palabras si no parece la lista.
export function leerLista69b(texto: string): Lista69b | { error: string } {
  if (!texto.trim()) return { error: "El archivo está vacío." };
  // Separador: el que más aparece en la fila de encabezados (el oficial usa coma).
  const lineaEncabezado = texto.split(/\r?\n/).find((l) => /(^|[,;\t|"])\s*RFC\s*([,;\t|"]|$)/i.test(l)) ?? "";
  const separador = [",", ";", "\t", "|"].sort((a, b) => lineaEncabezado.split(b).length - lineaEncabezado.split(a).length)[0];
  const filas = filasCsv(texto, separador);

  // Fila de encabezados: la primera con una celda "RFC". Lo anterior son filas de título (de ahí sale la fecha).
  const iEncabezado = filas.findIndex((f) => f.some((c) => sinAcentos(limpiar(c)) === "rfc"));
  let colRfc: number, colNombre: number, colSituacion: number, datos: string[][], titulo: string;
  if (iEncabezado >= 0) {
    const encabezados = filas[iEncabezado].map((c) => sinAcentos(limpiar(c)));
    colRfc = encabezados.indexOf("rfc");
    colNombre = encabezados.findIndex((c) => c.includes("nombre") || c.includes("razon social"));
    colSituacion = encabezados.findIndex((c) => c.includes("situacion"));
    datos = filas.slice(iEncabezado + 1);
    titulo = filas.slice(0, iEncabezado).map((f) => f.join(" ")).join(" ");
  } else {
    // Sin encabezados: se toma la columna donde aparece el primer RFC, y las dos siguientes como nombre y situación.
    const primera = filas.find((f) => f.some((c) => RFC.test(aRfc(c))));
    if (!primera) return { error: "No se encontró la columna RFC: el archivo no parece la lista 69-B del SAT." };
    colRfc = primera.findIndex((c) => RFC.test(aRfc(c)));
    colNombre = colRfc + 1;
    colSituacion = colRfc + 2;
    datos = filas;
    titulo = filas.slice(0, filas.indexOf(primera)).map((f) => f.join(" ")).join(" ");
  }
  if (colSituacion < 0) return { error: "No se encontró la columna de la situación del contribuyente." };

  const porRfc = new Map<string, Fila69b>();
  let descartadas = 0;
  let repetidas = 0;
  for (const f of datos) {
    if (f.every((c) => !c.trim())) continue; // fila vacía
    const rfc = aRfc(f[colRfc]);
    if (!RFC.test(rfc)) { descartadas++; continue; }
    if (porRfc.has(rfc)) repetidas++;
    porRfc.set(rfc, {
      rfc,
      nombre: limpiar(colNombre >= 0 ? f[colNombre] : "") || "Sin nombre",
      situacion: limpiar(f[colSituacion]) || "Sin situación",
    });
  }
  if (porRfc.size === 0) return { error: "El archivo no trae ningún RFC: no parece la lista 69-B del SAT." };
  return { fecha: fechaDeLista69b(titulo), filas: [...porRfc.values()], descartadas, repetidas };
}

export type Coincidencia69b = { rfc: string; nombre: string; situacion: string; fechaLista: string };

const fechaLarga = (aaaaMmDd: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(aaaaMmDd);
  return m ? `${Number(m[3])} de ${MESES[Number(m[2]) - 1]} de ${m[1]}` : aaaaMmDd;
};

// Aviso en la factura (RN-02 de alertas): es una invitación a revisar, no una acusación. Siempre dice la situación
// y la fecha de la lista consultada. `aclarado`: el contribuyente desvirtuó o ganó en tribunales (solo referencia).
export function avisoLista69b(c: Coincidencia69b): { titulo: string; texto: string; aclarado: boolean } {
  const situacion = sinAcentos(c.situacion);
  const lista = `lista 69-B del SAT con corte al ${fechaLarga(c.fechaLista)}`;
  const aclarado = situacion.includes("desvirtuado") || situacion.includes("sentencia");
  const base = `El emisor (${c.rfc}) aparece en la ${lista}, con situación «${c.situacion}».`;
  let sugerencia: string;
  if (aclarado) {
    sugerencia = "Según esa lista, el contribuyente aclaró su situación; se muestra solo como referencia.";
  } else if (situacion.includes("definitivo")) {
    sugerencia = "No es una conclusión sobre esta factura. Conviene revisar con el cliente el soporte de la operación (contrato, entrega y pago) antes de aprobarla.";
  } else {
    sugerencia = "No es una conclusión sobre esta factura ni sobre el emisor: el SAT aún no resuelve. Conviene revisar que la operación esté documentada antes de aprobarla.";
  }
  return {
    titulo: aclarado ? "Emisor en la lista 69-B (situación aclarada)" : "Para revisar: emisor en la lista 69-B",
    texto: `${base} ${sugerencia} La lista puede haber cambiado después de esa fecha.`,
    aclarado,
  };
}
