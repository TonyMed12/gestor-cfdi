// A-09: una factura excluida o cancelada llega con bien=false, pero el archivo sí se guardó: cuenta como recibido.
// Se reconoce por el texto que arma clientes/[clienteId]/acciones.ts ("…, pero excluida: motivo").
import { etiquetaDeSubida } from "@/lib/estado-de-subida";
import type { Tono } from "@/components/ui/Insignia";

export const quedoExcluida = (texto: string) => /pero excluida:/i.test(texto);

export const seRecibio = (r: { bien: boolean; texto: string }) => r.bien || quedoExcluida(r.texto);

export function etiquetaDeResultado(bien: boolean, texto: string, tipo?: string): { texto: string; tono: Tono } {
  const etiqueta = etiquetaDeSubida(bien, texto, tipo);
  return quedoExcluida(texto) && etiqueta.tono === "error" ? { texto: "Excluida", tono: "aviso" } : etiqueta;
}
