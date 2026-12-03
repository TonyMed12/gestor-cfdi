// E6 (RF-15): confianza de cada campo leído de un PDF o de un escaneo, de 0 a 100.
// - Texto de PDF: alta si el campo traía su etiqueta; media si se dedujo; 0 si quedó pendiente.
// - OCR: la confianza que da tesseract a las palabras del campo, ajustada con comprobaciones propias del CFDI
//   (el total cuadra con subtotal e impuestos, el dígito verificador del RFC, letras corregidas en el UUID).
// Sin dependencias, para probarlo solo (pruebas/confianza.test.mjs).
import { rfcConDigitoValido, type CampoLectura, type LecturaFactura } from "./lectura-factura.ts";

export type Palabra = { texto: string; confianza: number };

export type Correccion = { por: string; nombre: string | null; en: string; anterior: string | null };

export type CampoConfianza = {
  valor: string | null;
  confianza: number;
  motivo?: string;         // por qué es baja o está pendiente
  pendiente?: boolean;     // no se encontró: el valor guardado es provisional
  corregido?: Correccion;  // quién lo corrigió y cuándo (E6)
};

export type CamposLectura = Partial<Record<CampoLectura, CampoConfianza>>;

// Por debajo de esto el campo se marca para revisar.
export const CONFIANZA_MINIMA = 85;
export const esBaja = (c: CampoConfianza | undefined) => !!c && !c.corregido && (c.pendiente === true || c.confianza < CONFIANZA_MINIMA);

const CONFIANZA_TEXTO = { conEtiqueta: 99, inferido: 70 };

// Para comparar lo leído con las palabras del OCR: sin signos y con las letras que se confunden con dígitos igualadas.
const esqueleto = (t: string) =>
  t.toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Z0-9]/g, "")
    .replace(/[OQ]/g, "0").replace(/[IL]/g, "1").replace(/S/g, "5").replace(/Z/g, "2").replace(/G/g, "6");

// Confianza de un texto según las palabras del OCR que lo forman: la menor de sus palabras. null si no se ubicó.
export function confianzaDeTexto(palabras: Palabra[], crudo: string | undefined | null): number | null {
  if (!crudo) return null;
  let minima: number | null = null;
  for (const trozo of crudo.split(/\s+/)) {
    const clave = esqueleto(trozo);
    if (!clave) continue;
    let mejor: number | null = null;
    for (const p of palabras) {
      const e = esqueleto(p.texto);
      if (!e) continue;
      // Igual, o pegada a otra cosa ("RFC:EKU9003173C9"), o un trozo largo del dato (un UUID partido en dos palabras).
      // Los trozos cortos no cuentan: "16.00" no es parte de "116.00".
      if (e === clave || (clave.length >= 6 && e.includes(clave)) || (e.length >= 8 && clave.includes(e))) {
        mejor = Math.max(mejor ?? 0, p.confianza);
      }
    }
    if (mejor !== null) minima = Math.min(minima ?? 100, mejor);
  }
  return minima === null ? null : Math.round(minima);
}

const MOTIVO_DEDUCIDO = "se dedujo sin una etiqueta clara. Podría existir alguna variación respecto al archivo original";
const MOTIVO_BAJA = "el OCR no está seguro de este dato";

// Confianza de cada campo de la lectura. `palabras`: las del OCR (solo en escaneos e imágenes).
export function evaluarCampos(lectura: LecturaFactura, origen: "texto" | "ocr", palabras: Palabra[] = []): CamposLectura {
  if (!lectura.cfdi) return {};
  const f = lectura.cfdi.factura;
  const valores: Record<CampoLectura, string | null> = {
    uuid_fiscal: f.uuid_fiscal, rfc_emisor: f.rfc_emisor, rfc_receptor: f.rfc_receptor,
    nombre_emisor: f.nombre_emisor, nombre_receptor: f.nombre_receptor,
    total: f.total, subtotal: f.subtotal, emitido_en: f.emitido_en, timbrado_en: f.timbrado_en,
    tipo_comprobante: f.tipo_comprobante, uso_cfdi: f.uso_cfdi, forma_pago: f.forma_pago, metodo_pago: f.metodo_pago,
    moneda: f.moneda, conceptos: String(lectura.cfdi.conceptos.length), impuestos: null,
  };
  const media = palabras.length ? Math.round(palabras.reduce((s, p) => s + p.confianza, 0) / palabras.length) : 0;
  const campos: CamposLectura = {};
  for (const campo of Object.keys(valores) as CampoLectura[]) {
    const pendiente = lectura.pendientes.find((p) => p.campo === campo);
    if (pendiente) {
      campos[campo] = { valor: valores[campo], confianza: 0, pendiente: true, motivo: pendiente.motivo };
      continue;
    }
    if (campo === "impuestos") continue;
    const inferido = lectura.inferidos.includes(campo);
    if (origen === "texto") {
      campos[campo] = inferido
        ? { valor: valores[campo], confianza: CONFIANZA_TEXTO.inferido, motivo: MOTIVO_DEDUCIDO }
        : { valor: valores[campo], confianza: CONFIANZA_TEXTO.conEtiqueta };
      continue;
    }
    let confianza = confianzaDeTexto(palabras, lectura.crudos[campo] ?? valores[campo]) ?? media;
    let motivo: string | undefined = confianza < CONFIANZA_MINIMA ? MOTIVO_BAJA : undefined;
    if (inferido && confianza > CONFIANZA_TEXTO.inferido) {
      confianza = CONFIANZA_TEXTO.inferido;
      motivo = MOTIVO_DEDUCIDO;
    }
    campos[campo] = { valor: valores[campo], confianza, motivo };
  }
  if (origen === "ocr") {
    // Comprobaciones propias del CFDI: suben o bajan la confianza del OCR.
    for (const campo of ["rfc_emisor", "rfc_receptor"] as const) {
      const c = campos[campo]!;
      if (lectura.normalizados.includes(campo)) {
        c.confianza = Math.min(c.confianza, 60);
        c.motivo = "se corrigieron letras que el OCR confunde con números";
      } else if (rfcConDigitoValido(c.valor!)) {
        // El dígito verificador descarta nueve de cada diez errores, no todos: solo respalda una lectura que el OCR
        // ya daba por razonable. Una lectura dudosa (o releída) con dígito válido sigue marcada.
        if (c.confianza >= 70) {
          if (c.confianza < 90) c.confianza = 90;
          delete c.motivo;
        } else {
          c.motivo = MOTIVO_BAJA;
        }
      } else if (c.confianza >= CONFIANZA_MINIMA) {
        c.confianza = 70;
        c.motivo = "el dígito verificador del RFC no coincide";
      }
    }
    const uuid = campos.uuid_fiscal!;
    if (lectura.normalizados.includes("uuid_fiscal")) {
      uuid.confianza = Math.min(uuid.confianza, 60);
      uuid.motivo = "se corrigieron letras que el OCR confunde con números";
    }
    for (const campo of ["total", "subtotal"] as const) {
      const c = campos[campo];
      if (!c || c.pendiente) continue;
      if (lectura.cuadra === true) {
        if (c.confianza < 92) c.confianza = 92;
        delete c.motivo;
      } else if (lectura.cuadra === false) {
        c.confianza = Math.min(c.confianza, 50);
        c.motivo = "no cuadra con el subtotal y los impuestos";
      }
    }
  } else if (lectura.cuadra === false) {
    for (const campo of ["total", "subtotal"] as const) {
      const c = campos[campo];
      if (c && !c.pendiente) {
        c.confianza = Math.min(c.confianza, 60);
        c.motivo = "no cuadra con el subtotal y los impuestos";
      }
    }
  }
  return campos;
}

