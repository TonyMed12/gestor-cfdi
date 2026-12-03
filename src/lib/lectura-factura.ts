// E4 (RF-13): lee los datos de un CFDI a partir del texto de su representación impresa, sin depender de un diseño.
// Sirve igual para el texto de un PDF (src/lib/pdf-texto.ts) que para el de un escaneo (OCR, E5).
// Lo que no se encuentra queda en `pendientes`: la factura se guarda con un valor provisional y la pantalla lo
// muestra como PENDIENTE. Sin UUID, RFC de emisor y receptor, total y una fecha no hay factura: queda por revisión.
// Sin dependencias, para probarlo solo (pruebas/lectura-factura.test.mjs).
import type { CfdiLeido, ConceptoLeido, ImpuestoLeido } from "./cfdi.ts";

export type CampoLectura =
  | "uuid_fiscal" | "rfc_emisor" | "rfc_receptor" | "nombre_emisor" | "nombre_receptor"
  | "total" | "subtotal" | "emitido_en" | "timbrado_en" | "tipo_comprobante" | "uso_cfdi"
  | "forma_pago" | "metodo_pago" | "moneda" | "conceptos" | "impuestos";

export type Pendiente = { campo: CampoLectura; motivo: string };

export type LecturaFactura = {
  // null: faltan los datos mínimos; `error` dice cuál.
  cfdi: CfdiLeido | null;
  error?: string;
  // Campos que no se encontraron (con valor provisional en `cfdi`).
  pendientes: Pendiente[];
  // Campos deducidos sin una etiqueta clara (menos confiables que los que traen su etiqueta).
  inferidos: CampoLectura[];
  // Texto tal como aparece en el documento, para ubicar la confianza del OCR palabra por palabra (E6).
  crudos: Partial<Record<CampoLectura, string>>;
  // ¿Subtotal, impuestos y total cuadran entre sí? null: no se pudieron comparar.
  cuadra: boolean | null;
  // El UUID o un RFC se armó corrigiendo letras que el OCR confunde (O por 0, I por 1...).
  normalizados: CampoLectura[];
};

// Valores provisionales de los campos pendientes (la base no acepta vacíos).
export const PROVISIONAL = { tipo: "I", uso: "S01", clave: "01010101" } as const;
export const DESCRIPCION_PENDIENTE = "PENDIENTE: no se pudieron leer los conceptos";

const RFC_FUENTE = "[A-ZÑ&]{3,4}\\d{6}[A-Z0-9]{3}";
const HEX = "[0-9A-F]";
const UUID_EXACTO = new RegExp(`${HEX}{8}-${HEX}{4}-${HEX}{4}-${HEX}{4}-${HEX}{12}`, "gi");
// Para OCR: letras parecidas a dígitos y guiones dudosos.
const HEXO = "[0-9A-FOQILSZG]";
const SEP = "\\s?[-–—_~.]\\s?";
const UUID_TOLERANTE = new RegExp(`${HEXO}{8}${SEP}${HEXO}{4}${SEP}${HEXO}{4}${SEP}${HEXO}{4}${SEP}${HEXO}{12}`, "gi");
const MONTO = /(?<![\d.,])\$?\s?((?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2})(?![\d]|\s*%)/g;
const USOS = "G0[1-3]|I0[1-8]|D0[1-9]|D10|S01|CP01|CN01";

const centavos = (texto: string) => Math.round(Number(texto.replace(/[,$\s]/g, "")) * 100);
const dePesos = (c: number) => (c / 100).toFixed(2);
const sinAcentos = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "");

// Letras que el OCR pone donde va un dígito.
const A_DIGITO: Record<string, string> = { O: "0", Q: "0", I: "1", L: "1", S: "5", Z: "2", G: "6" };
const aDigitos = (t: string) => t.toUpperCase().replace(/[OQILSZG]/g, (c) => A_DIGITO[c]);

// Dígito verificador del RFC (módulo 11, Anexo 20). Sirve de comprobación tras el OCR; hay RFC antiguos que no lo cumplen.
const TABLA_RFC = "0123456789ABCDEFGHIJKLMN&OPQRSTUVWXYZ Ñ";
export function rfcConDigitoValido(rfc: string): boolean {
  // RFC genéricos del SAT (público en general y extranjeros): válidos por definición.
  if (rfc.toUpperCase() === "XAXX010101000" || rfc.toUpperCase() === "XEXX010101000") return true;
  const r = rfc.toUpperCase().padStart(13, " ");
  if (r.length !== 13) return false;
  let suma = 0;
  for (let i = 0; i < 12; i++) {
    const v = TABLA_RFC.indexOf(r[i]);
    if (v < 0) return false;
    suma += v * (13 - i);
  }
  const resto = suma % 11;
  const digito = resto === 0 ? "0" : resto === 1 ? "A" : String(11 - resto);
  return r[12] === digito;
}

// Sello digital del CFDI, impreso en varias líneas. Se usa para consultar al SAT.
export function selloEn(texto: string): string | null {
  const bloque =
    texto.match(/SELLO DIGITAL DE CFDI:\s*([\s\S]*?)\s*MUNICIPIO/)?.[1] ??
    texto.match(/SELLO DIGITAL DEL (?:CFDI|EMISOR):?\s*([A-Za-z0-9+/=\s]{40,}?)(?=\s*(?:SELLO|CADENA|$))/i)?.[1];
  const sello = bloque?.replace(/\s+/g, "");
  return sello && sello.length >= 8 ? sello : null;
}

