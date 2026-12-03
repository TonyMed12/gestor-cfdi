// Glosario de términos fiscales para las ayudas "¿Qué es esto?". Texto breve, en lenguaje llano.
// Para agregar un término: una entrada aquí y <AyudaTermino termino="..." /> donde aparezca.

export const GLOSARIO = {
  cfdi: {
    titulo: "CFDI",
    texto: "Comprobante Fiscal Digital por Internet: la factura electrónica. Su original es un archivo XML; el PDF es solo su representación impresa.",
  },
  uuid: {
    titulo: "Folio fiscal (UUID)",
    texto: "Número único de 36 caracteres que el SAT asigna a cada factura al timbrarla. Sirve para buscarla y para saber si está repetida.",
  },
  rfc: {
    titulo: "RFC",
    texto: "Registro Federal de Contribuyentes: la clave que identifica a quien emite o recibe la factura. 12 caracteres para empresas y 13 para personas.",
  },
  estadoSat: {
    titulo: "Estado ante el SAT",
    texto: "Lo que responde el SAT al consultar la factura: vigente (vale), cancelada (ya no vale y no entra a ningún resumen) o no encontrada (el SAT no la tiene registrada).",
  },
  pue: {
    titulo: "PUE",
    texto: "Pago en una sola exhibición: la factura se paga completa de una vez, al emitirla o antes de que termine el mes.",
  },
  ppd: {
    titulo: "PPD",
    texto: "Pago en parcialidades o diferido: la factura se paga después o en varios pagos. Cada pago debe traer su complemento de pago.",
  },
  complementoPago: {
    titulo: "Complemento de pago",
    texto: "Comprobante (CFDI de tipo Pago) que se emite cada vez que se recibe un pago de una factura PPD. Dice cuánto se pagó y a qué factura corresponde.",
  },
  ivaTrasladado: {
    titulo: "IVA trasladado",
    texto: "El IVA que el cliente cobra en las facturas que emite. Es el que debe entregar al SAT.",
  },
  ivaAcreditable: {
    titulo: "IVA acreditable",
    texto: "El IVA que el cliente pagó en sus gastos y puede restar del IVA que cobró. Solo cuenta el de gastos deducibles con factura vigente.",
  },
  retencion: {
    titulo: "Retención",
    texto: "Parte del impuesto (ISR o IVA) que quien paga la factura no entrega al proveedor: la retiene y la paga directo al SAT.",
  },
  deducible: {
    titulo: "Deducible",
    texto: "Un gasto que se puede restar de los ingresos para calcular el impuesto, porque es necesario para la actividad del cliente y cumple los requisitos fiscales.",
  },
  claveSat: {
    titulo: "Clave del SAT (producto o servicio)",
    texto: "Código de 8 dígitos del catálogo del SAT que dice qué se vendió en cada concepto de la factura. Con ella se sugiere la categoría contable.",
  },
  usoCfdi: {
    titulo: "Uso del CFDI",
    texto: "Para qué dijo el receptor que usará la factura (por ejemplo, G03 Gastos en general). Lo elige quien recibe la factura.",
  },
  regimenFiscal: {
    titulo: "Régimen fiscal",
    texto: "La forma en que el contribuyente está registrado ante el SAT (por ejemplo, 601 General de Ley Personas Morales). Define qué impuestos paga y cómo.",
  },
  notaCredito: {
    titulo: "Nota de crédito (Egreso)",
    texto: "CFDI de tipo Egreso que descuenta o devuelve parte de una factura anterior. Resta del ingreso o del gasto original.",
  },
  categoria: {
    titulo: "Categoría contable",
    texto: "El grupo en el que se suma cada concepto en el resumen del periodo (por ejemplo, Papelería o Renta). Las define el despacho.",
  },
  periodo: {
    titulo: "Periodo",
    texto: "Un mes de calendario de un cliente. Las facturas se agrupan por el mes en que se emitieron.",
  },
  periodoCerrado: {
    titulo: "Periodo cerrado",
    texto: "Un mes cuyo resumen ya quedó fijo. Cambiar una de sus facturas pide escribir el motivo, que se guarda en la bitácora. No se puede reabrir.",
  },
  porConfirmar: {
    titulo: "Por confirmar",
    texto: "Factura leída de un PDF o de una foto, sin su XML. Sus datos pueden tener errores de lectura: no entra a los resúmenes hasta que una persona la confirma.",
  },
  excluida: {
    titulo: "Excluida del resumen",
    texto: "Factura que no entra al resumen: está cancelada, repetida o fue rechazada por el contador. Se conserva con su motivo.",
  },
  tipoCambio: {
    titulo: "Tipo de cambio",
    texto: "Cuántos pesos vale una unidad de la moneda de la factura, a la fecha en que se emitió. Con él se convierte a pesos para el resumen. Si la factura no lo trae, se captura a mano; sin tipo de cambio la factura queda excluida del resumen.",
  },
  lista69b: {
    titulo: "Lista 69-B del SAT",
    texto: "Listado que publica el SAT de contribuyentes que presume que emiten facturas de operaciones que no existieron. Que un emisor aparezca es un aviso para revisar el soporte de la operación, no una conclusión sobre la factura.",
  },
  alertaFactura: {
    titulo: "Alertas de una factura",
    texto: "Avisos automáticos para mirar con más cuidado: un monto muy distinto al habitual de ese proveedor, una factura parecida a otra con distinto folio o un pago en efectivo sobre el límite. No bloquean ni aprueban nada.",
  },
  faltante: {
    titulo: "Faltante",
    texto: "Un documento que debería estar en el repositorio del cliente y aún no llega: el XML de una factura que solo se recibió en PDF, el comprobante original al que se refiere una nota de crédito u otro relacionado, o el complemento de pago de una factura PPD.",
  },
} as const;

export type Termino = keyof typeof GLOSARIO;
