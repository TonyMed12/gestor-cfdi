// Faltantes (I1, RF-48): documentos que el despacho todavía no tiene de un cliente y debería pedirle.
// Sin dependencias, para probarlo solo (pruebas/faltantes.test.mjs). El criterio está en docs/19-faltantes-avisos-y-anomalias.md.
//
// Criterio por defecto (el contador aún no lo define; se cambia en CRITERIO_FALTANTES):
//   a) "pdf_sin_xml": factura leída de un PDF cuyo XML no ha llegado. Cuando llega el XML, la factura del PDF se
//      reemplaza (RN-04) y el faltante desaparece solo.
//   b) "relacionado_sin_original": un CFDI del cliente (nota de crédito, sustitución, pago…) relaciona a otro cuyo
//      UUID no está en el repositorio del cliente. Al subir el original, el vínculo se completa y desaparece.
//   c) "ppd_sin_pago": factura PPD sin complemento de pago. Lo detecta el módulo de pagos (src/lib/datos-pagos.ts).
// Cada criterio es un "detector" de la lista DETECTORES de src/lib/faltantes-datos.ts: para agregar otro, se añade
// ahí un detector que devuelva objetos Faltante como estos.

export const CRITERIO_FALTANTES = {
  pdfSinXml: true,
  relacionadoSinOriginal: true,
  ppdSinPago: true,
  // Las facturas excluidas (canceladas, duplicadas, rechazadas) no generan faltantes: no entran a ningún resumen.
  incluirExcluidas: false,
  // Tipos de relación que cuentan para (b); null = todos.
  tiposRelacion: null as string[] | null,
};

export type Faltante = {
  tipo: string; // "pdf_sin_xml" | "relacionado_sin_original" | "ppd_sin_pago" | el de un detector nuevo
  clienteId: string;
  facturaId: string | null; // factura del repositorio donde se detectó
  archivoId: string | null; // su archivo, para abrir el detalle
  uuid: string | null; // folio fiscal del documento que falta
  motivo: string; // para el despacho
  paraCliente: string; // para el aviso al cliente: sin notas internas (RN-08)
  fecha: string | null; // fecha de emisión de la factura donde se detectó
};

// Columnas de public.factura que usan los detectores.
export type FilaFacturaFaltante = {
  id: string;
  cliente_id: string;
  archivo_id: string | null;
  uuid_fiscal: string;
  relacion: string; // emitida | recibida
  tipo_comprobante?: string | null;
  rfc_emisor: string;
  nombre_emisor: string | null;
  rfc_receptor: string;
  nombre_receptor: string | null;
  total: string | number;
  moneda: string | null;
  emitido_en: string;
  estado_revision?: string | null;
};

export type FilaRelacionFaltante = {
  tipo_relacion: string;
  uuid_relacionado: string;
  factura_relacionada_id: string | null;
  factura: FilaFacturaFaltante;
};

export const TIPO_RELACION: Record<string, string> = {
  "01": "nota de crédito",
  "02": "nota de débito",
  "03": "devolución de mercancía",
  "04": "sustitución de un CFDI previo",
  "05": "traslado de mercancías facturadas",
  "06": "factura por traslados previos",
  "07": "aplicación de anticipo",
  "08": "factura por pagos en parcialidades",
  "09": "factura por pagos diferidos",
};

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

// "15 de noviembre de 2026", con el día que trae la factura (sin convertir zonas horarias).
export const fechaEnPalabras = (fecha: string | null | undefined) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha ?? "");
  return m ? `${Number(m[3])} de ${MESES[Number(m[2]) - 1]} de ${m[1]}` : "fecha desconocida";
};