type Fecha = { iso: string; crudo: string; indice: number };

// Fechas con hora en los formatos usuales: 2026-03-15T10:30:00, 15/03/2026 10:30, 15-03-2026 10:30:00.
function fechasEn(texto: string): Fecha[] {
  const fechas: Fecha[] = [];
  const iso = /(\d{4})-(\d{2})-(\d{2})[T\s]+(\d{2}):(\d{2})(?::(\d{2}))?/g;
  const dma = /(\d{2})[/-](\d{2})[/-](\d{4})(?:[T\s,]+(\d{2}):(\d{2})(?::(\d{2}))?)?/g;
  for (const m of texto.matchAll(iso)) {
    fechas.push({ iso: `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? "00"}-06:00`, crudo: m[0], indice: m.index });
  }
  for (const m of texto.matchAll(dma)) {
    fechas.push({ iso: `${m[3]}-${m[2]}-${m[1]}T${m[4] ?? "12"}:${m[5] ?? "00"}:${m[6] ?? "00"}-06:00`, crudo: m[0], indice: m.index });
  }
  return fechas
    .filter((f) => !Number.isNaN(Date.parse(f.iso)))
    .sort((a, b) => a.indice - b.indice);
}

// La fecha que sigue a una etiqueta, a no más de `alcance` caracteres.
function fechaTras(texto: string, fechas: Fecha[], etiqueta: RegExp, alcance = 60): Fecha | undefined {
  for (const m of texto.matchAll(new RegExp(etiqueta.source, "gi"))) {
    const fin = m.index + m[0].length;
    const f = fechas.find((x) => x.indice >= fin && x.indice - fin <= alcance);
    if (f) return f;
  }
  return undefined;
}

type RolRfc = "emisor" | "receptor" | "pac";
const ROL_EMISOR = /(?<!fiscal\s)(?<!fiscal del\s)\b(emisor|expedido por|vendedor|proveedor(?!\s+de\s+certif))\b/i;
const ROL_RECEPTOR = /(?<!fiscal\s)(?<!fiscal del\s)\b(receptor|cliente|facturado a|facturar a|adquirente)\b/i;
const ROL_PAC = /\b(pac|prov\w*\.?\s*(de\s*)?certif|certificador|sat\s*:)/i;

function rolesEn(fragmento: string): RolRfc[] {
  const t = sinAcentos(fragmento);
  const hallados: { rol: RolRfc; i: number }[] = [];
  for (const m of t.matchAll(new RegExp(ROL_EMISOR.source, "gi"))) hallados.push({ rol: "emisor", i: m.index });
  for (const m of t.matchAll(new RegExp(ROL_RECEPTOR.source, "gi"))) hallados.push({ rol: "receptor", i: m.index });
  for (const m of t.matchAll(new RegExp(ROL_PAC.source, "gi"))) hallados.push({ rol: "pac", i: m.index });
  return hallados.sort((a, b) => a.i - b.i).map((h) => h.rol);
}

type RfcHallado = { rfc: string; crudo: string; rol?: RolRfc; conEtiquetaRfc: boolean };

// RFC del documento con su papel: por la etiqueta en el mismo renglón o por el encabezado anterior
// ("EMISOR ... RECEPTOR" en dos columnas reparte los RFC del renglón siguiente en ese orden).
function rfcsConRol(lineas: string[], tolerante: boolean): RfcHallado[] {
  // Con OCR se aceptan trozos "casi RFC" (12 a 15 caracteres con letras y dígitos) y se intenta repararlos.
  const patron = tolerante
    ? /(?<![A-Z0-9Ñ&?-])[A-ZÑ&0-9?]{12,15}(?![A-Z0-9?-])/g
    : new RegExp(`(?<![A-Z0-9Ñ&])${RFC_FUENTE}(?![A-Z0-9])`, "g");
  const hallados: RfcHallado[] = [];
  let cola: RolRfc[] = [];
  for (const linea of lineas) {
    const mayus = linea.toUpperCase();
    let desde = 0;
    let hubo = false;
    for (const m of mayus.matchAll(patron)) {
      const rfc = tolerante ? repararRfc(m[0]) : m[0];
      if (!rfc) continue;
      const antes = linea.slice(desde, m.index);
      const roles = rolesEn(antes);
      const rol = roles.length > 0 ? roles[roles.length - 1] : cola.shift();
      hallados.push({ rfc, crudo: linea.slice(m.index, m.index + m[0].length), rol, conEtiquetaRfc: /RFC\s*:\s*$/i.test(antes) });
      desde = m.index + m[0].length;
      hubo = true;
    }
    if (!hubo) {
      const roles = rolesEn(linea);
      if (roles.length > 0) cola = roles;
    }
  }
  return hallados;
}

const A_LETRA: Record<string, string> = { "0": "O", "1": "I", "5": "S", "8": "B", "6": "G", "2": "Z" };
const PARECIDOS: Record<string, string[]> = {
  "0": ["O", "Q", "D", "C"], O: ["0", "Q", "D", "C"], C: ["0", "O", "G"], Q: ["0", "O"], D: ["0", "O"], "1": ["I", "L", "7"], I: ["1", "L"], L: ["1", "I"],
  "5": ["S"], S: ["5"], "8": ["B"], B: ["8"], "2": ["Z"], Z: ["2"], "6": ["G"], G: ["6", "C"], "7": ["1"],
};

