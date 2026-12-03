// E1. Valida un CFDI contra el esquema oficial del SAT (cfdv40.xsd y complementos) antes de leerlo.
// Los XSD están en esquemas/cfdi/ (los baja scripts/descargar-xsd.mjs) y se validan con libxml2
// compilado a WebAssembly (xmllint-wasm), sin red. Solo corre en el servidor.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { memoryPages, validateXML } from "xmllint-wasm";
import { leerCfdi, type CfdiLeido } from "./cfdi.ts";

const RAIZ = "cfdi40-completo.xsd";
const ESPACIO_CFDI40 = "http://www.sat.gob.mx/cfd/4";
const MAX_MOTIVOS = 3; // el motivo se guarda y se muestra en pantalla: con los primeros basta

// motivo: texto para el usuario. raizAjena: el nodo raíz no es un Comprobante 4.0 (lo explica mejor leerCfdi).
export type FallaXsd = { motivo: string; raizAjena: boolean };

type Archivo = { fileName: string; contents: Uint8Array };
let esquemas: { raiz: Archivo; importados: Archivo[] } | null = null;

// Los XSD pesan unos 10 MB (catálogos del SAT): se leen del disco una sola vez por proceso.
function cargarEsquemas() {
  if (esquemas) return esquemas;
  const carpeta = process.env.CFDI_XSD_DIR ?? join(process.cwd(), "esquemas", "cfdi");
  const archivos = readdirSync(carpeta)
    .filter((nombre) => nombre.endsWith(".xsd"))
    .map((nombre) => ({ fileName: nombre, contents: new Uint8Array(readFileSync(join(carpeta, nombre))) }));
  const raiz = archivos.find((a) => a.fileName === RAIZ);
  if (!raiz) throw new Error(`Falta ${RAIZ} en ${carpeta}. Corre: node scripts/descargar-xsd.mjs`);
  esquemas = { raiz, importados: archivos.filter((a) => a !== raiz) };
  return esquemas;
}

// Catálogos enormes (52 mil claves de producto, 95 mil códigos postales): cuando un valor no está, libxml2
// tarda más de seis segundos en redactar el error porque lista todo el catálogo. Esos atributos se revisan
// antes aquí, contra los mismos valores del XSD oficial.
const CATALOGOS_GRANDES: { tipo: string; atributos: string[] }[] = [
  { tipo: "c_ClaveProdServ", atributos: ["ClaveProdServ"] },
  { tipo: "c_CodigoPostal", atributos: ["LugarExpedicion", "DomicilioFiscalReceptor", "DomicilioFiscalACuentaTerceros"] },
];
const NODOS_CON_CATALOGO_GRANDE = "Comprobante|Receptor|Concepto|Parte|ACuentaTerceros";
let catalogosGrandes: Map<string, Set<string>> | null = null;

function cargarCatalogosGrandes() {
  if (catalogosGrandes) return catalogosGrandes;
  const catalogo = cargarEsquemas().importados.find((a) => a.fileName === "catCFDI.xsd");
  const texto = catalogo ? new TextDecoder().decode(catalogo.contents) : "";
  const cargados = new Map<string, Set<string>>();
  for (const { tipo, atributos } of CATALOGOS_GRANDES) {
    const inicio = texto.indexOf(`<xs:simpleType name="${tipo}">`);
    const fin = texto.indexOf("</xs:simpleType>", inicio);
    if (inicio < 0 || fin < 0) continue; // si el SAT cambia el archivo, ese catálogo lo revisa libxml2
    const valores = new Set(Array.from(texto.slice(inicio, fin).matchAll(/<xs:enumeration value="([^"]*)"/g), (m) => m[1]));
    for (const atributo of atributos) cargados.set(atributo, valores);
  }
  catalogosGrandes = cargados;
  return cargados;
}

function fallaDeCatalogoGrande(xml: string): FallaXsd | null {
  if (!xml.includes(ESPACIO_CFDI40)) return null;
  const catalogos = cargarCatalogosGrandes();
  const etiquetas = new RegExp(`<(?:[\\w.-]+:)?(${NODOS_CON_CATALOGO_GRANDE})\\s[^<>]*>`, "g");
  for (const etiqueta of xml.matchAll(etiquetas)) {
    for (const a of etiqueta[0].matchAll(/\s([A-Za-z]+)\s*=\s*"([^"]*)"/g)) {
      const valores = catalogos.get(a[1]);
      if (valores && !valores.has(a[2].trim())) {
        return {
          motivo: `No cumple el esquema oficial del CFDI 4.0: El atributo ${a[1]} del nodo ${etiqueta[1]} tiene el valor "${a[2].slice(0, 60)}", que no está en el catálogo del SAT`,
          raizAjena: false,
        };
      }
    }
  }
  return null;
}

