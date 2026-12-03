import { sinPuntoFinal } from "./motivo.ts";
import "server-only";
import { cache } from "react";
import type { DetalleCfdi } from "@/lib/cfdi";
import type { CamposLectura } from "@/lib/confianza";
import { getFacturaDeArchivo } from "@/lib/datos";
import type { Factura } from "@/lib/types";
import { getLecturaArchivo, type LecturaGuardada } from "@/lib/lectura-guardada";
import type { CampoLectura } from "@/lib/lectura-factura";
import { datosAdicionalesPdf, leerTextoPdf, type DatosAdicionalesPdf } from "@/lib/pdf";
import { supabaseServidor } from "@/lib/supabase-servidor";

const P = (motivo: string) => `PENDIENTE: ${motivo}`;

// Arma el mismo resumen que el XML con los datos de la factura leída del PDF o de la imagen.
// Lo que no se pudo leer queda como PENDIENTE (E4), y las dudas van en `notas`.
function armarDetallePdf(f: Factura, ad: DatosAdicionalesPdf, campos: CamposLectura, origen: "texto" | "ocr"): DetalleCfdi {
  const notas: string[] = [];
  const fuente = origen === "ocr" ? "el escaneo" : "el PDF";
  // Un campo que la lectura dejó pendiente (y nadie ha corregido) se muestra como PENDIENTE, no con su valor provisional.
  const pendiente = (campo: CampoLectura) => {
    const c = campos[campo];
    return c?.pendiente && !c.corregido ? P(c.motivo ?? "no se pudo leer") : null;
  };
  const iva = f.conceptos.flatMap((c) => c.impuestos).filter((i) => i.impuesto === "IVA" && i.tipo === "trasladado");
  const ivaTotal = iva.reduce((s, i) => s + i.importe, 0);
  const ivaEsperado = Math.round(f.subtotal * 0.16 * 100) / 100;
  if (iva.length > 0 && Math.abs(ivaTotal - ivaEsperado) > 0.01 && iva.every((i) => i.tasa === 0.16)) {
    notas.push(`El IVA (${ivaTotal.toFixed(2)}) no es el 16 % del subtotal (${ivaEsperado.toFixed(2)}). Conviene revisar ${fuente} o el XML.`);
  }
  if (f.motivoExclusion) notas.push(`Excluida del resumen: ${sinPuntoFinal(f.motivoExclusion)}.`);
  const unico = f.conceptos.length === 1;
  if (!unico) notas.push(`Tiene varios conceptos; de cada uno se muestran la descripción y el importe leídos.`);
  if (pendiente("conceptos")) notas.push("No se pudieron leer los conceptos: el que aparece es provisional, por el subtotal.");
  if (pendiente("impuestos")) notas.push("No se pudo repartir el IVA entre los conceptos: está completo en el de mayor importe.");

  const agrupar = (tipo: "trasladado" | "retenido") => {
    const mapa = new Map<string, number>();
    for (const c of f.conceptos) {
      for (const i of c.impuestos) {
        if (i.tipo !== tipo) continue;
        mapa.set(i.impuesto, (mapa.get(i.impuesto) ?? 0) + i.importe);
      }
    }
    return [...mapa].map(([impuesto, importe]) => ({ impuesto, importe: importe.toFixed(2) }));
  };

  return {
    version: "4.0",
    tipo: f.tipoComprobante,
    timbrado: true,
    serie: ad.serie ?? P(`no aparece en ${fuente}`),
    folio: ad.folio ?? P(`no aparece en ${fuente}`),
    fecha: pendiente("emitido_en") ?? new Date(f.fechaEmision).toLocaleString("sv-SE", { timeZone: "America/Mexico_City" }),
    lugarExpedicion: ad.lugarExpedicion ?? P("no se pudo leer"),
    moneda: f.moneda,
    metodoPago: f.metodoPago ?? P(`no aparece en ${fuente}`),
    formaPago: f.formaPago ?? P(`no aparece en ${fuente}`),
    subtotal: pendiente("subtotal") ?? f.subtotal.toFixed(2),
    descuento: null,
    total: f.total.toFixed(2),
    traslados: agrupar("trasladado"),
    retenciones: agrupar("retenido"),
    locales: [],
    emisor: {
      rfc: f.emisorRfc,
      nombre: f.emisorNombre === f.emisorRfc ? P(`no aparece en ${fuente}`) : f.emisorNombre,
      regimen: ad.regimenEmisor ?? P(`no se encontró en ${fuente}`),
    },
    receptor: {
      rfc: f.receptorRfc,
      nombre: f.receptorNombre === f.receptorRfc ? P(`no aparece en ${fuente}`) : f.receptorNombre,
      uso: pendiente("uso_cfdi") ?? f.usoCfdi,
      codigoPostal: P("no se extrae del documento"),
      regimen: f.regimenReceptor ?? P(`no se encontró en ${fuente}`),
    },
    uuid: f.uuidFiscal,
    fechaTimbrado: pendiente("timbrado_en") ?? new Date(f.fechaTimbrado).toLocaleString("sv-SE", { timeZone: "America/Mexico_City" }),
    conceptos: f.conceptos.map((c) => ({
      clave: c.claveProdServ,
      descripcion: c.descripcion,
      cantidad: String(c.cantidad),
      valorUnitario: unico && ad.valorUnitario ? ad.valorUnitario : P("no se leyó del documento"),
      importe: c.importe.toFixed(2),
      claveUnidad: null,
      unidad: unico && ad.unidad ? ad.unidad : P("no se leyó del documento"),
      impuestos: c.impuestos.map((i) => ({
        tipo: i.tipo,
        impuesto: i.impuesto,
        tasa: String(i.tasa),
        importe: i.importe.toFixed(2),
      })),
    })),
    notas: [...(pendiente("tipo_comprobante") ? ["El tipo de comprobante no se pudo leer: aparece \"Ingreso\" de forma provisional."] : []), ...notas],
  };
}