// Campos que conviene revisar, en palabras: "UUID, total".
export const ETIQUETA_CAMPO: Record<CampoLectura, string> = {
  uuid_fiscal: "UUID", rfc_emisor: "RFC del emisor", rfc_receptor: "RFC del receptor",
  nombre_emisor: "nombre del emisor", nombre_receptor: "nombre del receptor",
  total: "total", subtotal: "subtotal", emitido_en: "fecha de emisión", timbrado_en: "fecha de timbrado",
  tipo_comprobante: "tipo de comprobante", uso_cfdi: "uso del CFDI", forma_pago: "forma de pago",
  metodo_pago: "método de pago", moneda: "moneda", conceptos: "conceptos", impuestos: "impuestos",
};

export function camposBajos(campos: CamposLectura): CampoLectura[] {
  return (Object.keys(campos) as CampoLectura[]).filter((c) => esBaja(campos[c]));
}

// ---------- T5: confirmación automática de la lectura ----------
// Confirmar es dar por buena la LECTURA; la clasificación la sigue aprobando el contador (RN-05).

export type PoliticaConfirmacion = { auto: boolean; umbral: number };
export const POLITICA_POR_OMISION: PoliticaConfirmacion = { auto: false, umbral: 90 };

export const CAMPOS_CLAVE = ["uuid_fiscal", "rfc_emisor", "rfc_receptor", "emitido_en", "total"] as const;

const confianzaDe = (c: CampoConfianza | undefined) => (!c ? 0 : c.corregido ? 100 : c.pendiente ? 0 : c.confianza);

// La menor confianza de los campos clave. null: no hay ningún campo leído.
export function confianzaMinima(campos: CamposLectura): number | null {
  if (!CAMPOS_CLAVE.some((c) => campos[c])) return null;
  return Math.min(...CAMPOS_CLAVE.map((c) => confianzaDe(campos[c])));
}

// Con el interruptor apagado, toda lectura de PDF o foto queda por confirmar (con el motivo que ya hubiera).
// Encendido, se confirma sola solo si los campos clave llegan al umbral, no falta ningún campo y la imagen sirve.
export function decidirConfirmacion(
  politica: PoliticaConfirmacion,
  lectura: { campos: CamposLectura; pendientes: string[]; calidadSuficiente: boolean; motivoPrevio: string | null },
): { porConfirmar: string | null; automatica: boolean } {
  if (!politica.auto) {
    return {
      porConfirmar: lectura.motivoPrevio ?? "La confirmación automática está apagada: los datos deben compararse con el documento",
      automatica: false,
    };
  }
  const motivos: string[] = [];
  const bajos = CAMPOS_CLAVE.filter((c) => confianzaDe(lectura.campos[c]) < politica.umbral);
  if (bajos.length > 0) {
    motivos.push(`Por debajo del ${politica.umbral} %: ${bajos.map((c) => `${ETIQUETA_CAMPO[c]} (${confianzaDe(lectura.campos[c])} %)`).join(", ")}`);
  }
  if (lectura.pendientes.length > 0) motivos.push(`No se pudo leer: ${lectura.pendientes.join(", ")}`);
  if (!lectura.calidadSuficiente) motivos.push("La calidad de la imagen no es suficiente");
  return motivos.length > 0
    ? { porConfirmar: motivos.join(". "), automatica: false }
    : { porConfirmar: null, automatica: true };
}

// Lo que se muestra junto a un archivo o una factura leída de PDF o imagen.
export function textoConfianza(minima: number | null, automatica: boolean): string | null {
  if (minima === null) return automatica ? "Confirmada automáticamente" : null;
  return automatica ? `Confirmada automáticamente (${minima} %)` : `Confianza de la lectura: ${minima} %`;
}