const NO_ES_XML: FallaXsd = { motivo: "El archivo no es un XML válido", raizAjena: true };
const SIN_VALIDAR: FallaXsd = { motivo: "No se pudo validar el XML contra el esquema del SAT; es necesario volver a intentarlo", raizAjena: false };

const sinEspacio = (nombre: string) => nombre.replace(/^\{[^}]*\}/, "");
const esperados = (texto: string) => texto.split(",").map((n) => sinEspacio(n.trim())).filter(Boolean).join(", ");

// Traduce un mensaje de libxml2 a un motivo en español que nombra el nodo y el atributo.
// Devuelve null si el mensaje no es un incumplimiento (ver el caso del comodín).
export function traducirErrorXsd(mensaje: string): FallaXsd | null {
  // XML mal formado (o con entidades externas, que no se resuelven): libxml2 lo reporta como error de lectura.
  if (/parser error|namespace error|I\/O error/.test(mensaje)) return NO_ES_XML;
  const m = mensaje.replace(/^.*?Schemas validity error : /, "").trim();
  const falla = (motivo: string, raizAjena = false): FallaXsd => ({ motivo, raizAjena });

  let r = /^Element '([^']+)', attribute '([^']+)': (.*)$/.exec(m);
  if (r) {
    const sujeto = `El atributo ${sinEspacio(r[2])} del nodo ${sinEspacio(r[1])}`;
    const resto = r[3];
    const valor = /^(?:The value )?'([^']*)'/.exec(resto.replace(/^\[facet '[^']+'\] /, ""))?.[1];
    const conValor = valor === undefined ? "tiene un valor" : valor === "" ? "está vacío," : `tiene el valor "${valor.slice(0, 60)}",`;
    if (/is not allowed\.$/.test(resto)) return falla(`${sujeto} no está permitido en el CFDI 4.0`);
    if (resto.includes("[facet 'enumeration']")) return falla(`${sujeto} ${conValor} que no está en el catálogo del SAT`);
    if (resto.includes("[facet 'pattern']")) return falla(`${sujeto} ${conValor} que no tiene el formato que pide el SAT`);
    if (/\[facet '(minLength|maxLength|length)'\]/.test(resto)) return falla(`${sujeto} ${conValor} que no tiene la longitud permitida`);
    if (/\[facet '(minInclusive|maxInclusive|minExclusive|maxExclusive)'\]/.test(resto)) return falla(`${sujeto} ${conValor} que está fuera del rango permitido`);
    if (/\[facet '(fractionDigits|totalDigits)'\]/.test(resto)) return falla(`${sujeto} ${conValor} que tiene más dígitos o decimales de los permitidos`);
    return falla(`${sujeto} ${conValor} que no es válido`);
  }

  r = /^Element '([^']+)': (.*)$/.exec(m);
  if (r) {
    const nodo = sinEspacio(r[1]);
    const resto = r[2];
    const atributo = /^The attribute '([^']+)' is required but missing\.$/.exec(resto)?.[1];
    if (atributo) return falla(`Falta el atributo obligatorio ${sinEspacio(atributo)} en el nodo ${nodo}`);
    // Complemento o addenda sin esquema en esquemas/cfdi/: no se puede revisar, pero tampoco es un error del CFDI.
    if (resto.includes("demanded by the strict wildcard")) return null;
    if (resto.includes("for the validation root")) return falla(`El nodo raíz ${nodo} no es un Comprobante de CFDI 4.0`, true);
    const lista = /Expected is (?:one of )?\( (.*) \)\.$/.exec(resto)?.[1];
    if (resto.startsWith("This element is not expected.")) {
      return falla(`El nodo ${nodo} no va en ese lugar${lista ? ` (se esperaba ${esperados(lista)})` : ""}`);
    }
    if (resto.startsWith("Missing child element(s).")) {
      return falla(`Al nodo ${nodo} le faltan nodos obligatorios${lista ? ` (${esperados(lista)})` : ""}`);
    }
    return falla(`El nodo ${nodo} no cumple el esquema`);
  }
  return falla("El archivo no cumple el esquema");
}

