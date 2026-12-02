import "server-only";
import type { CfdiLeido } from "@/lib/cfdi";
import { leerFacturaTexto } from "@/lib/lectura-factura";

// La lectura vive en módulos que se prueban solos (E4):
// - src/lib/pdf-texto.ts: el texto del PDF (en el orden del archivo, o por posición para tablas y columnas);
// - src/lib/lectura-factura.ts: los datos de la factura a partir del texto, con varios diseños y varios conceptos;
// - src/lib/leer-documento.ts: lo anterior más OCR para escaneos (E5) y confianza por campo (E6).
export { leerTextoPdf, leerTextoPdfOrdenado } from "@/lib/pdf-texto";
export { selloEn } from "@/lib/lectura-factura";

// Lee los datos de la representación impresa de un CFDI a partir de su texto. Si faltan los datos mínimos
// (UUID, RFC, total o fecha), dice cuál. Los demás campos que no encuentre quedan con un valor provisional:
// para saber cuáles son (y mostrarlos como PENDIENTE), usa leerDocumento de src/lib/leer-documento.ts.
export function leerFacturaPdf(texto: string): CfdiLeido | { error: string } {
  const lectura = leerFacturaTexto(texto);
  return lectura.cfdi ?? { error: lectura.error ?? "No se pudo leer la factura del PDF" };
}

// Datos que la factura guardada no conserva, leídos del mismo PDF para mostrarlos como en el XML.
export type DatosAdicionalesPdf = {
  serie: string | null;
  folio: string | null;
  lugarExpedicion: string | null;
  regimenEmisor: string | null;
  valorUnitario: string | null;
  unidad: string | null;
};

export function datosAdicionalesPdf(texto: string): DatosAdicionalesPdf {
  const precio = texto.match(/^(\d+\.\d{6})\s+\d+\.\d{2}\s+\d+\.\d{2}\s*$/m)?.[1] ?? null;
  return {
    serie: texto.match(/SERIE:\s*([A-Za-z0-9]+)/i)?.[1] ?? null,
    folio: texto.match(/(?<!\w)FOLIO:\s*([A-Za-z0-9]+)/i)?.[1] ?? null,
    lugarExpedicion: texto.match(/LUGAR DE EXPEDICI[OÓ]N:?\s*(\d{5})/i)?.[1] ?? null,
    regimenEmisor: texto.match(/R[EÉ]GIMEN FISCAL(?: DEL)? EMISOR:\s*(\d{3})/i)?.[1] ?? null,
    valorUnitario: precio,
    unidad: texto.match(/^\d+\.\d{3}\s+([A-Za-z]{1,6})\s/m)?.[1] ?? null,
  };
}
