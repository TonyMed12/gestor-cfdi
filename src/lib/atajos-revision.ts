// T9 (RNF-18): atajos de teclado de la pantalla de revisión. Aquí se decide qué hace cada tecla, sin tocar la
// página, para poder probarlo (pruebas/atajos-revision.test.mjs). La pantalla solo ejecuta la acción.

export type AccionAtajo = "aprobar" | "rechazar" | "corregir" | "siguiente" | "ayuda";

export const ATAJOS: { teclas: string; accion: AccionAtajo; texto: string; soloQuienDecide: boolean }[] = [
  { teclas: "A", accion: "aprobar", texto: "Aprobar (pide confirmación: Tab y Enter)", soloQuienDecide: true },
  { teclas: "R", accion: "rechazar", texto: "Rechazar: abre el campo del motivo", soloQuienDecide: true },
  { teclas: "C", accion: "corregir", texto: "Corregir categorías", soloQuienDecide: true },
  { teclas: "→ o N", accion: "siguiente", texto: "Siguiente factura de la bandeja", soloQuienDecide: false },
  { teclas: "?", accion: "ayuda", texto: "Ver esta lista de atajos", soloQuienDecide: false },
];

export type ContextoAtajo = {
  tecla: string; // KeyboardEvent.key
  conModificador: boolean; // Ctrl, Alt o la tecla de Windows/Command
  escribiendo: boolean; // el foco está en un campo, un área de texto o una lista desplegable
  enDialogo: boolean; // hay un diálogo abierto
  puedeDecidir: boolean; // administrador o contador
  pendiente: boolean; // la factura todavía no está aprobada ni rechazada
};

export function accionDeTecla(c: ContextoAtajo): AccionAtajo | null {
  if (c.conModificador || c.escribiendo || c.enDialogo) return null;
  const tecla = c.tecla.length === 1 ? c.tecla.toLowerCase() : c.tecla;
  if (tecla === "?") return "ayuda";
  if (tecla === "n" || tecla === "ArrowRight") return "siguiente";
  if (!c.puedeDecidir || !c.pendiente) return null;
  if (tecla === "a") return "aprobar";
  if (tecla === "r") return "rechazar";
  if (tecla === "c") return "corregir";
  return null;
}

// La factura que sigue a la actual en el orden de la bandeja. Si la actual es la última (o ya no está en la lista
// porque se acaba de decidir), se vuelve a la primera que quede.
export function siguienteEnBandeja(ids: string[], actual: string): string | undefined {
  const posicion = ids.indexOf(actual);
  const despues = posicion >= 0 ? ids[posicion + 1] : undefined;
  return despues ?? ids.find((id) => id !== actual);
}
