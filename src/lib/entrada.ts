// Reglas para asignar un archivo "sin cliente" (T4, RN-03). Sin dependencias de Next, para probarlas solas
// (pruebas/entrada.test.mjs).

// Devuelve por qué el documento no puede ir a ese cliente, o null si puede.
// `rfcsFactura`: emisor y receptor cuando se leyó como factura. `rfcsTexto`: los RFC que aparecen en el documento.
// Un documento en el que no se reconoce ningún RFC sí se puede asignar: lo decide la persona y queda por revisar.
export function motivoNoAsignar(
  rfcCliente: string,
  rfcsFactura: string[] | null,
  rfcsTexto: string[] = [],
): string | null {
  const rfc = rfcCliente.toUpperCase();
  if (rfcsFactura) {
    const [emisor = "", receptor = ""] = rfcsFactura.map((r) => r.toUpperCase());
    return emisor === rfc || receptor === rfc
      ? null
      : `El RFC del cliente (${rfc}) no es el emisor (${emisor}) ni el receptor (${receptor}) de la factura.`;
  }
  const vistos = rfcsTexto.map((r) => r.toUpperCase());
  if (vistos.length === 0 || vistos.includes(rfc)) return null;
  return `El RFC del cliente (${rfc}) no aparece en el documento; se encontró ${vistos.join(", ")}.`;
}
