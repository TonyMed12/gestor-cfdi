// C-12: el motivo de exclusión se muestra una sola vez y sin puntuación duplicada.
export const sinPuntoFinal = (texto: string) => texto.trim().replace(/[.\s]+$/, "");

// Para un título de grupo que ya está dentro de "Facturas que quedan fuera": sin repetir la frase.
export const motivoDeGrupo = (motivo: string) => sinPuntoFinal(motivo.replace(/^Excluida del resumen:\s*/, ""));

// Una explicación en palabras llanas de por qué una factura queda fuera del resumen (null si el motivo no es conocido).
export function explicacionDeMotivo(motivo: string): string | null {
  const m = motivoDeGrupo(motivo);
  if (m === "Pendiente de aprobar") return "Todavía no la aprueba un contador. Entra al resumen en cuanto se apruebe en la bandeja de revisión.";
  if (m === "Cancelada ante el SAT") return "El SAT la tiene como cancelada: no tiene efectos fiscales, por eso no se suma.";
  if (m === "Por confirmar") return "Se leyó de un PDF o de una imagen y falta comprobar sus datos contra el documento original. Se confirma en la ficha del archivo.";
  if (m.startsWith("Comprobante de pago")) return "Un comprobante de pago no es una compra ni una venta: solo avisa que se pagó otra factura, cuyo importe ya cuenta en el resumen.";
  if (m.startsWith("Comprobante de traslado")) return "Un comprobante de traslado solo mueve mercancía y no tiene valor fiscal.";
  if (m.startsWith("Recibo de nómina")) return "Es un recibo de nómina recibido (el cliente es el trabajador); no es un gasto ni un ingreso del resumen.";
  if (/falta el tipo de cambio$/.test(m)) return "Está en otra moneda y no trae tipo de cambio. Al capturarlo en la factura se convierte a pesos y entra.";
  if (m.startsWith("Los importes y los impuestos no suman el total") || m.startsWith("Los conceptos no suman el subtotal")) {
    return "Los datos de la factura no cuadran entre sí (conceptos, impuestos y total). Conviene revisar la lectura o pedir el XML correcto.";
  }
  return null;
}
