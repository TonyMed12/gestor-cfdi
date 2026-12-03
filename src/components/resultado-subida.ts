// Qué pasó con un archivo subido, según la respuesta de las acciones del servidor. La respuesta solo trae un texto y
// si salió bien: aquí se traduce al estado real del archivo, para que la etiqueta nunca contradiga al texto.
// Los textos se arman en src/app/clientes/[clienteId]/acciones.ts: si cambian allá, se actualizan aquí.

export type EstadoSubida = "por_revisar" | "por_confirmar" | "sin_cliente" | "excluida" | "recibido" | "con_error" | "no_recibido";

export const ETIQUETA_SUBIDA: Record<EstadoSubida, { texto: string; tono: "exito" | "aviso" | "error" | "info" | "neutro" }> = {
  por_revisar: { texto: "Por revisar", tono: "aviso" },
  por_confirmar: { texto: "Por confirmar", tono: "aviso" },
  sin_cliente: { texto: "Recibido, sin cliente", tono: "aviso" },
  excluida: { texto: "Excluida del resumen", tono: "neutro" },
  recibido: { texto: "Recibido", tono: "info" },
  con_error: { texto: "Con error", tono: "error" },
  no_recibido: { texto: "No se recibió", tono: "error" },
};

// `guardado`: el archivo quedó en el repositorio aunque su lectura haya fallado (solo lo sabe quien lo guardó).
export function estadoDeSubida({ texto, bien }: { texto: string; bien: boolean }, guardado = false): EstadoSubida {
  // El portal del cliente responde solo «Recibido»: no se le muestran estados internos del despacho.
  if (texto === "Recibido") return "recibido";
  if (texto.startsWith("Sin cliente")) return "sin_cliente";
  if (/^Leíd[ao][^:]*, pero excluida/.test(texto)) return "excluida";
  if (!bien) return guardado ? "con_error" : "no_recibido";
  if (texto.includes("por confirmar:")) return "por_confirmar";
  if (texto.startsWith("Guardado") && !texto.startsWith("Guardado para revisión")) return "recibido";
  return "por_revisar";
}

// Un archivo cuenta como recibido si quedó en el sistema, aunque falte asignarlo o no entre al resumen.
export const seRecibio = (estado: EstadoSubida) => estado !== "no_recibido";