// Arma un RFC a partir de lo que leyó el OCR. Corrige letras donde van dígitos (y al revés), quita un carácter
// sobrante y, si el dígito verificador no coincide, prueba cambiar un carácter por otro parecido (8/B, 0/O...).
// Una reparación solo se acepta si el dígito verificador coincide. null: no parece un RFC.
export function repararRfc(leido: string): string | null {
  const exacto = new RegExp(`^${RFC_FUENTE}$`);
  const fechaValida = (r: string) => {
    const f = r.slice(-9, -3);
    const mes = Number(f.slice(2, 4)), dia = Number(f.slice(4, 6));
    return mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31;
  };
  const limpio = leido.toUpperCase().replace(/[^A-Z0-9Ñ&]/g, "");
  if (exacto.test(limpio) && fechaValida(limpio) && rfcConDigitoValido(limpio)) return limpio;
  // Candidatos por estructura: 3 o 4 letras, 6 dígitos, 3 de homoclave; con un carácter de menos si sobra.
  const bases = new Set<string>([limpio]);
  if (limpio.length >= 13) for (let i = 0; i < limpio.length; i++) bases.add(limpio.slice(0, i) + limpio.slice(i + 1));
  const candidatos = new Set<string>();
  for (const base of bases) {
    for (const letras of [3, 4]) {
      if (base.length !== letras + 9) continue;
      const armado = base.slice(0, letras).replace(/[0-9]/g, (c) => A_LETRA[c] ?? c)
        + aDigitos(base.slice(letras, letras + 6)) + base.slice(letras + 6);
      if (exacto.test(armado) && fechaValida(armado)) candidatos.add(armado);
    }
  }
  const validos = [...candidatos].filter(rfcConDigitoValido);
  if (validos.length > 0) return validos[0];
  // Un carácter cambiado por otro parecido, si con eso el dígito verificador coincide (y solo hay una forma).
  const cambiados = new Set<string>();
  for (const c of candidatos) {
    for (let i = 0; i < c.length; i++) {
      for (const otro of PARECIDOS[c[i]] ?? []) {
        const variante = c.slice(0, i) + otro + c.slice(i + 1);
        if (exacto.test(variante) && fechaValida(variante) && rfcConDigitoValido(variante)) cambiados.add(variante);
      }
    }
  }
  if (cambiados.size === 1) return [...cambiados][0];
  // Sin reparación segura: se deja tal cual si ya tenía forma de RFC (hay RFC antiguos sin dígito verificador válido).
  return exacto.test(limpio) && fechaValida(limpio) ? limpio : null;
}

function elegirRfcs(hallados: RfcHallado[]): { emisor?: RfcHallado; receptor?: RfcHallado; inferido: boolean } {
  const utiles = hallados.filter((h) => h.rol !== "pac");
  let emisor = utiles.find((h) => h.rol === "emisor");
  let receptor = utiles.find((h) => h.rol === "receptor" && h.rfc !== emisor?.rfc);
  let inferido = false;
  const libres = utiles.filter((h) => !h.rol && h.rfc !== emisor?.rfc && h.rfc !== receptor?.rfc);
  const distintos = libres.filter((h, i) => libres.findIndex((x) => x.rfc === h.rfc) === i);
  if (!receptor) {
    // Diseño original: el receptor es el que trae "RFC :" y el emisor el otro.
    receptor = (emisor ? undefined : distintos.find((h) => h.conEtiquetaRfc && distintos.some((x) => x.rfc !== h.rfc)))
      ?? (emisor ? distintos[0] : undefined);
    if (receptor) inferido = true;
  }
  if (!emisor) {
    emisor = distintos.find((h) => h.rfc !== receptor?.rfc);
    if (emisor) inferido = true;
  }
  if (!receptor) {
    receptor = distintos.find((h) => h.rfc !== emisor?.rfc);
    if (receptor) inferido = true;
  }
  return { emisor, receptor, inferido };
}

const celdas = (linea: string) => linea.split(/\t+/).map((c) => c.trim()).filter(Boolean);

// Importe que sigue a una etiqueta en el mismo renglón; con `ultimo`, el del último renglón que la trae.
function montoConEtiqueta(lineas: string[], etiqueta: RegExp, ultimo = false): { centavos: number; crudo: string } | undefined {
  let hallado: { centavos: number; crudo: string } | undefined;
  for (let i = 0; i < lineas.length; i++) {
    for (const m of lineas[i].matchAll(new RegExp(etiqueta.source, "gi"))) {
      const resto = lineas[i].slice(m.index + m[0].length);
      const monto = [...resto.matchAll(MONTO)][0];
      // Entre la etiqueta y el importe no debe haber otra etiqueta con letras (salvo moneda, tasa o signos).
      const medio = monto ? resto.slice(0, monto.index).replace(/\b(MXN|USD|M\.N\.|tasa|16|8|0\.16\d*|0\.08\d*)\b|[\d.%$:()\s\t-]/gi, "") : "x";
      if (monto && medio.length <= 3) {
        hallado = { centavos: centavos(monto[1]), crudo: monto[1] };
        if (!ultimo) return hallado;
        continue;
      }
      // Tabla: las etiquetas en un renglón y los importes en el siguiente, en el mismo orden de columnas.
      const etiquetas = celdas(lineas[i]);
      const valores = [...(lineas[i + 1] ?? "").matchAll(MONTO)].map((x) => x[1]);
      const columna = etiquetas.findIndex((c) => new RegExp(etiqueta.source, "i").test(c));
      if (etiquetas.length >= 2 && [...lineas[i].matchAll(MONTO)].length === 0 && valores.length === etiquetas.length && columna >= 0) {
        hallado = { centavos: centavos(valores[columna]), crudo: valores[columna] };
        if (!ultimo) return hallado;
      }
    }
  }
  return hallado;
}

