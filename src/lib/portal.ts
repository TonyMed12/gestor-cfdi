// Portal del cliente (G8, RN-08): lo que el cliente ve de cada archivo. Reglas sin dependencias, para probarlas solas
// (pruebas/portal.test.mjs). La base ya entrega solo cuatro estados (script 35, portal_archivos); aquí se ponen en
// palabras del cliente, sin términos internos del despacho (clasificación, sugerencias, revisión).

export type EstadoPortal = "recibido" | "leyendo" | "listo" | "error";
export type ArchivoPortal = { id: string; nombre: string; tipo: string; estado: EstadoPortal; motivo: string | null; recibido: string };
export type VistaArchivo = { etiqueta: string; variante: "neutral" | "success" | "warn"; detalle: string };

// Por si llega un estado interno (base sin el script 35 al día): nunca se muestra tal cual.
export function estadoPortal(estado: string): EstadoPortal {
  if (estado === "recibido" || estado === "leyendo" || estado === "error") return estado;
  return "listo"; // por_revisar y clasificado: para el cliente, su archivo ya se recibió y se leyó
}

// Motivos de error del sistema, en palabras del cliente y con qué hacer. Lo que no se reconoce se resume: el texto
// interno no se muestra.
const MOTIVOS: [RegExp, string][] = [
  [/Rechazado por seguridad/i, "El archivo no pasó la revisión de seguridad. Debe enviarse el archivo original de la factura."],
  [/no es el emisor .* ni el receptor|RFC del cliente/i, "La factura es de otra empresa: el RFC del cliente no aparece como emisor ni como receptor."],
  [/Cancelada ante el SAT/i, "La factura aparece cancelada ante el SAT."],
  [/ya (existe|está|se registró)|duplicad|repetid/i, "Esta factura ya la habíamos recibido."],
  [/no es (un|una) (CFDI|factura)|XML|estructura|esquema|sello|timbre|versi[oó]n/i, "El archivo no es una factura (CFDI) válida o está incompleto. Debe descargarse de nuevo y volver a enviarse."],
  [/no se pudo (abrir|subir|leer)|ilegible/i, "No fue posible leer el archivo. Debe enviarse de nuevo; si es una foto, debe verse completa y nítida."],
  [/periodo cerrado/i, "La factura corresponde a un mes que el contador ya cerró. Conviene avisarle para que la revise."],
];
const MOTIVO_GENERAL = "No fue posible procesar este archivo. Debe enviarse de nuevo o avisarse al contador.";

export function motivoParaCliente(motivo: string | null): string {
  if (!motivo) return MOTIVO_GENERAL;
  return MOTIVOS.find(([patron]) => patron.test(motivo))?.[1] ?? MOTIVO_GENERAL;
}

const esCanceladaParaCliente = (motivo: string | null | undefined) => /^Cancelada ante el SAT$/i.test(motivo ?? "");

export function vistaDeArchivo(estado: string, motivo: string | null): VistaArchivo {
  switch (estadoPortal(estado)) {
    case "recibido": return { etiqueta: "Recibido", variante: "neutral", detalle: "Lo recibimos; en un momento lo leemos." };
    case "leyendo": return { etiqueta: "Leyendo", variante: "neutral", detalle: "Estamos leyendo el archivo." };
    case "error": return { etiqueta: esCanceladaParaCliente(motivo) ? "Cancelada" : "Con error", variante: "warn", detalle: motivoParaCliente(motivo) };
    default: return { etiqueta: "Listo", variante: "success", detalle: "Recibido y leído. El contador ya lo tiene." };
  }
}

// Resultado de una subida, en palabras del cliente: sin importes de impuestos, categorías ni avisos internos.
export function resultadoParaCliente(bien: boolean, texto: string): string {
  if (bien) return "Recibido";
  if (/^Rechazado por seguridad/i.test(texto) || /^Pasa de 20 MB$/.test(texto) || /^Solo se aceptan/.test(texto) || /^Tipo no permitido/.test(texto)) return texto;
  if (/Ya está en el repositorio/i.test(texto)) return "Esta factura ya la habíamos recibido.";
  return motivoParaCliente(texto);
}

const TIPOS: Record<string, string> = { xml: "XML", pdf: "PDF", imagen: "Imagen", zip: "ZIP" };
export const tipoParaCliente = (tipo: string) => TIPOS[tipo] ?? "Archivo";

// Conteos de la cabecera del portal.
export function resumenPortal(archivos: { estado: string; motivo?: string | null }[]) {
  const r = { total: archivos.length, listos: 0, enProceso: 0, conError: 0 };
  for (const a of archivos) {
    const e = estadoPortal(a.estado);
    if (e === "listo") r.listos++;
    else if (e === "error") { if (!esCanceladaParaCliente(a.motivo)) r.conError++; }
    else r.enProceso++;
  }
  return r;
}
