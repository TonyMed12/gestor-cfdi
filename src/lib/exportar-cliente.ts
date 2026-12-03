// Exportación de todos los datos de un cliente (D5, RF-50): qué lleva el ZIP y cómo se arma cada parte.
// Sin dependencias de Next, para probarlo solo (pruebas/exportar-cliente.test.mjs). La ruta que lo usa lee la base
// por lotes y manda el ZIP por partes: src/app/clientes/[clienteId]/datos/exportar/route.ts.
//
// Contenido del ZIP:
//   LEEME.txt                         qué es cada cosa, cuántos registros hay y qué archivos no se pudieron leer
//   facturas/facturas.csv             una fila por factura (todas, de todos los periodos)
//   facturas/conceptos.csv            una fila por concepto, con su categoría e impuestos
//   facturas/facturas-<año>.xlsx      lo mismo en Excel, un libro por año de emisión (hojas Facturas y Conceptos)
//   resumenes/resumen-<RFC>-<AAAA-MM>.xlsx y .csv   el resumen de cada periodo, igual que el que se exporta en pantalla
//   archivos/archivos.csv             índice de los archivos originales
//   archivos/<AAAA-MM>/<id>-<nombre>  cada archivo original, tal como se recibió
//   bitacora.csv                      las acciones registradas sobre el cliente (solo si exporta el administrador)
import { aCsv } from "./exportar-resumen.ts";
import { venceRetencion } from "./retencion.ts";
import { libroXlsx, type Celda, type Hoja } from "./xlsx.ts";

export type ImpuestoExportado = { tipo: string; impuesto: string; tasa: number; importe: number };
export type ConceptoExportado = {
  claveProdServ: string;
  descripcion: string;
  cantidad: number;
  unidad: string | null;
  importe: number;
  objetoImpuesto: string | null;
  categoria: string | null;
  impuestos: ImpuestoExportado[];
};
export type FacturaExportada = {
  uuid: string;
  emitidoEn: string; // ISO, como está en la base
  timbradoEn: string;
  periodo: string | null; // AAAA-MM
  estadoPeriodo: string | null;
  tipoComprobante: string;
  relacion: "emitida" | "recibida";
  rfcEmisor: string;
  nombreEmisor: string | null;
  rfcReceptor: string;
  nombreReceptor: string | null;
  usoCfdi: string;
  formaPago: string | null;
  metodoPago: string | null;
  moneda: string;
  subtotal: number;
  total: number;
  estadoSat: string | null;
  fechaConsultaSat: string | null;
  estadoRevision: string;
  motivoExclusion: string | null;
  deducible: boolean | null;
  fuente: string | null;
  archivo: string; // ruta del original dentro del ZIP, o "" si no se conoce
  conceptos: ConceptoExportado[];
};

// Fecha en hora del centro de México (-06:00, como se asigna el periodo): AAAA-MM-DD.
const fechaMexico = (iso: string | null) =>
  iso ? new Date(new Date(iso).getTime() - 6 * 3600 * 1000).toISOString().slice(0, 10) : "";
export const anioDeEmision = (iso: string) => fechaMexico(iso).slice(0, 4);

const ESTADO_REVISION: Record<string, string> = {
  por_confirmar: "Por confirmar", por_revisar: "Por revisar", clasificado: "Aprobada", excluido: "Excluida del resumen",
};
const ESTADO_SAT: Record<string, string> = { vigente: "Vigente", cancelada: "Cancelada", no_encontrada: "No encontrada" };
const deducible = (d: boolean | null) => (d === null ? "Según la categoría" : d ? "Sí" : "No");
const suma = (impuestos: ImpuestoExportado[], tipo: string, impuesto: string) =>
  Math.round(impuestos.filter((i) => i.tipo === tipo && i.impuesto === impuesto).reduce((s, i) => s + i.importe * 100, 0)) / 100;
const sumaFactura = (f: FacturaExportada, tipo: string, impuesto: string) =>
  Math.round(f.conceptos.reduce((s, c) => s + suma(c.impuestos, tipo, impuesto) * 100, 0)) / 100;

type Valor = string | number | null;

// ---------- Facturas ----------

export const ENCABEZADO_FACTURAS = [
  "Folio fiscal", "Fecha de emisión", "Fecha de timbrado", "Periodo", "Estado del periodo", "Ingreso o gasto",
  "Tipo de comprobante", "RFC emisor", "Emisor", "RFC receptor", "Receptor", "Uso del CFDI", "Forma de pago",
  "Método de pago", "Moneda", "Subtotal", "IVA trasladado", "IEPS", "ISR retenido", "IVA retenido", "Total",
  "Estado ante el SAT", "Consulta al SAT", "Revisión", "Motivo de exclusión", "Deducible", "Leída de",
  "Categorías", "Conservar hasta", "Archivo original",
];
const CIFRAS_FACTURA = ["Subtotal", "IVA trasladado", "IEPS", "ISR retenido", "IVA retenido", "Total"];