// Junta los incumplimientos de un archivo en un solo motivo. Un atributo con valor inválido produce dos
// mensajes de libxml2 (la regla que rompe y "no es un valor válido"): solo se conserva el primero.
function motivoDe(mensajes: string[]): FallaXsd | null {
  const fallas: FallaXsd[] = [];
  const vistos = new Set<string>();
  for (const mensaje of mensajes) {
    const f = traducirErrorXsd(mensaje);
    if (!f) continue;
    const clave = /^El atributo \S+ del nodo \S+/.exec(f.motivo)?.[0] ?? f.motivo;
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    fallas.push(f);
  }
  if (fallas.length === 0) return null;
  if (fallas.includes(NO_ES_XML)) return NO_ES_XML;
  const extra = fallas.length - MAX_MOTIVOS;
  return {
    motivo: `No cumple el esquema oficial del CFDI 4.0: ${fallas.slice(0, MAX_MOTIVOS).map((f) => f.motivo).join("; ")}${
      extra > 0 ? ` (y ${extra} más)` : ""
    }`,
    raizAjena: fallas.some((f) => f.raizAjena),
  };
}

async function correr(xmls: { fileName: string; contents: string }[]): Promise<Map<string, FallaXsd | null>> {
  const { raiz, importados } = cargarEsquemas();
  const r = await validateXML({
    xml: xmls,
    schema: [raiz],
    preload: importados,
    // Compilar los catálogos (claves de producto, códigos postales) necesita más que los 32 MiB por defecto.
    initialMemoryPages: 64 * memoryPages.MiB,
    maxMemoryPages: 2 * memoryPages.GiB,
  });
  const porArchivo = new Map<string, string[]>();
  for (const e of r.errors) {
    if (!e.loc) continue;
    porArchivo.set(e.loc.fileName, [...(porArchivo.get(e.loc.fileName) ?? []), e.message]);
  }
  return new Map(xmls.map((x) => [x.fileName, motivoDe(porArchivo.get(x.fileName) ?? [])]));
}

// Valida varios XML en una sola corrida (los esquemas se compilan una vez: ~0.4 s, casi todo fijo).
// Devuelve, en el mismo orden, null si cumple o la falla con su motivo.
export async function validarXsd(xmls: string[]): Promise<(FallaXsd | null)[]> {
  // E1 se puede apagar en una emergencia (por ejemplo, un catálogo del SAT desactualizado) con VALIDAR_XSD=no.
  if (process.env.VALIDAR_XSD === "no") return xmls.map(() => null);
  if (xmls.length === 0) return [];
  const archivos = xmls.map((xml, i) => ({ fileName: `cfdi_${i}.xml`, contents: xml.replace(/^\uFEFF/, "") }));
  try {
    const previas = archivos.map((a) => fallaDeCatalogoGrande(a.contents));
    const pendientes = archivos.filter((_, i) => !previas[i]);
    const r = pendientes.length ? await correr(pendientes) : new Map<string, FallaXsd | null>();
    return archivos.map((a, i) => previas[i] ?? r.get(a.fileName) ?? null);
  } catch (error) {
    // Si libxml2 se detiene con un archivo, tumba la corrida completa: se repite uno por uno.
    if (xmls.length > 1) {
      const salida: (FallaXsd | null)[] = [];
      for (const xml of xmls) salida.push((await validarXsd([xml]))[0]);
      return salida;
    }
    // No se acepta sin validar: queda con error y se puede reintentar la lectura.
    console.error("validarXsd:", error instanceof Error ? error.message.slice(0, 500) : error);
    return [SIN_VALIDAR];
  }
}

// Lectura completa de un XML subido: primero el esquema oficial (E1) y luego las reglas de leerCfdi
// (versión, timbre, sumas). Si no es un CFDI 4.0, el motivo de leerCfdi es más claro que el del esquema.
export async function leerCfdiValidado(xml: string): Promise<CfdiLeido | { error: string }> {
  const leido = leerCfdi(xml);
  // Un XML que no declara el espacio de nombres del CFDI 4.0 no se manda a validar: leerCfdi ya dice por qué.
  if ("error" in leido && !xml.includes(ESPACIO_CFDI40)) return leido;
  const [falla] = await validarXsd([xml]);
  if (!falla) return leido;
  if (falla.raizAjena && "error" in leido) return leido;
  return { error: falla.motivo };
}
