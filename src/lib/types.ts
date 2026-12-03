// Tipos del dominio de la aplicación.

export type EstadoArchivo =
  | "recibido"
  | "leyendo"
  | "por_revisar"
  | "clasificado"
  | "error";

export type EstadoSat = "vigente" | "cancelada" | "no_encontrada";

export type EstadoRevision =
  | "por_confirmar"
  | "por_revisar"
  | "clasificado"
  | "excluido";

// "emisor": regla del contador por RFC. "regla": clave asignada a mano. "division": sugerencia por división del SAT.
export type OrigenClasificacion = "ia" | "emisor" | "regla" | "base" | "division";

export interface Cliente {
  id: string;
  razonSocial: string;
  rfc: string;
  activo?: boolean;
  correo?: string | null; // T8
  telefono?: string | null;
  sinLeer: number;
  porRevisar: number;
  conError: number;
  faltantes: number;
}

export interface Impuesto {
  tipo: "trasladado" | "retenido";
  impuesto: "IVA" | "ISR" | "IEPS";
  tasa: number;
  importe: number;
}

export interface Concepto {
  claveProdServ: string;
  descripcion: string;
  cantidad: number;
  importe: number; // antes del descuento, como viene en el CFDI
  descuento?: number; // supabase/73
  unidad?: string | null;
  impuestos: Impuesto[];
  id?: string;
  categoriaGuardada?: string | null; // categoría fijada al aprobar (null = aún no aprobada)
  categoria?: string; // se calcula al leer, según la prioridad de datos.ts
  origen?: OrigenClasificacion;
  // Motor de clasificación (CL-01): solo en facturas sin aprobar.
  capa?: number | null; // la que decidió (null: ninguna)
  confianza?: number; // 0 a 100
  motivo?: string;
  dudoso?: boolean;
  alternativas?: { categoria: string; motivo: string }[];
  alertas?: string[];
}

export interface Sugerencia {
  modelo: string;
  versionModelo: string;
  confianza: number;
  categoriaSugerida: string;
  deducible: boolean;
  ivaAcreditable: number;
  retenciones: string;
  explicacion: string;
  camposUsados: string[];
}

export interface Factura {
  id: string;
  archivoId?: string; // T5: para mostrar la confianza de la lectura
  clienteId: string;
  uuidFiscal: string;
  tipoComprobante: "I" | "E" | "T" | "P" | "N";
  relacion: "emitida" | "recibida";
  emisorNombre: string;
  emisorRfc: string;
  receptorNombre: string;
  receptorRfc: string;
  usoCfdi: string;
  formaPago: string | null;
  regimenReceptor?: string | null;
  fuente?: "xml" | "pdf"; // de dónde se leyó la factura (RN-04)
  metodoPago: "PUE" | "PPD" | null;
  moneda: string;
  tipoCambio?: number | null; // L7: pesos por unidad de la moneda; null si falta (solo importa si no está en pesos)
  tipoCambioOrigen?: "xml" | "manual" | null; // L7: leído del CFDI o capturado por el contador
  // C9: solo en facturas PPD que esperan complemento de pago. parcialidades = 0: aún no tiene complemento.
  pagos?: {
    parcialidades: number;
    pagado: number | null;
    saldoInsoluto: number | null;
    complementos: { id: string; uuid: string }[];
  };
  subtotal: number;
  total: number;
  fechaEmision: string;
  fechaTimbrado: string;
  fechaConsultaSat: string;
  estadoSat: EstadoSat;
  estadoRevision: EstadoRevision;
  motivoExclusion?: string;
  periodoCerrado?: string | null; // D4: AAAA-MM si su periodo está cerrado; entonces decidir pide motivo
  deducible?: boolean | null; // A7: null = según la categoría; true o false = marca del contador (solo recibidas)
  prioridad: "alta" | "normal";
  clasificacionDudosa?: boolean; // algún concepto tiene dos reglas en conflicto
  motivoPrioridad?: string;
  categoriaPropuesta: string;
  origenClasificacion?: OrigenClasificacion; // aún no se guarda en la base (S3-05)
  conceptos: Concepto[];
  sugerencia?: Sugerencia;
  emisorNuevo?: boolean;
  decidida?: boolean;
  decididaPor?: string;
  decididaEn?: string;
}

export interface ResumenCategoria {
  categoria: string;
  ingresos: number;
  gastos: number;
  ivaTrasladado: number;
  ivaAcreditable: number;
}

export interface FacturaExcluida {
  descripcion: string;
  motivo: string;
}