export function filaFactura(f: FacturaExportada): Valor[] {
  return [
    f.uuid, fechaMexico(f.emitidoEn), fechaMexico(f.timbradoEn), f.periodo ?? "",
    f.estadoPeriodo === "cerrado" ? "Cerrado" : f.estadoPeriodo === "abierto" ? "Abierto" : "",
    f.relacion === "emitida" ? "Ingreso" : "Gasto", f.tipoComprobante, f.rfcEmisor, f.nombreEmisor ?? "",
    f.rfcReceptor, f.nombreReceptor ?? "", f.usoCfdi, f.formaPago ?? "", f.metodoPago ?? "", f.moneda,
    f.subtotal, sumaFactura(f, "trasladado", "IVA"), sumaFactura(f, "trasladado", "IEPS"),
    sumaFactura(f, "retenido", "ISR"), sumaFactura(f, "retenido", "IVA"), f.total,
    ESTADO_SAT[f.estadoSat ?? ""] ?? "Sin consultar", fechaMexico(f.fechaConsultaSat),
    ESTADO_REVISION[f.estadoRevision] ?? f.estadoRevision, f.motivoExclusion ?? "", deducible(f.deducible),
    f.fuente === "pdf" ? "PDF" : "XML",
    [...new Set(f.conceptos.map((c) => c.categoria ?? "Sin categoría"))].join("; "),
    venceRetencion(f.emitidoEn), f.archivo,
  ];
}

// ---------- Conceptos ----------

export const ENCABEZADO_CONCEPTOS = [
  "Folio fiscal", "Fecha de emisión", "Ingreso o gasto", "Clave de producto o servicio", "Descripción", "Cantidad",
  "Unidad", "Importe", "Objeto de impuesto", "Categoría", "IVA trasladado", "IEPS", "ISR retenido", "IVA retenido",
];
const CIFRAS_CONCEPTO = ["Importe", "IVA trasladado", "IEPS", "ISR retenido", "IVA retenido"];

export function filasConceptos(f: FacturaExportada): Valor[][] {
  return f.conceptos.map((c) => [
    f.uuid, fechaMexico(f.emitidoEn), f.relacion === "emitida" ? "Ingreso" : "Gasto", c.claveProdServ, c.descripcion,
    // La cantidad puede traer más de dos decimales: va como texto para que el CSV no la redondee.
    String(c.cantidad), c.unidad ?? "", c.importe, c.objetoImpuesto ?? "", c.categoria ?? "Sin categoría",
    suma(c.impuestos, "trasladado", "IVA"), suma(c.impuestos, "trasladado", "IEPS"),
    suma(c.impuestos, "retenido", "ISR"), suma(c.impuestos, "retenido", "IVA"),
  ]);
}

// ---------- CSV por partes ----------

// Primera parte de un CSV: BOM (para los acentos en Excel) y encabezado.
export const inicioCsv = (encabezado: string[]): string => aCsv([encabezado]);
// Partes siguientes: solo filas (aCsv antepone el BOM; aquí se quita).
export const filasACsv = (filas: Valor[][]): string => (filas.length ? aCsv(filas).slice(1) : "");

// ---------- Excel por año ----------

const hoja = (nombre: string, encabezado: string[], cifras: string[], filas: Valor[][], anchos: number[]): Hoja => ({
  nombre,
  anchos,
  congelarFilas: 1,
  filtro: { columnas: encabezado.length, filas: filas.length + 1 },
  filas: [
    encabezado.map((t): Celda => ({ v: t, estilo: cifras.includes(t) ? "encabezadoDerecha" : "encabezado" })),
    ...filas.map((fila) =>
      fila.map((v, i): Celda => {
        const titulo = encabezado[i];
        if (cifras.includes(titulo) && typeof v === "number") return { v, estilo: "moneda" };
        if (/^Fecha|^Consulta|^Conservar/.test(titulo) && typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
          return { v: { fecha: v }, estilo: "fecha" };
        }
        return { v: v === null ? "" : v };
      }),
    ),
  ],
});

// Libro de un año: hoja "Facturas" y hoja "Conceptos", con filtros.
export function libroFacturas(facturas: FacturaExportada[]): Uint8Array {
  return libroXlsx([
    hoja("Facturas", ENCABEZADO_FACTURAS, CIFRAS_FACTURA, facturas.map(filaFactura),
      ENCABEZADO_FACTURAS.map((t) => (/Emisor|Receptor|Categorías|Motivo|Archivo/.test(t) && !/^RFC/.test(t) ? 36 : t === "Folio fiscal" ? 40 : 16))),
    hoja("Conceptos", ENCABEZADO_CONCEPTOS, CIFRAS_CONCEPTO, facturas.flatMap(filasConceptos),
      ENCABEZADO_CONCEPTOS.map((t) => (t === "Descripción" ? 60 : t === "Folio fiscal" ? 40 : t === "Categoría" ? 34 : 16))),
  ]);
}

