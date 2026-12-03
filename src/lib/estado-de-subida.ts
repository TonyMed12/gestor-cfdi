// C-06: la etiqueta de cada archivo subido dice en qué quedó, y nunca contradice su texto.
import type { Tono } from "@/components/ui/Insignia";

export function etiquetaDeSubida(bien: boolean, texto: string, tipo?: string): { texto: string; tono: Tono } {
  if (/Cancelada ante el SAT/i.test(texto)) return { texto: "Cancelada", tono: "aviso" };
  if (!bien) return { texto: "Con problema", tono: "error" };
  if (/aprobada automáticamente/i.test(texto)) return { texto: "Aprobada automáticamente", tono: "exito" };
  if (/por confirmar/i.test(texto)) return { texto: "Por confirmar", tono: "aviso" };
  if (/Guardado para revisión/i.test(texto)) return { texto: "Guardado para revisión", tono: "aviso" };
  if (tipo === "xml" || tipo === "pdf" || tipo === "imagen") return { texto: "Por revisar", tono: "aviso" };
  return { texto: "Guardado", tono: "exito" };
}