type ConceptoCrudo = { clave: string; descripcion: string; cantidad: string; unidad: string | null; importe: number; iva?: number };

// Diseño original (un renglón con cantidad, unidad y "clave-descripción"; otro con precio, IVA e importe).
const CONCEPTO_ORIGINAL = /^(\d+\.\d{3})\s+([A-Za-z]{1,6})\s.*?\b(\d{8})-(.+)$/gm;
const IMPORTES_ORIGINAL = /^\d+\.\d{6}\s+(\d+\.\d{2})\s+(\d+\.\d{2})\s*$/gm;

function conceptosOriginales(texto: string): ConceptoCrudo[] {
  const filas = [...texto.matchAll(CONCEPTO_ORIGINAL)];
  const importes = [...texto.matchAll(IMPORTES_ORIGINAL)];
  if (filas.length === 0 || filas.length !== importes.length) return [];
  return filas.map((f, i) => ({
    clave: f[3], descripcion: f[4].trim(), cantidad: f[1], unidad: f[2],
    importe: centavos(importes[i][2]), iva: centavos(importes[i][1]),
  }));
}

// Tabla de conceptos: un renglón con la clave de producto (8 dígitos) y sus números. La cantidad, el precio y el
// importe se reconocen porque cantidad × precio = importe; si no cuadra ninguno, el importe es el último número.
function conceptosDeTabla(lineas: string[]): ConceptoCrudo[] {
  const conceptos: ConceptoCrudo[] = [];
  for (const linea of lineas) {
    const clave = linea.match(/(?<![\d.,-])(\d{8})(?![\d.,])/);
    if (!clave || /folio|certificado|serie|no\.\s*de|cuenta|tel/i.test(linea)) continue;
    const resto = linea.slice(0, clave.index) + " \t " + linea.slice(clave.index! + 8);
    const numeros = [...resto.matchAll(/(?<![\w.,])\$?\s?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(?![\w.,]*\w|\s*%)/g)]
      .map((m) => ({ texto: m[1], valor: Number(m[1].replace(/,/g, "")) }));
    if (numeros.length < 2) continue;
    let cantidad: string | undefined;
    let importe: number | undefined;
    let iva: number | undefined;
    buscar: for (let a = 0; a < numeros.length; a++) {
      for (let b = a + 1; b < numeros.length; b++) {
        for (let c = b + 1; c < numeros.length; c++) {
          if (Math.abs(numeros[a].valor * numeros[b].valor - numeros[c].valor) <= 0.011 && /\.\d{2}/.test(numeros[c].texto)) {
            cantidad = numeros[a].texto.replace(/,/g, "");
            importe = Math.round(numeros[c].valor * 100);
            const siguiente = numeros[c + 1];
            if (siguiente && Math.abs(siguiente.valor - numeros[c].valor * 0.16) <= 0.011) iva = Math.round(siguiente.valor * 100);
            break buscar;
          }
        }
      }
    }
    if (importe === undefined) {
      const conDecimales = numeros.filter((n) => /\.\d{2}$/.test(n.texto));
      if (conDecimales.length === 0) continue;
      importe = Math.round(conDecimales[conDecimales.length - 1].valor * 100);
      cantidad = numeros[0].texto.replace(/,/g, "");
    }
    const textos = (linea.includes("\t") ? celdas(resto) : resto.split(/\s(?=\$?\s?\d[\d,.]*\s)|(?<=\d)\s+(?=[A-Za-zÁÉÍÓÚÑ])/))
      .map((t) => t.replace(/^[\s$|:-]+|[\s$|:-]+$/g, ""));
    const descripcion = textos
      .filter((t) => /[A-Za-zÁÉÍÓÚÑáéíóúñ]{3}/.test(t))
      .sort((a, b) => b.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, "").length - a.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, "").length)[0];
    const unidad = resto.match(/(?<![\w.])([A-Z][A-Z0-9]{1,2})(?![\w.])/)?.[1] ?? null;
    conceptos.push({
      clave: clave[1],
      descripcion: (descripcion ?? "").replace(/^\d+[\d.,]*\s+|\s+\$?\d[\d.,]*$/g, "").replace(/^[A-Z][A-Z0-9]{1,2}\s+(?=\S{3})/, "").trim() || "Sin descripción",
      cantidad: cantidad ?? "1", unidad, importe,
      iva,
    });
  }
  return conceptos;
}

