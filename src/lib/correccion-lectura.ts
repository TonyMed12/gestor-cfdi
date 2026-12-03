// E6 (RF-15, RF-18): corrección de los campos leídos de un PDF o un escaneo. Reglas que comparten la pantalla y la
// acción; las mismas validaciones están en la base (supabase/32-correccion-de-lectura.sql), aquí se dan mensajes
// claros antes. Sin dependencias, para probarlas solas (pruebas/correccion-lectura-reglas.test.mjs).
import type { CampoLectura } from "./lectura-factura.ts";

export type CampoCorregible = Exclude<CampoLectura, "conceptos" | "impuestos">;

type Regla = { etiqueta: string; ayuda: string; opcional?: boolean; mono?: boolean };

// Campos que se pueden corregir, en el orden en que se muestran.
export const CAMPOS_CORREGIBLES: Record<CampoCorregible, Regla> = {
  uuid_fiscal: { etiqueta: "UUID (folio fiscal)", ayuda: "36 caracteres: 8-4-4-4-12, con números y letras de la A a la F", mono: true },
  rfc_emisor: { etiqueta: "RFC del emisor", ayuda: "12 o 13 caracteres", mono: true },
  nombre_emisor: { etiqueta: "Nombre del emisor", ayuda: "Razón social como aparece en el documento", opcional: true },
  rfc_receptor: { etiqueta: "RFC del receptor", ayuda: "12 o 13 caracteres", mono: true },
  nombre_receptor: { etiqueta: "Nombre del receptor", ayuda: "Razón social como aparece en el documento", opcional: true },
  subtotal: { etiqueta: "Subtotal", ayuda: "Importe sin comas, con punto decimal: 1234.50", mono: true },
  total: { etiqueta: "Total", ayuda: "Importe sin comas, con punto decimal: 1234.50", mono: true },
  emitido_en: { etiqueta: "Fecha de emisión", ayuda: "AAAA-MM-DD HH:MM (hora del centro de México)", mono: true },
  timbrado_en: { etiqueta: "Fecha de timbrado", ayuda: "AAAA-MM-DD HH:MM (hora del centro de México)", mono: true },
  tipo_comprobante: { etiqueta: "Tipo de comprobante", ayuda: "I ingreso, E egreso, T traslado, P pago, N nómina", mono: true },
  uso_cfdi: { etiqueta: "Uso del CFDI", ayuda: "Clave del SAT: G03, S01, CP01...", mono: true },
  forma_pago: { etiqueta: "Forma de pago", ayuda: "Clave de dos dígitos: 01, 03, 99...", opcional: true, mono: true },
  metodo_pago: { etiqueta: "Método de pago", ayuda: "PUE o PPD", opcional: true, mono: true },
  moneda: { etiqueta: "Moneda", ayuda: "Clave de tres letras: MXN, USD...", mono: true },
};

export const esCorregible = (campo: string): campo is CampoCorregible => Object.hasOwn(CAMPOS_CORREGIBLES, campo);

const PATRONES: Partial<Record<CampoCorregible, RegExp>> = {
  uuid_fiscal: /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/,
  rfc_emisor: /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/,
  rfc_receptor: /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/,
  subtotal: /^\d{1,12}(\.\d{1,2})?$/,
  total: /^\d{1,12}(\.\d{1,2})?$/,
  tipo_comprobante: /^[IETPN]$/,
  uso_cfdi: /^[A-Z]{1,2}\d{2}$/,
  forma_pago: /^\d{2}$/,
  metodo_pago: /^(PUE|PPD)$/,
  moneda: /^[A-Z]{3}$/,
};

// Deja el valor como lo espera la base: sin espacios de más, en mayúsculas las claves, importes sin comas ni signo
// de pesos y fechas "AAAA-MM-DD HH:MM" o "DD/MM/AAAA HH:MM" como hora del centro de México.
export function normalizarCorreccion(campo: string, texto: string): { valor: string | null } | { error: string } {
  if (!esCorregible(campo)) return { error: "Ese campo no se puede corregir." };
  const regla = CAMPOS_CORREGIBLES[campo];
  let valor = texto.replace(/\s+/g, " ").trim();
  if (!valor) return regla.opcional ? { valor: null } : { error: `${regla.etiqueta}: no puede quedar vacío.` };

  if (campo === "nombre_emisor" || campo === "nombre_receptor") {
    return valor.length <= 300 ? { valor } : { error: `${regla.etiqueta}: máximo 300 caracteres.` };
  }
  if (campo === "emitido_en" || campo === "timbrado_en") {
    const m = valor.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/)
      ?? valor.match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})(?::(\d{2}))?$/)?.map((x, i, a) => (i === 1 ? a[3] : i === 3 ? a[1] : x));
    if (!m) return { error: `${regla.etiqueta}: la fecha se escribe como ${regla.ayuda}.` };
    const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? "00"}-06:00`;
    const fecha = new Date(iso);
    if (Number.isNaN(fecha.getTime()) || fecha.getTime() > Date.now() + 86_400_000 || Number(m[1]) < 2010) {
      return { error: `${regla.etiqueta}: la fecha no es válida.` };
    }
    return { valor: iso };
  }
  if (campo === "subtotal" || campo === "total") valor = valor.replace(/[$,\s]/g, "");
  else valor = valor.toUpperCase().replace(/\s/g, "");
  if (!PATRONES[campo]!.test(valor)) return { error: `${regla.etiqueta}: ${regla.ayuda}.` };
  if (campo === "subtotal" || campo === "total") valor = Number(valor).toFixed(2);
  return { valor };
}

// Traduce los errores de corregir_lectura y confirmar_lectura (script 32) a un mensaje para la persona.
export function mensajeErrorCorreccion(error: { code?: string; message?: string } | null | undefined): string {
  switch (error?.code) {
    case "CL001": return "Solo el administrador o el contador pueden corregir una lectura.";
    case "CL002": return "No hay una factura leída de este archivo.";
    case "CL003": return "La factura viene de un XML: sus datos no se corrigen.";
    case "CL004": return "El valor no es válido para ese campo.";
    case "CL005": return "El RFC del cliente debe ser el del emisor o el del receptor.";
    case "PC001": return "La factura es de un periodo cerrado: se requiere el motivo del cambio (al menos 5 letras).";
    case "23505": return "Este cliente ya tiene otra factura con ese UUID.";
    case "PGRST202": case "42883": return "No se pudo guardar la corrección. Debe avisarse a quien administra la instalación: falta actualizar la base de datos.";
    default: return "No se pudo guardar la corrección.";
  }
}

// Valor de un campo para mostrarlo y editarlo: las fechas en hora del centro de México, "AAAA-MM-DD HH:MM".
export function valorParaEditar(campo: string, valor: string | null): string {
  if (valor === null) return "";
  if (campo !== "emitido_en" && campo !== "timbrado_en") return valor;
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return valor;
  return fecha.toLocaleString("sv-SE", { timeZone: "America/Mexico_City" }).slice(0, 16);
}
