import "server-only";
import { prepararImagen } from "@/lib/imagen";
import { abrirMotor, imagenAGris } from "@/lib/ocr-motor";

// Lectura local (RNF: los datos fiscales no salen del servidor). El modelo en español viene en el paquete.
// El trabajo está en src/lib/ocr-motor.ts (E5) y src/lib/imagen.ts (E7); para leer una factura completa con
// confianza por campo, usa leerDocumento de src/lib/leer-documento.ts.

// OCR de una foto o imagen escaneada: la endereza y mejora antes de leerla. Es lento y menos preciso que el texto de un PDF.
export async function leerTextoImagen(bytes: Uint8Array): Promise<string> {
  const { gris } = await imagenAGris(bytes);
  const motor = await abrirMotor();
  try {
    const derecha = (await motor.orientar(gris)).imagen; // T23
    return (await motor.leer(prepararImagen(derecha).imagen)).texto;
  } finally {
    await motor.cerrar();
  }
}
