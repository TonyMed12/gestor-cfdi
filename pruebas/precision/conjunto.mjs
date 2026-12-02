// M3: conjunto SINTÉTICO de escaneos. Cada caso es una factura de prueba (pruebas/pdf-sinteticos) convertida en
// imagen a 200 ppp y estropeada con un defecto de escaneo (pruebas/precision/degradar.mjs). Todo sale de semillas:
// el conjunto es siempre el mismo y no hace falta guardar las imágenes.
import { generarPdf } from "../pdf-sinteticos/generar.mjs";
import { DEFECTOS } from "./degradar.mjs";

export const DISENOS_ESCANEO = ["tabla", "otro-orden", "dos-columnas", "ficha", "varias-paginas"];

export async function* casosSinteticos({ semillas = [1, 2], disenos = DISENOS_ESCANEO, defectos = DEFECTOS.map((d) => d.nombre) } = {}) {
  const { paginasDePdf } = await import("../../src/lib/ocr-motor.ts");
  for (const diseno of disenos) {
    for (const semilla of semillas) {
      for (const defecto of DEFECTOS.filter((d) => defectos.includes(d.nombre))) {
        // Los ilegibles a propósito, con una sola semilla.
        if (!defecto.legible && semilla !== semillas[0]) continue;
        const pdf = await generarPdf(diseno, 1000 + semilla * 37 + DISENOS_ESCANEO.indexOf(diseno));
        const d = pdf.datos;
        yield {
          id: `${diseno}-${semilla}-${defecto.nombre}`,
          grupo: defecto.nombre,
          diseno,
          legible: defecto.legible,
          esperado: { uuid: d.uuid, rfc_emisor: d.emisor.rfc, rfc_receptor: d.receptor.rfc, total: d.total },
          paginas: async () => (await paginasDePdf(pdf.bytes)).map((g, i) => defecto.aplicar(g, semilla * 100 + i)),
        };
      }
    }
  }
}