// Conceptos en ficha: "Clave: 80101500", "Descripción: ...", "Cantidad: 2", "Importe: 1,000.00", uno tras otro.
function conceptosDeFicha(texto: string): ConceptoCrudo[] {
  const inicio = /clave\s*(?:de\s*)?(?:prod\w*\.?(?:\s*(?:o|y|\/)?\s*serv\w*\.?)?|sat)?\s*:?\s*(\d{8})(?!\d)/gi;
  const marcas = [...texto.matchAll(inicio)];
  const conceptos: ConceptoCrudo[] = [];
  marcas.forEach((m, i) => {
    const bloque = texto.slice(m.index, marcas[i + 1]?.index ?? m.index + 600);
    const importe = bloque.match(/importe\s*:?\s*\$?\s?((?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2})/i)?.[1];
    if (!importe) return;
    conceptos.push({
      clave: m[1],
      descripcion: bloque.match(/descripci[oó]n\s*:?[ \t]*([^\t\n]+)/i)?.[1]?.trim() ?? "Sin descripción",
      cantidad: bloque.match(/cantidad\s*:?\s*(\d+(?:\.\d+)?)/i)?.[1] ?? "1",
      unidad: bloque.match(/unidad\s*:?\s*([A-Za-z0-9]{1,6})\b/i)?.[1] ?? null,
      importe: centavos(importe),
    });
  });
  return conceptos;
}

// Reparte el IVA entre los conceptos: el que traiga su renglón; si no, al 16 % cuando el total de IVA lo es;
// si no, busca qué conceptos van al 16 % y cuáles a tasa 0. Devuelve false si no pudo repartirlo.
function repartirIva(conceptos: ConceptoCrudo[], ivaTotal: number | undefined): boolean {
  if (conceptos.every((c) => c.iva !== undefined)) return true;
  if (ivaTotal === undefined) return false;
  if (ivaTotal === 0) {
    conceptos.forEach((c) => (c.iva = 0));
    return true;
  }
  // El IVA de cada concepto se redondea por separado: la suma de esos redondeos debe dar el IVA del comprobante
  // (se tolera un centavo, por los que redondean una sola vez sobre la base).
  const al16 = (subconjunto: ConceptoCrudo[]) =>
    Math.abs(subconjunto.reduce((s, c) => s + Math.round(c.importe * 0.16), 0) - ivaTotal) <= 1;
  let gravados: ConceptoCrudo[] | undefined = al16(conceptos) ? conceptos : undefined;
  if (!gravados && conceptos.length <= 12) {
    for (let mascara = 1; mascara < (1 << conceptos.length) - 1 && !gravados; mascara++) {
      const sub = conceptos.filter((_, i) => mascara & (1 << i));
      if (al16(sub)) gravados = sub;
    }
  } else if (!gravados) {
    // Muchos conceptos: se prueba quitando hasta tres (los de tasa 0 o exentos).
    const n = conceptos.length;
    for (let a = 0; a < n && !gravados; a++) {
      for (let b = a; b < n && !gravados; b++) {
        for (let c = b; c < n && !gravados; c++) {
          const sub = conceptos.filter((_, i) => i !== a && i !== b && i !== c);
          if (al16(sub)) gravados = sub;
        }
      }
    }
  }
  if (!gravados) return false;
  let resto = ivaTotal;
  conceptos.forEach((c) => (c.iva = 0));
  gravados.forEach((c, i) => {
    c.iva = i === gravados.length - 1 ? resto : Math.round(c.importe * 0.16);
    resto -= c.iva;
  });
  return true;
}

const TIPOS: Record<string, string> = { INGRESO: "I", EGRESO: "E", TRASLADO: "T", PAGO: "P", NOMINA: "N" };

