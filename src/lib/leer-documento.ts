// Lectura completa de un PDF o una imagen (E4 a E7): decide si hay texto o hace falta OCR, lee la factura y da la
// confianza de cada campo. No toca la base: quien llama decide cómo guardar (src/app/clientes/[clienteId]/acciones.ts).
// Sin "server-only" para poder probarlo con node --test; solo se usa en el servidor.
import type { CfdiLeido } from "./cfdi.ts";
import {
  camposBajos, confianzaMinima, decidirConfirmacion, evaluarCampos, ETIQUETA_CAMPO,
  type CamposLectura, type Palabra, type PoliticaConfirmacion,
} from "./confianza.ts";
import { avisoCalidad, prepararImagen, type Calidad, type Gris, type Preparada } from "./imagen.ts";
import { leerFacturaTexto, type LecturaFactura, type Pendiente } from "./lectura-factura.ts";
import { esTextoUtil, leerTextoPdf, leerTextoPdfOrdenado } from "./pdf-texto.ts";
import { motivoPorConfirmar } from "./precision-ocr.ts";

export type DocumentoLeido = {
  origen: "texto" | "ocr";
  texto: string;
  // La factura, si se pudieron leer al menos UUID, RFC, total y fecha.
  cfdi: CfdiLeido | null;
  // Por qué no se leyó como factura (queda por revisión), incluido el aviso de calidad de la imagen (E7).
  motivo: string | null;
  campos: CamposLectura;
  pendientes: Pendiente[];
  // Medida de la imagen (solo OCR): la de la primera página.
  calidad: (Calidad & { inclinacion: number }) | null;
  // Si la factura debe guardarse "por confirmar" (fuera de los resúmenes hasta que alguien la confirme), el motivo.
  porConfirmar: string | null;
  // T5: la lectura se confirma sola según la política del despacho, y la menor confianza de sus campos clave.
  confirmadaAuto: boolean;
  confianzaMinima: number | null;
  umbral: number | null;
};

// Campos que cuentan para el resumen: si alguno quedó pendiente, la factura no puede entrar sin confirmarse.
const DECISIVOS = ["subtotal", "tipo_comprobante", "emitido_en", "conceptos", "impuestos"];

function resultado(
  origen: "texto" | "ocr", texto: string, lectura: LecturaFactura, palabras: Palabra[],
  calidad: DocumentoLeido["calidad"],
  politica?: PoliticaConfirmacion, // T5; sin ella (mediciones y pruebas) se usa el criterio de lectura de siempre
): DocumentoLeido {
  const campos = evaluarCampos(lectura, origen, palabras);
  let porConfirmar: string | null = null;
  if (lectura.cfdi) {
    const faltan = lectura.pendientes.filter((p) => DECISIVOS.includes(p.campo)).map((p) => ETIQUETA_CAMPO[p.campo]);
    const dudosos = camposBajos(campos).filter((c) => ["uuid_fiscal", "rfc_emisor", "rfc_receptor", "total"].includes(c));
    if (origen === "ocr") porConfirmar = motivoPorConfirmar();
    if (!porConfirmar && dudosos.length > 0) porConfirmar = `Lectura con poca confianza en: ${dudosos.map((c) => ETIQUETA_CAMPO[c]).join(", ")}`;
    if (!porConfirmar && faltan.length > 0) porConfirmar = `No se pudo leer: ${faltan.join(", ")}`;
  }
  let confirmadaAuto = false;
  if (lectura.cfdi && politica) {
    const decision = decidirConfirmacion(politica, {
      campos, pendientes: lectura.pendientes.map((p) => ETIQUETA_CAMPO[p.campo]),
      calidadSuficiente: calidad?.suficiente ?? true, motivoPrevio: porConfirmar,
    });
    porConfirmar = decision.porConfirmar;
    confirmadaAuto = decision.automatica;
  }
  let motivo = lectura.cfdi ? null : lectura.error ?? "No se pudo leer como factura";
  const aviso = calidad ? avisoCalidad(calidad) : null;
  if (!lectura.cfdi && aviso) motivo = `${aviso} ${motivo}.`;
  return {
    origen, texto, cfdi: lectura.cfdi, motivo, campos, pendientes: lectura.pendientes, calidad, porConfirmar,
    confirmadaAuto, confianzaMinima: confianzaMinima(campos), umbral: politica?.umbral ?? null,
  };
}