// La lectura de un archivo para mostrarla (E6): la guardada con su confianza por campo; si no hay (PDF leídos antes
// de E6 o sin el script 31), se vuelve a leer el PDF con texto, que es rápido. Un escaneo no se vuelve a pasar por OCR.
// Una sola vez por solicitud (la usan el resumen y el panel de corrección).
export const lecturaParaMostrar = cache(async (
  archivoId: string, ruta: string, tipo: string,
): Promise<{ lectura: LecturaGuardada | null; textoPdf: string }> => {
  let lectura = await getLecturaArchivo(archivoId);
  let textoPdf = "";
  if (tipo === "pdf") {
    const supabase = await supabaseServidor();
    const { data: descarga } = await supabase.storage.from("facturas").download(ruta);
    if (descarga) {
      const bytes = new Uint8Array(await descarga.arrayBuffer());
      try {
        textoPdf = await leerTextoPdf(bytes);
        if (!lectura) {
          const doc = await (await import("@/lib/leer-documento")).leerPdfConTexto(bytes);
          if (doc?.cfdi) {
            lectura = {
              origen: "texto", campos: doc.campos, calidad: null, aviso: null, porConfirmar: null,
              confirmadaPor: null, confirmadaEn: null, leidoEn: "", confirmadaAuto: false,
            };
          }
        }
      } catch {
        // un PDF dañado no impide mostrar la factura ya guardada
      }
    }
  }
  return { lectura, textoPdf };
});

// Resumen de una factura leída de PDF o imagen: los datos guardados más lo que solo está en el documento.
export async function detallePdfArchivo(archivoId: string, ruta: string, tipo = "pdf"): Promise<DetalleCfdi | { error: string }> {
  const factura = await getFacturaDeArchivo(archivoId);
  if (!factura) return { error: tipo === "pdf" ? "Este PDF todavía no se leyó como factura" : "Esta imagen no se leyó como factura" };
  const { lectura, textoPdf } = await lecturaParaMostrar(archivoId, ruta, tipo);
  return armarDetallePdf(factura, datosAdicionalesPdf(textoPdf), lectura?.campos ?? {}, lectura?.origen ?? "texto");
}