// Lee la factura del texto. `tolerante`: texto de OCR (acepta letras confundidas con dígitos en UUID y RFC).
export function leerFacturaTexto(texto: string, opciones: { tolerante?: boolean } = {}): LecturaFactura {
  const tolerante = opciones.tolerante ?? false;
  const lineas = texto.split(/\r?\n/).map((l) => l.replace(/[  ]+/g, " ").trimEnd());
  const plano = lineas.join("\n");
  const pendientes: Pendiente[] = [];
  const inferidos: CampoLectura[] = [];
  const normalizados: CampoLectura[] = [];
  const crudos: LecturaFactura["crudos"] = {};
  const falta = (error: string): LecturaFactura => ({ cfdi: null, error, pendientes, inferidos, crudos, cuadra: null, normalizados });

  // UUID: el que sigue a "Folio fiscal" o "UUID"; si no, el primero del documento.
  let uuid: string | undefined;
  const exactos = [...plano.matchAll(UUID_EXACTO)];
  const conEtiqueta = (lista: RegExpMatchArray[]) =>
    lista.find((m) => /(folio\s*fiscal|uuid)[^\n]{0,25}$/i.test(plano.slice(Math.max(0, m.index! - 40), m.index))) ?? lista[0];
  const exacto = conEtiqueta(exactos);
  if (exacto) {
    uuid = exacto[0].toUpperCase();
    crudos.uuid_fiscal = exacto[0];
    if (exactos.length > 1 && exacto === exactos[0] && !/(folio\s*fiscal|uuid)/i.test(plano.slice(Math.max(0, exacto.index! - 40), exacto.index))) {
      inferidos.push("uuid_fiscal");
    }
  } else if (tolerante) {
    const dudoso = conEtiqueta([...plano.matchAll(UUID_TOLERANTE)]);
    if (dudoso) {
      const partes = dudoso[0].replace(/\s/g, "").split(/[-–—_~.]/);
      uuid = partes.map(aDigitos).join("-");
      crudos.uuid_fiscal = dudoso[0];
      normalizados.push("uuid_fiscal");
    }
  }
  if (!uuid) return falta("No se encontró el folio fiscal (UUID)");

  // RFC de emisor y receptor.
  const hallados = rfcsConRol(lineas, tolerante);
  const { emisor, receptor, inferido: rfcInferido } = elegirRfcs(hallados);
  if (!emisor || !receptor) return falta("No se encontraron los RFC del emisor y del receptor");
  crudos.rfc_emisor = emisor.crudo;
  crudos.rfc_receptor = receptor.crudo;
  if (rfcInferido) inferidos.push("rfc_emisor", "rfc_receptor");
  if (emisor.crudo.toUpperCase() !== emisor.rfc) normalizados.push("rfc_emisor");
  if (receptor.crudo.toUpperCase() !== receptor.rfc) normalizados.push("rfc_receptor");

  // Importes: por etiqueta; si no hay, el total es el mayor importe que es suma de otros dos (subtotal + IVA).
  const subtotalLeido = montoConEtiqueta(lineas, /\bsub\s*-?\s*total\b/);
  const sinSubtotal = lineas.map((l) => l.replace(/\bsub\s*-?\s*total\b/gi, (m) => "#".repeat(m.length)));
  const totalLeido = montoConEtiqueta(sinSubtotal, /(?<![#\w])total(?!\s*(?:de\s|con\s|impuestos|iva|traslad|retenc|en\s+letra|descuento)|\w)(?:\s*a\s*pagar|\s*neto)?/, true)
    ?? montoConEtiqueta(sinSubtotal, /\b(?:importe\s+total|neto\s+a\s+pagar|gran\s+total)\b/, true);
  const ivaLeido = montoConEtiqueta(lineas, /\b(?:I\.?V\.?A\.?(?!\s*reten)(?:\s*traslad\w*)?|impuestos?\s+traslad\w*|total\s+(?:de\s+)?impuestos\s+traslad\w*)/);
  const ivaRetenido = montoConEtiqueta(lineas, /\b(?:I\.?V\.?A\.?\s*reten\w*|reten\w*\.?\s*(?:de\s*)?I\.?V\.?A\.?)/);
  const isrRetenido = montoConEtiqueta(lineas, /\b(?:I\.?S\.?R\.?\s*reten\w*|reten\w*\.?\s*(?:de\s*)?I\.?S\.?R\.?)/);
  const descuento = montoConEtiqueta(lineas, /\bdescuentos?\b/);

  let total = totalLeido?.centavos;
  let subtotal = subtotalLeido?.centavos;
  let iva = ivaLeido?.centavos;
  if (total === undefined) {
    const montos = [...new Set([...plano.matchAll(MONTO)].map((m) => centavos(m[1])))];
    for (const t of [...montos].sort((a, b) => b - a)) {
      const par = montos.find((a) => montos.some((b) => a !== b && a + b === t && a > 0 && b > 0));
      if (par !== undefined) {
        total = t;
        subtotal ??= Math.max(par, t - par);
        iva ??= t - subtotal;
        inferidos.push("total");
        break;
      }
    }
  } else {
    crudos.total = totalLeido!.crudo;
  }
  if (total === undefined) return falta("No se encontró el total");
  if (subtotalLeido) crudos.subtotal = subtotalLeido.crudo;

  const retenciones = (ivaRetenido?.centavos ?? 0) + (isrRetenido?.centavos ?? 0);
  let cuadra: boolean | null = null;
  if (subtotal !== undefined) {
    const esperado = subtotal - (descuento?.centavos ?? 0) + (iva ?? 0) - retenciones;
    if (iva === undefined && Math.abs(Math.round(subtotal * 1.16) - retenciones - total) <= 1) {
      iva = total + retenciones - subtotal;
      cuadra = true;
    } else if (iva === undefined && esperado !== total) {
      cuadra = null;
    } else {
      cuadra = Math.abs(esperado - total) <= 1;
    }
  } else {
    // Sin subtotal impreso: se deduce del total y el IVA si lo hay; si no, queda pendiente con el total como provisional.
    if (iva !== undefined) {
      subtotal = total - iva + retenciones;
      inferidos.push("subtotal");
    } else {
      subtotal = total;
      pendientes.push({ campo: "subtotal", motivo: "no se encontró el subtotal" });
    }
  }

  // Fechas.
  const fechas = fechasEn(plano);
  const emision = fechaTras(plano, fechas, /fecha(?:\s*y\s*hora)?(?:\s*de)?\s*(?:emisi[oó]n|expedici[oó]n|elaboraci[oó]n)\s*:?/)
    ?? fechaTras(plano, fechas, /(?<!\w)fecha\s*(?:y\s*hora\s*)?:/, 30)
    ?? fechaTras(plano, fechas, /lugar,?\s*fecha\s*y\s*hora\s*de\s*emisi[oó]n\s*:?/, 80);
  const timbrado = fechaTras(plano, fechas, /fecha(?:\s*y)?(?:\s*hora)?(?:\s*de)?\s*(?:certificaci[oó]n|timbrado)(?:\s*(?:del\s*)?(?:SAT|CFDI))?\s*:?/);
  let emitidoEn = emision?.iso;
  let timbradoEn = timbrado?.iso;
  if (!emitidoEn && !timbradoEn) {
    const unica = fechas[0];
    if (!unica) return falta("No se encontró la fecha de emisión");
    emitidoEn = unica.iso;
    crudos.emitido_en = unica.crudo;
    inferidos.push("emitido_en");
  } else if (emision) {
    crudos.emitido_en = emision.crudo;
  }
  if (!emitidoEn) {
    emitidoEn = timbradoEn!;
    pendientes.push({ campo: "emitido_en", motivo: "no se encontró la fecha de emisión; se usa la de certificación" });
  }
  if (!timbradoEn) {
    timbradoEn = emitidoEn;
    pendientes.push({ campo: "timbrado_en", motivo: "no se encontró la fecha de timbrado" });
  } else {
    crudos.timbrado_en = timbrado!.crudo;
  }

  // Tipo de comprobante: la letra o la palabra.
  const tipoTexto = sinAcentos(plano).match(/(?:tipo\s*(?:de\s*)?comprobante|efecto(?:\s*del?\s*comprobante)?)\s*:?\s*(?:\(?([IEPTN])\)?(?![A-Za-z])|(ingreso|egreso|traslado|pago|nomina))/i);
  let tipo = tipoTexto?.[1]?.toUpperCase() ?? (tipoTexto?.[2] ? TIPOS[tipoTexto[2].toUpperCase()] : undefined);
  if (tipo) crudos.tipo_comprobante = tipoTexto![1] ?? tipoTexto![2];
  else {
    tipo = PROVISIONAL.tipo;
    pendientes.push({ campo: "tipo_comprobante", motivo: "no se encontró el tipo de comprobante" });
  }

  // Uso del CFDI: tras su etiqueta; si no, una clave de uso seguida de guion (diseño original).
  const usoConEtiqueta = plano.match(new RegExp(`uso\\s*(?:de|del)?\\s*CFDI\\s*:?\\s*\\(?(${USOS})\\b`, "i"))?.[1];
  const usoSuelto = usoConEtiqueta ? undefined : plano.match(new RegExp(`\\b(${USOS})\\s*-\\s*[A-Za-zÁÉÍÓÚáéíóúñÑ]`))?.[1];
  let uso = (usoConEtiqueta ?? usoSuelto)?.toUpperCase();
  if (uso) {
    crudos.uso_cfdi = uso;
    if (!usoConEtiqueta) inferidos.push("uso_cfdi");
  } else {
    uso = PROVISIONAL.uso;
    pendientes.push({ campo: "uso_cfdi", motivo: "no se encontró el uso del CFDI" });
  }

  const formaPago = plano.match(/forma\s*(?:de\s*)?pago\s*:?\s*(\d{2})\b/i)?.[1] ?? null;
  if (!formaPago) pendientes.push({ campo: "forma_pago", motivo: "no se encontró la forma de pago" });
  const metodoPago = (plano.match(/\b(PUE|PPD)\b/)?.[1] as "PUE" | "PPD" | undefined) ?? null;
  if (!metodoPago) pendientes.push({ campo: "metodo_pago", motivo: "no se encontró el método de pago" });
  const monedaLeida = plano.match(/moneda\s*:?\s*([A-Z]{3})\b/i)?.[1]?.toUpperCase();
  if (!monedaLeida) inferidos.push("moneda");

  // Nombres: tras su etiqueta; el del emisor, si no, el primer renglón (diseño original).
  const nombreTras = (etiqueta: RegExp) => {
    for (const l of lineas) {
      const m = l.match(etiqueta);
      const valor = m ? celdas(l.slice(m.index! + m[0].length))[0]?.replace(/\s*\bR\.?F\.?C\b.*$/i, "").trim() : undefined;
      if (valor && /[A-Za-zÁÉÍÓÚÑ]{2}/.test(valor) && !new RegExp(`^${RFC_FUENTE}$`).test(valor)) return valor;
    }
    return undefined;
  };
  let nombreEmisor = nombreTras(/(?:nombre\s*(?:del\s*)?emisor|raz[oó]n\s*social\s*(?:del\s*)?emisor|(?<!fiscal\s)(?<!rfc\s)\bemisor|expedido\s*por)\s*:[ \t]*/i);
  const nombreReceptor = nombreTras(/(?:nombre\s*(?:del\s*)?receptor|raz[oó]n\s*social\s*(?:del\s*)?receptor|(?<!fiscal\s)(?<!rfc\s)\breceptor|\bcliente|facturado\s*a)\s*:[ \t]*/i) ?? null;
  let nombreReceptorFinal = nombreReceptor;
  // Encabezados sin nombre al lado ("EMISOR ⇥ RECEPTOR", "CLIENTE"): el nombre va en el renglón siguiente, misma columna.
  for (let i = 0; i < lineas.length - 1 && (!nombreEmisor || !nombreReceptorFinal); i++) {
    const titulos = celdas(lineas[i]);
    if (!titulos.every((c) => rolesEn(c).length === 1 && c.replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ]/g, "").length <= 14)) continue;
    const abajo = celdas(lineas[i + 1]);
    if (abajo.length !== titulos.length) continue;
    titulos.forEach((c, k) => {
      const valor = abajo[k];
      if (!/[A-Za-zÁÉÍÓÚÑ]{2}/.test(valor) || new RegExp(RFC_FUENTE).test(valor.toUpperCase())) return;
      const rol = rolesEn(c)[0];
      if (rol === "emisor" && !nombreEmisor) nombreEmisor = valor;
      if (rol === "receptor" && !nombreReceptorFinal) nombreReceptorFinal = valor;
    });
  }
  if (!nombreEmisor) {
    // Diseño original: la razón social del emisor es el primer renglón (si no es un título).
    const primero = celdas(lineas.find((l) => l.trim()) ?? "")[0];
    if (primero && !/factura|comprobante|cfdi|recibo|emisor|receptor|cliente/i.test(primero)) {
      nombreEmisor = primero;
      inferidos.push("nombre_emisor");
    }
  }
  if (!nombreEmisor) pendientes.push({ campo: "nombre_emisor", motivo: "no se encontró el nombre del emisor" });
  if (!nombreReceptorFinal) pendientes.push({ campo: "nombre_receptor", motivo: "no se encontró el nombre del receptor" });
  if (nombreEmisor) crudos.nombre_emisor = nombreEmisor;
  if (nombreReceptorFinal) crudos.nombre_receptor = nombreReceptorFinal;

  // Conceptos: diseño original, tabla o ficha; el que dé una suma igual al subtotal, o el que más conceptos lea.
  const candidatos = [conceptosOriginales(plano), conceptosDeTabla(lineas), conceptosDeFicha(plano)].filter((c) => c.length > 0);
  const sumaDe = (c: ConceptoCrudo[]) => c.reduce((s, x) => s + x.importe, 0);
  let crudosConceptos = candidatos.find((c) => sumaDe(c) === subtotal) ?? candidatos.sort((a, b) => b.length - a.length)[0];
  let exclusion: string | null = null;
  let conceptos: ConceptoLeido[];
  if (!crudosConceptos) {
    pendientes.push({ campo: "conceptos", motivo: "no se pudieron leer los conceptos" });
    crudosConceptos = [];
    const impuestos: ImpuestoLeido[] = iva
      ? [{ tipo: "trasladado", impuesto: "IVA", tasa: Math.round((iva / subtotal) * 10000) / 10000, importe: dePesos(iva) }]
      : [];
    conceptos = [{
      clave_prod_serv: PROVISIONAL.clave, descripcion: DESCRIPCION_PENDIENTE, cantidad: "1", unidad: null,
      importe: dePesos(subtotal), objeto_impuesto: iva ? "02" : null, impuestos,
    }];
  } else {
    const repartido = repartirIva(crudosConceptos, iva);
    if (!repartido && iva) {
      // No se supo a qué conceptos corresponde el IVA: va completo al de mayor importe y queda pendiente.
      const mayor = [...crudosConceptos].sort((a, b) => b.importe - a.importe)[0];
      crudosConceptos.forEach((c) => (c.iva = c === mayor ? iva : 0));
      pendientes.push({ campo: "impuestos", motivo: "no se pudo repartir el IVA entre los conceptos" });
    }
    conceptos = crudosConceptos.map((c) => ({
      clave_prod_serv: c.clave, descripcion: c.descripcion, cantidad: c.cantidad, unidad: c.unidad,
      importe: dePesos(c.importe), objeto_impuesto: c.iva === undefined ? null : "02",
      impuestos: c.iva === undefined ? [] : [{
        tipo: "trasladado" as const, impuesto: "IVA" as const,
        tasa: c.iva === 0 ? 0 : Math.abs(c.iva - c.importe * 0.16) <= 1 ? 0.16 : Math.round((c.iva / c.importe) * 10000) / 10000,
        importe: dePesos(c.iva),
      }],
    }));
    if (sumaDe(crudosConceptos) !== subtotal) exclusion = "Los conceptos no suman el subtotal";
  }
  // Retenciones del comprobante: van en el primer concepto, con la tasa que resulta sobre el subtotal.
  for (const [impuesto, r] of [["IVA", ivaRetenido], ["ISR", isrRetenido]] as const) {
    if (!r || r.centavos === 0 || subtotal === 0) continue;
    conceptos[0].impuestos.push({ tipo: "retenido", impuesto, tasa: Math.round((r.centavos / subtotal) * 10000) / 10000, importe: dePesos(r.centavos) });
    if (!inferidos.includes("impuestos")) inferidos.push("impuestos");
  }

  return {
    cfdi: {
      factura: {
        uuid_fiscal: uuid,
        tipo_comprobante: tipo,
        rfc_emisor: emisor.rfc,
        nombre_emisor: nombreEmisor ?? null,
        rfc_receptor: receptor.rfc,
        nombre_receptor: nombreReceptorFinal,
        uso_cfdi: uso,
        forma_pago: formaPago,
        metodo_pago: metodoPago,
        subtotal: dePesos(subtotal),
        total: dePesos(total),
        moneda: monedaLeida ?? "MXN",
        emitido_en: emitidoEn,
        timbrado_en: timbradoEn,
        sello: selloEn(plano),
        regimen_receptor: sinAcentos(plano).match(/regimen\s*fiscal\s*(?:del\s*)?receptor\s*:?\s*(\d{3})/i)?.[1] ?? null,
        relacionados: [],
      },
      conceptos,
      exclusion,
      impuestosLocales: 0, // un PDF no se lee con su complemento de impuestos locales
    },
    pendientes, inferidos, crudos, cuadra, normalizados,
  };
}