// ¿La lectura trae los datos clave con buena confianza? (para decidir si vale la pena un segundo intento de OCR)
function puntos(lectura: LecturaFactura, palabras: Palabra[]): number {
  if (!lectura.cfdi) return 0;
  const campos = evaluarCampos(lectura, "ocr", palabras);
  const claves = ["uuid_fiscal", "rfc_emisor", "rfc_receptor", "total"] as const;
  return 1 + claves.reduce((s, c) => s + (campos[c]?.confianza ?? 0), 0) / 400 - lectura.pendientes.length * 0.01;
}

// OCR de páginas ya convertidas a grises. Primero la imagen enderezada; si no sale una factura clara, la binarizada.
export async function leerPaginasOcr(paginas: Gris[], politica?: PoliticaConfirmacion): Promise<DocumentoLeido> {
  const { abrirMotor, CONFIANZA_MINIMA_PAGINA } = await import("./ocr-motor.ts");
  const motor = await abrirMotor();
  try {
    // T23: primero se pone cada página al derecho; después se mejora y se endereza la inclinación.
    const orientadas = [];
    for (const pagina of paginas) orientadas.push(await motor.orientar(pagina));
    const preparadas: Preparada[] = orientadas.map((o) => prepararImagen(o.imagen));
    const primera = preparadas[0];
    const calidad = { ...primera.calidad, inclinacion: primera.inclinacion };
    if (orientadas[0].confianza < CONFIANZA_MINIMA_PAGINA) {
      calidad.suficiente = false;
      calidad.motivos = [...calidad.motivos, "el texto casi no se entiende en ninguna posición"];
    }
    const intento = async (variante: "imagen" | "binaria") => {
      let texto = "";
      const palabras: Palabra[] = [];
      for (const p of preparadas) {
        const r = await motor.leer(p[variante]);
        texto += r.texto + "\n";
        palabras.push(...r.palabras);
      }
      return { texto, palabras, lectura: leerFacturaTexto(texto, { tolerante: true }) };
    };
    let mejor = await intento("imagen");
    if (puntos(mejor.lectura, mejor.palabras) < 1.7 || mejor.lectura.cuadra === false) {
      const segundo = await intento("binaria");
      if (puntos(segundo.lectura, segundo.palabras) > puntos(mejor.lectura, mejor.palabras)) mejor = segundo;
    }
    return resultado("ocr", mejor.texto, mejor.lectura, mejor.palabras, calidad, politica);
  } finally {
    await motor.cerrar();
  }
}

// Lee un PDF que trae texto (sin OCR). null: no trae texto, es un escaneo.
export async function leerPdfConTexto(bytes: Uint8Array, politica?: PoliticaConfirmacion): Promise<DocumentoLeido | null> {
  // 1) El texto en el orden del PDF (el diseño original, como antes de E4) y por posición (tablas y columnas).
  const textoFlujo = await leerTextoPdf(bytes);
  if (!esTextoUtil(textoFlujo)) return null;
  const original = leerFacturaTexto(textoFlujo);
  const textoOrdenado = await leerTextoPdfOrdenado(bytes);
  const ordenado = leerFacturaTexto(textoOrdenado);
  // 2) Se queda la lectura con menos campos pendientes o deducidos (la ordenada, si empatan).
  const peso = (l: LecturaFactura) => (l.cfdi ? l.pendientes.length * 3 + l.inferidos.length + (l.cfdi.exclusion ? 20 : 0) : 1000);
  const [lectura, texto] = peso(original) < peso(ordenado) ? [original, textoFlujo] : [ordenado, textoOrdenado];
  return resultado("texto", texto, lectura, [], null, politica);
}

// Lee un PDF (con texto o escaneado) o una imagen.
export async function leerDocumento(
  bytes: Uint8Array, tipo: "pdf" | "imagen", politica?: PoliticaConfirmacion,
): Promise<DocumentoLeido> {
  if (tipo === "pdf") {
    const conTexto = await leerPdfConTexto(bytes, politica);
    if (conTexto) return conTexto;
    // Sin capa de texto: es un escaneo. Cada página se convierte en imagen y pasa por OCR (E5).
    const { paginasDePdf } = await import("./ocr-motor.ts");
    return leerPaginasOcr(await paginasDePdf(bytes), politica);
  }
  const { imagenAGris } = await import("./ocr-motor.ts");
  return leerPaginasOcr([(await imagenAGris(bytes)).gris], politica);
}
