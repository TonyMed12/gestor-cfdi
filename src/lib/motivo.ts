// C-12: el motivo de exclusión se muestra una sola vez y sin puntuación duplicada.
export const sinPuntoFinal = (texto: string) => texto.trim().replace(/[.\s]+$/, "");

// Para un título de grupo que ya está dentro de "Facturas que quedan fuera": sin repetir la frase.
export const motivoDeGrupo = (motivo: string) => sinPuntoFinal(motivo.replace(/^Excluida del resumen:\s*/, ""));