// ---------- Archivos originales ----------

export type ArchivoExportado = {
  id: string;
  tipo: string;
  estado: string;
  origen: string | null;
  rutaOriginal: string;
  recibidoEn: string;
  huella: string;
  motivoError: string | null;
};

// Nombre seguro dentro del ZIP: sin rutas, sin caracteres de control ni los que Windows no admite.
export const nombreEnZip = (nombre: string): string =>
  (nombre.split(/[\\/]/).pop() ?? "")
    .replace(/[\u0000-\u001F<>:"|?*]/g, "_")
    .replace(/^\.+/, "_")
    .slice(0, 120) || "archivo";

// Ruta del original dentro del ZIP: archivos/<AAAA-MM en que se recibió>/<primeros 8 del id>-<nombre>.
// El id evita que dos archivos con el mismo nombre se encimen.
export function rutaEnZip(a: Pick<ArchivoExportado, "id" | "rutaOriginal" | "recibidoEn">): string {
  return `archivos/${fechaMexico(a.recibidoEn).slice(0, 7) || "sin-fecha"}/${a.id.slice(0, 8)}-${nombreEnZip(a.rutaOriginal)}`;
}

export const ENCABEZADO_ARCHIVOS = [
  "Archivo en este ZIP", "Tipo", "Estado", "Recibido", "Origen", "Huella SHA-256", "Motivo de error", "Incluido",
];
export const filaArchivo = (a: ArchivoExportado, incluido: boolean): Valor[] => [
  rutaEnZip(a), a.tipo, a.estado, fechaMexico(a.recibidoEn), a.origen ?? "", a.huella, a.motivoError ?? "",
  incluido ? "Sí" : "No se pudo leer del almacenamiento",
];

// Los que ya vienen comprimidos no se vuelven a comprimir (ahorra tiempo de servidor).
export const convieneComprimir = (tipo: string): boolean => tipo === "xml";

// ---------- LEEME ----------

export type ResumenExportacion = {
  cliente: { razonSocial: string; rfc: string };
  despacho: string;
  exportadoPor: string;
  generado: Date;
  facturas: number;
  conceptos: number;
  periodos: string[]; // AAAA-MM con resumen incluido
  archivos: number;
  archivosFaltantes: string[]; // rutas dentro del ZIP que no se pudieron leer
  conBitacora: boolean;
};

export function leeme(r: ResumenExportacion): string {
  const fecha = r.generado.toLocaleString("es-MX", { timeZone: "America/Mexico_City", dateStyle: "long", timeStyle: "short" });
  const lineas = [
    `Exportación de los datos de ${r.cliente.razonSocial} (RFC ${r.cliente.rfc})`,
    `Despacho: ${r.despacho}`,
    `Generada el ${fecha} (hora del centro de México) por ${r.exportadoPor}.`,
    "",
    "Contenido",
    `- facturas/facturas.csv: ${r.facturas} factura(s), una fila por factura.`,
    `- facturas/conceptos.csv: ${r.conceptos} concepto(s), con su categoría e impuestos.`,
    "- facturas/facturas-<año>.xlsx: lo mismo en Excel, un libro por año de emisión.",
    `- resumenes/: el resumen de cada periodo en Excel y CSV (${r.periodos.length} periodo(s)${r.periodos.length ? `: ${r.periodos.join(", ")}` : ""}).`,
    `- archivos/: ${r.archivos - r.archivosFaltantes.length} de ${r.archivos} archivo(s) originales, tal como se recibieron; archivos/archivos.csv es el índice.`,
    r.conBitacora
      ? "- bitacora.csv: las acciones registradas sobre este cliente y sus facturas."
      : "- La bitácora no se incluye: solo el administrador puede consultarla.",
    "",
    "Notas",
    "- Los importes están en la moneda de cada factura. Las fechas, en hora del centro de México.",
    "- \"Conservar hasta\" es el último día de la retención de cinco años de cada factura.",
    "- Los CSV usan UTF-8 con BOM: Excel los abre con acentos.",
  ];
  if (r.archivosFaltantes.length) {
    lineas.push("", `Archivos que no se pudieron leer del almacenamiento (${r.archivosFaltantes.length}):`,
      ...r.archivosFaltantes.map((a) => `- ${a}`));
  }
  return lineas.join("\r\n") + "\r\n";
}

// Nombre del ZIP: datos-<RFC>-<AAAA-MM-DD>.zip, solo con letras y dígitos ASCII (va en una cabecera HTTP).
export const nombreZip = (rfc: string, hoy: Date) =>
  `datos-${rfc.toUpperCase().replace(/[^A-Z0-9]/g, "")}-${hoy.toLocaleDateString("sv-SE", { timeZone: "America/Mexico_City" })}.zip`;