export const importe = (total: string | number | null | undefined, moneda?: string | null) => {
  const n = Number(total);
  if (!Number.isFinite(n)) return "importe desconocido";
  const texto = `$${n.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return moneda && moneda !== "MXN" ? `${texto} ${moneda}` : texto;
};

// Con quién es la factura: el emisor si el cliente la recibió, el receptor si la emitió.
const contraparte = (f: FilaFacturaFaltante) =>
  f.relacion === "recibida" ? (f.nombre_emisor ?? f.rfc_emisor) : (f.nombre_receptor ?? f.rfc_receptor);

const describir = (f: FilaFacturaFaltante) =>
  `${f.relacion === "recibida" ? "de" : "para"} ${contraparte(f)} por ${importe(f.total, f.moneda)} del ${fechaEnPalabras(f.emitido_en)}`;

const cuenta = (f: FilaFacturaFaltante) => CRITERIO_FALTANTES.incluirExcluidas || f.estado_revision !== "excluido";

// a) Facturas leídas de PDF: falta su XML. `facturas` son las del repositorio con fuente = 'pdf'.
export function faltantesDePdf(facturas: FilaFacturaFaltante[]): Faltante[] {
  if (!CRITERIO_FALTANTES.pdfSinXml) return [];
  return facturas.filter(cuenta).map((f) => ({
    tipo: "pdf_sin_xml",
    clienteId: f.cliente_id,
    facturaId: f.id,
    archivoId: f.archivo_id,
    uuid: f.uuid_fiscal,
    motivo: `Se leyó del PDF y su XML no ha llegado: factura ${describir(f)}.`,
    paraCliente: `Factura ${describir(f)} (folio fiscal ${f.uuid_fiscal}): se recibió el PDF, falta el archivo XML.`,
    fecha: f.emitido_en,
  }));
}

// b) CFDI relacionados cuyo original no está. `relaciones` son las filas de factura_relacion sin factura enlazada.
// Si varias facturas relacionan al mismo original, cuenta una sola vez por cliente.
export function faltantesDeRelacion(relaciones: FilaRelacionFaltante[]): Faltante[] {
  if (!CRITERIO_FALTANTES.relacionadoSinOriginal) return [];
  const vistos = new Set<string>();
  const lista: Faltante[] = [];
  for (const r of relaciones) {
    if (r.factura_relacionada_id || !cuenta(r.factura)) continue;
    if (CRITERIO_FALTANTES.tiposRelacion && !CRITERIO_FALTANTES.tiposRelacion.includes(r.tipo_relacion)) continue;
    const uuid = r.uuid_relacionado.toUpperCase();
    const clave = `${r.factura.cliente_id}|${uuid}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    const tipo = TIPO_RELACION[r.tipo_relacion] ?? "CFDI relacionado";
    lista.push({
      tipo: "relacionado_sin_original",
      clienteId: r.factura.cliente_id,
      facturaId: r.factura.id,
      archivoId: r.factura.archivo_id,
      uuid,
      motivo: `El CFDI ${describir(r.factura)} lo relaciona (${tipo}) y el original no está en el repositorio.`,
      paraCliente: `Factura con folio fiscal ${uuid}: la menciona el comprobante ${describir(r.factura)} (${tipo}) y no se ha recibido. Falta su archivo XML.`,
      fecha: r.factura.emitido_en,
    });
  }
  return lista;
}

// c) Facturas PPD sin complemento de pago. Las detecta el módulo de pagos (getPpdSinComplemento, src/lib/datos-pagos.ts);
// aquí solo se les da la forma de Faltante.
export type FilaPpdFaltante = {
  facturaId: string; clienteId: string; uuid: string; relacion: string; contraparte: string;
  fecha: string; total: string | number; moneda: string | null;
};
export function faltantesDePpd(facturas: FilaPpdFaltante[]): Faltante[] {
  if (!CRITERIO_FALTANTES.ppdSinPago) return [];
  return facturas.map((f) => {
    const cual = `${f.relacion === "recibida" ? "de" : "para"} ${f.contraparte} por ${importe(f.total, f.moneda)} del ${fechaEnPalabras(f.fecha)}`;
    return {
      tipo: "ppd_sin_pago",
      clienteId: f.clienteId,
      facturaId: f.facturaId,
      archivoId: null,
      uuid: f.uuid,
      motivo: `Factura PPD ${cual} sin complemento de pago en el repositorio.`,
      paraCliente: `Factura ${cual} (folio fiscal ${f.uuid}): se paga en parcialidades o después, y falta el XML del comprobante de pago (complemento de pago).`,
      fecha: f.fecha,
    };
  });
}

// Nombre de cada tipo, para la pantalla.
export const ETIQUETA_FALTANTE: Record<string, string> = {
  pdf_sin_xml: "PDF sin XML",
  relacionado_sin_original: "Original no recibido",
  ppd_sin_pago: "PPD sin complemento de pago",
};

// Cuántos faltantes tiene cada cliente (para el tablero).
export function contarPorCliente(faltantes: Faltante[]): Map<string, number> {
  const cuentaPorCliente = new Map<string, number>();
  for (const f of faltantes) cuentaPorCliente.set(f.clienteId, (cuentaPorCliente.get(f.clienteId) ?? 0) + 1);
  return cuentaPorCliente;
}

// Los más antiguos primero: son los que más urge pedir.
export const ordenarFaltantes = (faltantes: Faltante[]): Faltante[] =>
  [...faltantes].sort((a, b) => (a.fecha ?? "").localeCompare(b.fecha ?? "") || a.tipo.localeCompare(b.tipo));
