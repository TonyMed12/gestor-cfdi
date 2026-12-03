// M1: genera el conjunto de referencia (XML sintéticos + resultado esperado). Ver LEEME.md.
// Uso: node pruebas/conjunto-referencia/generar.mjs
// Cada caso se escribe aquí como datos (importes puestos a mano). De esos datos salen el XML y lo que el
// lector debe devolver, por caminos separados: el esperado NO se obtiene corriendo leerCfdi.
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";

const carpeta = new URL("./", import.meta.url);
const NOMBRE_IMPUESTO = { "001": "ISR", "002": "IVA", "003": "IEPS" };
const centavos = (s) => Math.round(Number(s) * 100);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const atributos = (pares) => Object.entries(pares).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => ` ${k}="${esc(v)}"`).join("");
// Sello y certificados inventados (base64 con forma realista, sin validez criptográfica).
const falso = (semilla, bytes) => {
  let b = Buffer.alloc(0);
  for (let i = 0; b.length < bytes; i++) b = Buffer.concat([b, createHash("sha256").update(semilla + i).digest()]);
  return b.subarray(0, bytes).toString("base64");
};

// ---------- Personas del conjunto (inventadas) ----------
const CLIENTE = { rfc: "CEJ190312AB1", nombre: "Consultores Ejemplo SC", regimen: "601", cp: "64000", uso: "G03" };
const INDUSTRIAS = { rfc: "IEJ050505AB4", nombre: "Industrias Ejemplo SA de CV", regimen: "601", cp: "64000", uso: "G03" };
const PAPELERIA = { rfc: "PDE150101XY2", nombre: "Papelería Demo SA de CV", regimen: "601", cp: "06600", uso: "G01" };
const JUAN = { rfc: "PELJ800101AB1", nombre: "Juan Pérez López", regimen: "612", cp: "44100", uso: "G03" };
const MARIA_RESICO = { rfc: "GORM900215QX3", nombre: "María González Ruiz", regimen: "626", cp: "37000", uso: "G03" };
const ARRENDADOR = { rfc: "LOHA750320MN8", nombre: "Alberto López Hernández", regimen: "606", cp: "64000", uso: "G03" };
const FLETES = { rfc: "TNO101010AB9", nombre: "Transportes del Norte SA de CV", regimen: "624", cp: "32000", uso: "G03" };
const GASOLINERA = { rfc: "GAS120606JK5", nombre: "Gasolinera La Estrella SA de CV", regimen: "601", cp: "64000", uso: "G03" };
const HOTEL = { rfc: "HCA080808LM2", nombre: "Hotel Caribe SA de CV", regimen: "601", cp: "77500", uso: "G03" };
const FRONTERA = { rfc: "CFR200101TT7", nombre: "Cómputo Frontera SA de CV", regimen: "601", cp: "22000", uso: "G03" };
const ESPECIAL = { rfc: "M&D970707QR6", nombre: 'Muebles & Diseño "El Ñandú" S de RL', regimen: "601", cp: "76000", uso: "G03" };
const PUBLICO = { rfc: "XAXX010101000", nombre: "PUBLICO EN GENERAL", regimen: "616", cp: "64000", uso: "S01" };
const EXTRANJERO = { rfc: "XEXX010101000", nombre: "Acme Consulting LLC", regimen: "616", cp: "64000", uso: "S01", residencia: "USA", idTrib: "123456789" };
const EMPLEADO = { rfc: "RAMA850505HT4", nombre: "Ana Ramírez Mora", regimen: "605", cp: "64000", uso: "CN01" };
const FUNDACION = { rfc: "FAY990909AB3", nombre: "Fundación Ayuda AC", regimen: "603", cp: "03100", uso: "G03" };
const COLEGIO = { rfc: "CSA850101DE4", nombre: "Colegio San Ángel SC", regimen: "601", cp: "01000", uso: "G03" };
const PADRE = { rfc: "PELJ800101AB1", nombre: "Juan Pérez López", regimen: "612", cp: "44100", uso: "D10" };

// ---------- Atajos para impuestos de concepto (importes escritos a mano) ----------
const iva = (base, importe, tasa = "0.160000") => ({ base, impuesto: "002", factor: "Tasa", tasa, importe });
const ivaExento = (base) => ({ base, impuesto: "002", factor: "Exento" });
const ieps = (base, importe, tasa, factor = "Tasa") => ({ base, impuesto: "003", factor, tasa, importe });
const isr = (base, importe, tasa = "0.100000") => ({ base, impuesto: "001", factor: "Tasa", tasa, importe });

// Concepto: clave, cantidad, clave de unidad, descripción, valor unitario, importe y extras.
const c = (clave, cantidad, claveUnidad, descripcion, valorUnitario, importe, extra = {}) =>
  ({ clave, cantidad, claveUnidad, descripcion, valorUnitario, importe, objeto: "02", t: [], r: [], ...extra });

const PAGO = c("84111506", "1", "ACT", "Pago", "0", "0", { objeto: "01" });
const uuidDe = (n) => `AB1000${String(n).padStart(2, "0")}-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;

// ---------- Complementos escritos a mano ----------
const pagos = (totales, cuerpo) => `<pago20:Pagos xmlns:pago20="http://www.sat.gob.mx/Pagos20" Version="2.0"><pago20:Totales${atributos(totales)}/>${cuerpo}</pago20:Pagos>`;
const docto = (a) => `<pago20:DoctoRelacionado${atributos(a)}/>`;
const nomina = (a, receptor, percepciones, deducciones = "", otros = "") =>
  `<nomina12:Nomina xmlns:nomina12="http://www.sat.gob.mx/nomina12" Version="1.2"${atributos(a)}><nomina12:Emisor RegistroPatronal="B5510768108"/><nomina12:Receptor${atributos(receptor)}/>${percepciones}${deducciones}${otros}</nomina12:Nomina>`;
const RECEPTOR_NOMINA = {
  Curp: "RAMA850505MNLMRN09", NumSeguridadSocial: "04078873454", FechaInicioRelLaboral: "2020-01-15", "Antigüedad": "P6Y9M0D",
  TipoContrato: "01", TipoJornada: "01", TipoRegimen: "02", NumEmpleado: "0042", Departamento: "Consultoría", Puesto: "Analista",
  RiesgoPuesto: "1", PeriodicidadPago: "04", SalarioBaseCotApor: "800.00", SalarioDiarioIntegrado: "836.16", ClaveEntFed: "NLE",
};
const locales = (a, cuerpo) => `<implocal:ImpuestosLocales xmlns:implocal="http://www.sat.gob.mx/implocal" version="1.0"${atributos(a)}>${cuerpo}</implocal:ImpuestosLocales>`;

// ---------- Casos ----------
// Campos: id, caso (qué prueba), cubre (etiquetas de cobertura), emisor, receptor, conceptos, subtotal, total,
// y opcionales: tipo, fecha, forma, metodo, moneda, tipoCambio, descuento, serie, folio, condiciones, relacionados,
// localTrasladado/localRetenido (totales del complemento), complementos (XML), addenda (XML), infoGlobal,
// sinGlobal (sin nodo Impuestos del comprobante), uuid (texto tal cual), mutar (cambia el XML ya armado),
// y el resultado: exclusion, error (motivo final), xsd (texto que debe traer el motivo del esquema), estadoSat.
const casos = [
  // --- Ingresos que emite el cliente ---
  { id: "ingreso-simple", caso: "Factura de ingreso con IVA 16 %, pago en una exhibición", cubre: ["ingreso", "iva16", "pue"],
    emisor: CLIENTE, receptor: INDUSTRIAS, serie: "A", folio: "1001", subtotal: "15000.00", total: "17400.00",
    conceptos: [c("80101500", "1", "E48", "Asesoría administrativa de septiembre", "15000.00", "15000.00", { t: [iva("15000.00", "2400.00")] })] },
  { id: "honorarios-retenciones", caso: "Servicio a persona moral: le retienen ISR 10 % e IVA dos terceras partes", cubre: ["ingreso", "retenciones", "isr", "iva-retenido"],
    emisor: JUAN, receptor: CLIENTE, subtotal: "8000.00", total: "7626.67",
    conceptos: [c("80121600", "1", "E48", "Honorarios por asesoría legal", "8000.00", "8000.00", { t: [iva("8000.00", "1280.00")], r: [isr("8000.00", "800.00"), iva("8000.00", "853.33", "0.106667")] })] },
  { id: "ingreso-ppd", caso: "Factura a crédito (PPD, forma 99)", cubre: ["ingreso", "ppd"],
    emisor: CLIENTE, receptor: INDUSTRIAS, forma: "99", metodo: "PPD", condiciones: "Crédito a 30 días", subtotal: "40000.00", total: "46400.00",
    conceptos: [c("80101500", "1", "E48", "Proyecto de reorganización, primera etapa", "40000.00", "40000.00", { t: [iva("40000.00", "6400.00")] })] },
  { id: "cinco-conceptos", caso: "Cinco conceptos con IVA 16 %", cubre: ["varios-conceptos", "iva16", "gasto"],
    emisor: PAPELERIA, receptor: CLIENTE, subtotal: "3260.00", total: "3781.60",
    conceptos: [
      c("14111507", "10", "XBX", "Papel bond carta, caja", "120.00", "1200.00", { unidad: "Caja", t: [iva("1200.00", "192.00")] }),
      c("44121701", "24", "H87", "Bolígrafo azul", "5.00", "120.00", { unidad: "Pieza", t: [iva("120.00", "19.20")] }),
      c("44121600", "4", "H87", "Engrapadora metálica", "185.00", "740.00", { unidad: "Pieza", t: [iva("740.00", "118.40")] }),
      c("44121600", "6", "H87", "Perforadora de dos orificios", "150.00", "900.00", { unidad: "Pieza", t: [iva("900.00", "144.00")] }),
      c("14111507", "2", "XPK", "Hojas de color, paquete", "150.00", "300.00", { unidad: "Paquete", t: [iva("300.00", "48.00")] }),
    ] },
  { id: "descuento-por-concepto", caso: "Descuento en un concepto: la base del IVA es el importe menos el descuento", cubre: ["descuento", "iva16", "gasto"],
    emisor: PAPELERIA, receptor: CLIENTE, subtotal: "2000.00", descuento: "200.00", total: "2088.00",
    conceptos: [c("44121600", "10", "H87", "Archivero de cartón", "200.00", "2000.00", { descuento: "200.00", t: [iva("1800.00", "288.00")] })] },
  { id: "descuento-en-dos-conceptos", caso: "Descuento en dos de tres conceptos", cubre: ["descuento", "varios-conceptos"],
    emisor: PAPELERIA, receptor: CLIENTE, subtotal: "5000.00", descuento: "350.00", total: "5394.00",
    conceptos: [
      c("43211503", "1", "H87", "Tableta de 10 pulgadas", "3000.00", "3000.00", { descuento: "300.00", t: [iva("2700.00", "432.00")] }),
      c("43231500", "1", "H87", "Licencia de ofimática anual", "1500.00", "1500.00", { t: [iva("1500.00", "240.00")] }),
      c("44121701", "100", "H87", "Bolígrafo negro", "5.00", "500.00", { descuento: "50.00", t: [iva("450.00", "72.00")] }),
    ] },
  { id: "tasa-cero", caso: "Alimentos a tasa 0 %", cubre: ["tasa0", "gasto"],
    emisor: INDUSTRIAS, receptor: CLIENTE, subtotal: "4200.00", total: "4200.00",
    conceptos: [c("50112000", "60", "KGM", "Carne de res en canal", "70.00", "4200.00", { t: [iva("4200.00", "0.00", "0.000000")] })] },
  { id: "exento", caso: "Servicio médico exento de IVA (el exento no lleva tasa ni importe)", cubre: ["exento", "gasto"],
    emisor: MARIA_RESICO, receptor: { ...CLIENTE, uso: "G03" }, subtotal: "1200.00", total: "1200.00",
    conceptos: [c("85121600", "1", "E48", "Consulta médica de especialidad", "1200.00", "1200.00", { t: [ivaExento("1200.00")] })] },
  { id: "gravado-cero-exento", caso: "En la misma factura: IVA 16 %, tasa 0 % y exento", cubre: ["exento", "tasa0", "iva16", "varios-conceptos"],
    emisor: INDUSTRIAS, receptor: CLIENTE, subtotal: "1750.00", total: "1830.00",
    conceptos: [
      c("53131600", "10", "H87", "Jabón de tocador", "50.00", "500.00", { t: [iva("500.00", "80.00")] }),
      c("50221101", "50", "KGM", "Harina de maíz", "15.00", "750.00", { t: [iva("750.00", "0.00", "0.000000")] }),
      c("55101500", "5", "H87", "Libro de texto", "100.00", "500.00", { t: [ivaExento("500.00")] }),
    ] },
  { id: "no-objeto", caso: "Concepto que no es objeto de impuesto (ObjetoImp 01), sin nodo de impuestos", cubre: ["objeto01", "sin-impuestos"],
    emisor: CLIENTE, receptor: INDUSTRIAS, subtotal: "2500.00", total: "2500.00",
    conceptos: [c("84111500", "1", "E48", "Recuperación de gastos por cuenta del cliente", "2500.00", "2500.00", { objeto: "01" })] },
  { id: "objeto-sin-desglose", caso: "Sí objeto de impuesto pero sin obligación de desglose (ObjetoImp 03)", cubre: ["objeto03", "sin-impuestos"],
    emisor: MARIA_RESICO, receptor: CLIENTE, subtotal: "900.00", total: "900.00",
    conceptos: [c("80141600", "1", "E48", "Diseño de volante publicitario", "900.00", "900.00", { objeto: "03" })] },
  { id: "ieps-tasa", caso: "Cerveza: IEPS 26.5 % e IVA sobre la base con IEPS", cubre: ["ieps", "iva16", "gasto"],
    emisor: INDUSTRIAS, receptor: CLIENTE, subtotal: "1000.00", total: "1467.40",
    conceptos: [c("50202201", "50", "LTR", "Cerveza clara", "20.00", "1000.00", { t: [ieps("1000.00", "265.00", "0.265000"), iva("1265.00", "202.40")] })] },
  { id: "ieps-cuota", caso: "Gasolina: IEPS por cuota por litro (TipoFactor Cuota) e IVA", cubre: ["ieps", "cuota", "gasto"],
    emisor: GASOLINERA, receptor: CLIENTE, forma: "04", subtotal: "800.00", total: "950.72",
    conceptos: [c("15101514", "40", "LTR", "Gasolina Magna", "20.00", "800.00", { t: [ieps("40.000000", "22.72", "0.568000", "Cuota"), iva("800.00", "128.00")] })] },
  { id: "frontera-8", caso: "IVA de la región fronteriza, 8 %", cubre: ["iva8", "gasto"],
    emisor: FRONTERA, receptor: CLIENTE, subtotal: "9500.00", total: "10260.00",
    conceptos: [c("43211507", "1", "H87", "Computadora de escritorio", "9500.00", "9500.00", { t: [iva("9500.00", "760.00", "0.080000")] })] },
  { id: "dolares", caso: "Factura en dólares con tipo de cambio", cubre: ["moneda-extranjera", "tipo-cambio"],
    emisor: CLIENTE, receptor: INDUSTRIAS, moneda: "USD", tipoCambio: "18.503200", subtotal: "1000.00", total: "1160.00",
    conceptos: [c("80101500", "1", "E48", "Consulting services, October", "1000.00", "1000.00", { t: [iva("1000.00", "160.00")] })] },
  { id: "euros", caso: "Gasto en euros con tipo de cambio", cubre: ["moneda-extranjera", "tipo-cambio", "gasto"],
    emisor: INDUSTRIAS, receptor: CLIENTE, moneda: "EUR", tipoCambio: "20.15", subtotal: "250.00", total: "290.00",
    conceptos: [c("81112100", "1", "E48", "Servicio de alojamiento web anual", "250.00", "250.00", { t: [iva("250.00", "40.00")] })] },
  { id: "dolares-sin-tipo-cambio", caso: "Moneda extranjera sin tipo de cambio (el esquema no lo exige): queda sin tipo de cambio", cubre: ["moneda-extranjera"],
    emisor: INDUSTRIAS, receptor: CLIENTE, moneda: "USD", subtotal: "80.00", total: "92.80",
    conceptos: [c("81112100", "1", "E48", "Suscripción de software en la nube", "80.00", "80.00", { t: [iva("80.00", "12.80")] })] },
  { id: "publico-en-general", caso: "Factura global al público en general, con InformacionGlobal", cubre: ["publico-en-general", "ingreso"],
    emisor: CLIENTE, receptor: PUBLICO, forma: "01", infoGlobal: { Periodicidad: "04", Meses: "10", "Año": "2026" }, subtotal: "3500.00", total: "4060.00",
    conceptos: [
      c("01010101", "1", "ACT", "Venta", "2000.00", "2000.00", { noId: "T-0001", t: [iva("2000.00", "320.00")] }),
      c("01010101", "1", "ACT", "Venta", "1500.00", "1500.00", { noId: "T-0002", t: [iva("1500.00", "240.00")] }),
    ] },
  { id: "receptor-extranjero", caso: "Receptor extranjero (RFC genérico, residencia fiscal y registro tributario)", cubre: ["extranjero", "ingreso", "tasa0"],
    emisor: CLIENTE, receptor: EXTRANJERO, moneda: "USD", tipoCambio: "18.40", subtotal: "2000.00", total: "2000.00",
    conceptos: [c("80101500", "1", "E48", "Market study for Mexico", "2000.00", "2000.00", { t: [iva("2000.00", "0.00", "0.000000")] })] },

  // --- Notas de crédito y CFDI relacionados ---
  { id: "nota-credito", caso: "Nota de crédito (egreso) relacionada con la factura original (relación 01)", cubre: ["nota-credito", "egreso", "relacionados"],
    tipo: "E", emisor: CLIENTE, receptor: { ...INDUSTRIAS, uso: "G02" }, relacionados: [{ tipo: "01", uuids: [uuidDe(1)] }], subtotal: "1500.00", total: "1740.00",
    conceptos: [c("84111506", "1", "ACT", "Bonificación sobre la factura A-1001", "1500.00", "1500.00", { t: [iva("1500.00", "240.00")] })] },
  { id: "devolucion", caso: "Egreso por devolución de mercancía (relación 03) recibido de un proveedor", cubre: ["nota-credito", "egreso", "relacionados", "gasto"],
    tipo: "E", emisor: PAPELERIA, receptor: { ...CLIENTE, uso: "G02" }, relacionados: [{ tipo: "03", uuids: [uuidDe(4)] }], subtotal: "740.00", total: "858.40",
    conceptos: [c("44121600", "4", "H87", "Devolución de engrapadora metálica", "185.00", "740.00", { t: [iva("740.00", "118.40")] })] },
  { id: "sustitucion", caso: "Factura que sustituye a otra (relación 04)", cubre: ["sustitucion", "relacionados"],
    emisor: CLIENTE, receptor: INDUSTRIAS, relacionados: [{ tipo: "04", uuids: ["ab100099-0000-4000-8000-000000000099"] }], subtotal: "15000.00", total: "17400.00",
    conceptos: [c("80101500", "1", "E48", "Asesoría administrativa de septiembre (sustituye)", "15000.00", "15000.00", { t: [iva("15000.00", "2400.00")] })] },
  { id: "aplicacion-anticipo", caso: "Factura que aplica un anticipo (relación 07) con descuento por el anticipo", cubre: ["anticipo", "relacionados", "descuento"],
    emisor: CLIENTE, receptor: INDUSTRIAS, relacionados: [{ tipo: "07", uuids: ["AB100098-0000-4000-8000-000000000098"] }], subtotal: "20000.00", descuento: "5000.00", total: "17400.00",
    conceptos: [c("80101500", "1", "E48", "Proyecto de reorganización, liquidación", "20000.00", "20000.00", { descuento: "5000.00", t: [iva("15000.00", "2400.00")] })] },
  { id: "dos-grupos-relacionados", caso: "Dos nodos CfdiRelacionados con varios UUID", cubre: ["relacionados", "nota-credito", "egreso"],
    tipo: "E", emisor: CLIENTE, receptor: { ...INDUSTRIAS, uso: "G02" },
    relacionados: [{ tipo: "01", uuids: [uuidDe(1), uuidDe(3)] }, { tipo: "07", uuids: ["AB100098-0000-4000-8000-000000000098"] }], subtotal: "600.00", total: "696.00",
    conceptos: [c("84111506", "1", "ACT", "Descuento por pronto pago", "600.00", "600.00", { t: [iva("600.00", "96.00")] })] },

  // --- Traslado, pagos y nómina ---
  { id: "traslado", caso: "CFDI de traslado (T): sin moneda (XXX), importes en cero", cubre: ["traslado"],
    tipo: "T", emisor: CLIENTE, receptor: { ...CLIENTE, uso: "S01" }, forma: null, metodo: null, moneda: "XXX", subtotal: "0", total: "0",
    conceptos: [c("24112700", "12", "H87", "Tarimas de madera para envío a sucursal", "0", "0", { objeto: "01" })] },
  { id: "pago-una-parcialidad", caso: "Complemento de pago: liquida una factura PPD", cubre: ["pago"],
    tipo: "P", emisor: CLIENTE, receptor: { ...INDUSTRIAS, uso: "CP01" }, forma: null, metodo: null, moneda: "XXX", subtotal: "0", total: "0", conceptos: [PAGO],
    complementos: [pagos({ TotalTrasladosBaseIVA16: "40000.00", TotalTrasladosImpuestoIVA16: "6400.00", MontoTotalPagos: "46400.00" },
      `<pago20:Pago FechaPago="2026-10-20T12:00:00" FormaDePagoP="03" MonedaP="MXN" TipoCambioP="1" Monto="46400.00">${docto({ IdDocumento: uuidDe(3), MonedaDR: "MXN", EquivalenciaDR: "1", NumParcialidad: "1", ImpSaldoAnt: "46400.00", ImpPagado: "46400.00", ImpSaldoInsoluto: "0.00", ObjetoImpDR: "01" })}</pago20:Pago>`)] },
  { id: "pago-dos-pagos", caso: "Complemento con dos pagos y tres documentos (parcialidades)", cubre: ["pago", "parcialidades"],
    tipo: "P", emisor: CLIENTE, receptor: { ...INDUSTRIAS, uso: "CP01" }, forma: null, metodo: null, moneda: "XXX", subtotal: "0", total: "0", conceptos: [PAGO],
    complementos: [pagos({ MontoTotalPagos: "30000.00" },
      `<pago20:Pago FechaPago="2026-10-05T10:00:00" FormaDePagoP="03" MonedaP="MXN" TipoCambioP="1" Monto="20000.00">${docto({ IdDocumento: uuidDe(3), MonedaDR: "MXN", EquivalenciaDR: "1", NumParcialidad: "1", ImpSaldoAnt: "46400.00", ImpPagado: "12000.00", ImpSaldoInsoluto: "34400.00", ObjetoImpDR: "01" })}${docto({ IdDocumento: uuidDe(1), MonedaDR: "MXN", EquivalenciaDR: "1", NumParcialidad: "1", ImpSaldoAnt: "17400.00", ImpPagado: "8000.00", ImpSaldoInsoluto: "9400.00", ObjetoImpDR: "01" })}</pago20:Pago>` +
      `<pago20:Pago FechaPago="2026-10-19T10:00:00" FormaDePagoP="02" MonedaP="MXN" TipoCambioP="1" Monto="10000.00">${docto({ IdDocumento: uuidDe(3), MonedaDR: "MXN", EquivalenciaDR: "1", NumParcialidad: "2", ImpSaldoAnt: "34400.00", ImpPagado: "10000.00", ImpSaldoInsoluto: "24400.00", ObjetoImpDR: "01" })}</pago20:Pago>`)] },
  { id: "pago-en-dolares", caso: "Pago recibido en dólares de una factura en dólares", cubre: ["pago", "moneda-extranjera"],
    tipo: "P", emisor: CLIENTE, receptor: { ...INDUSTRIAS, uso: "CP01" }, forma: null, metodo: null, moneda: "XXX", subtotal: "0", total: "0", conceptos: [PAGO],
    complementos: [pagos({ MontoTotalPagos: "21463.71" },
      `<pago20:Pago FechaPago="2026-10-22T09:30:00" FormaDePagoP="03" MonedaP="USD" TipoCambioP="18.503200" Monto="1160.00">${docto({ IdDocumento: uuidDe(15), MonedaDR: "USD", EquivalenciaDR: "1", NumParcialidad: "1", ImpSaldoAnt: "1160.00", ImpPagado: "1160.00", ImpSaldoInsoluto: "0.00", ObjetoImpDR: "01" })}</pago20:Pago>`)] },
  { id: "nomina-quincenal", caso: "Recibo de nómina: percepciones como subtotal, deducciones como descuento", cubre: ["nomina", "descuento"],
    tipo: "N", emisor: CLIENTE, receptor: EMPLEADO, forma: "99", metodo: "PUE", subtotal: "12000.00", descuento: "1850.00", total: "10150.00",
    conceptos: [c("84111505", "1", "ACT", "Pago de nómina", "12000.00", "12000.00", { objeto: "01", descuento: "1850.00" })],
    complementos: [nomina({ TipoNomina: "O", FechaPago: "2026-10-15", FechaInicialPago: "2026-10-01", FechaFinalPago: "2026-10-15", NumDiasPagados: "15", TotalPercepciones: "12000.00", TotalDeducciones: "1850.00" }, RECEPTOR_NOMINA,
      `<nomina12:Percepciones TotalSueldos="12000.00" TotalGravado="12000.00" TotalExento="0.00"><nomina12:Percepcion TipoPercepcion="001" Clave="001" Concepto="Sueldo" ImporteGravado="12000.00" ImporteExento="0.00"/></nomina12:Percepciones>`,
      `<nomina12:Deducciones TotalOtrasDeducciones="350.00" TotalImpuestosRetenidos="1500.00"><nomina12:Deduccion TipoDeduccion="001" Clave="001" Concepto="Seguridad social" Importe="350.00"/><nomina12:Deduccion TipoDeduccion="002" Clave="002" Concepto="ISR" Importe="1500.00"/></nomina12:Deducciones>`)] },
  { id: "nomina-aguinaldo", caso: "Nómina extraordinaria (aguinaldo) con parte exenta y sin deducciones", cubre: ["nomina"],
    tipo: "N", emisor: CLIENTE, receptor: EMPLEADO, forma: "99", metodo: "PUE", fecha: "2026-12-15T09:00:00", subtotal: "12000.00", total: "12000.00",
    conceptos: [c("84111505", "1", "ACT", "Pago de nómina", "12000.00", "12000.00", { objeto: "01" })],
    complementos: [nomina({ TipoNomina: "E", FechaPago: "2026-12-15", FechaInicialPago: "2026-12-15", FechaFinalPago: "2026-12-15", NumDiasPagados: "1", TotalPercepciones: "12000.00" }, { ...RECEPTOR_NOMINA, PeriodicidadPago: "99" },
      `<nomina12:Percepciones TotalSueldos="12000.00" TotalGravado="8606.00" TotalExento="3394.00"><nomina12:Percepcion TipoPercepcion="002" Clave="002" Concepto="Aguinaldo" ImporteGravado="8606.00" ImporteExento="3394.00"/></nomina12:Percepciones>`)] },

  // --- Impuestos locales (cedular y otros) ---
  { id: "cedular", caso: "Honorarios con retención del impuesto cedular (impuesto local) además de ISR e IVA", cubre: ["cedular", "impuestos-locales", "retenciones"],
    emisor: MARIA_RESICO, receptor: CLIENTE, subtotal: "10000.00", localRetenido: "200.00", total: "9333.33",
    conceptos: [c("80121600", "1", "E48", "Honorarios por dictamen", "10000.00", "10000.00", { t: [iva("10000.00", "1600.00")], r: [isr("10000.00", "1000.00"), iva("10000.00", "1066.67", "0.106667")] })],
    complementos: [locales({ TotaldeRetenciones: "200.00", TotaldeTraslados: "0.00" }, `<implocal:RetencionesLocales ImpLocRetenido="ISR Cedular" TasadeRetencion="2.00" Importe="200.00"/>`)] },
  { id: "hospedaje-ish", caso: "Hotel: impuesto local trasladado sobre hospedaje (ISH 3 %)", cubre: ["impuestos-locales", "gasto"],
    emisor: HOTEL, receptor: CLIENTE, forma: "04", subtotal: "3000.00", localTrasladado: "90.00", total: "3570.00",
    conceptos: [c("90111501", "2", "DAY", "Hospedaje habitación sencilla", "1500.00", "3000.00", { unidad: "Noche", t: [iva("3000.00", "480.00")] })],
    complementos: [locales({ TotaldeRetenciones: "0.00", TotaldeTraslados: "90.00" }, `<implocal:TrasladosLocales ImpLocTrasladado="ISH" TasadeTraslado="3.00" Importe="90.00"/>`)] },
  { id: "locales-traslado-y-retencion", caso: "Obra: impuesto local trasladado y retención local (5 al millar) en la misma factura", cubre: ["impuestos-locales", "cedular"],
    emisor: CLIENTE, receptor: INDUSTRIAS, subtotal: "50000.00", localTrasladado: "1000.00", localRetenido: "250.00", total: "58750.00",
    conceptos: [c("72151500", "1", "E48", "Supervisión de obra eléctrica", "50000.00", "50000.00", { t: [iva("50000.00", "8000.00")] })],
    complementos: [locales({ TotaldeRetenciones: "250.00", TotaldeTraslados: "1000.00" },
      `<implocal:RetencionesLocales ImpLocRetenido="5 al millar" TasadeRetencion="0.50" Importe="250.00"/><implocal:TrasladosLocales ImpLocTrasladado="Impuesto estatal" TasadeTraslado="2.00" Importe="1000.00"/>`)] },

  // --- Gastos que recibe el cliente ---
  { id: "arrendamiento-predial", caso: "Renta con cuenta predial y retenciones de ISR e IVA", cubre: ["retenciones", "cuenta-predial", "gasto"],
    emisor: ARRENDADOR, receptor: CLIENTE, subtotal: "12000.00", total: "11440.00",
    conceptos: [c("80131502", "1", "E48", "Renta de oficina de octubre", "12000.00", "12000.00", { t: [iva("12000.00", "1920.00")], r: [isr("12000.00", "1200.00"), iva("12000.00", "1280.00", "0.106667")], dentro: `<cfdi:CuentaPredial Numero="0123456789"/>` })] },
  { id: "flete-retencion-4", caso: "Flete: retención de IVA del 4 %", cubre: ["retenciones", "iva-retenido", "gasto"],
    emisor: FLETES, receptor: CLIENTE, subtotal: "6000.00", total: "6720.00",
    conceptos: [c("78101802", "1", "E48", "Flete Monterrey a Ciudad Juárez", "6000.00", "6000.00", { t: [iva("6000.00", "960.00")], r: [iva("6000.00", "240.00", "0.040000")] })] },
  { id: "resico-retencion", caso: "Proveedor RESICO: retención de ISR del 1.25 %", cubre: ["retenciones", "isr", "gasto"],
    emisor: MARIA_RESICO, receptor: CLIENTE, subtotal: "4000.00", total: "4590.00",
    conceptos: [c("80141600", "1", "E48", "Campaña en redes sociales", "4000.00", "4000.00", { t: [iva("4000.00", "640.00")], r: [isr("4000.00", "50.00", "0.012500")] })] },
  { id: "retencion-solo-un-concepto", caso: "Dos conceptos, solo uno con retenciones", cubre: ["retenciones", "varios-conceptos", "gasto"],
    emisor: JUAN, receptor: CLIENTE, subtotal: "5500.00", total: "5346.67",
    conceptos: [
      c("80121600", "1", "E48", "Honorarios por contrato", "5000.00", "5000.00", { t: [iva("5000.00", "800.00")], r: [isr("5000.00", "500.00"), iva("5000.00", "533.33", "0.106667")] }),
      c("82101500", "1", "E48", "Copias certificadas", "500.00", "500.00", { t: [iva("500.00", "80.00")] }),
    ] },
  { id: "restaurante", caso: "Consumo en restaurante pagado con tarjeta de crédito", cubre: ["gasto", "iva16"],
    emisor: HOTEL, receptor: CLIENTE, forma: "04", subtotal: "1250.00", total: "1450.00",
    conceptos: [c("90101501", "1", "E48", "Consumo de alimentos", "1250.00", "1250.00", { t: [iva("1250.00", "200.00")] })] },
  { id: "a-cuenta-de-terceros", caso: "Concepto cobrado a cuenta de terceros", cubre: ["a-cuenta-terceros"],
    emisor: CLIENTE, receptor: INDUSTRIAS, subtotal: "3000.00", total: "3480.00",
    conceptos: [c("80101500", "1", "E48", "Servicio cobrado por cuenta de un asociado", "3000.00", "3000.00", { t: [iva("3000.00", "480.00")],
      dentro: `<cfdi:ACuentaTerceros RfcACuentaTerceros="PELJ800101AB1" NombreACuentaTerceros="Juan Pérez López" RegimenFiscalACuentaTerceros="612" DomicilioFiscalACuentaTerceros="44100"/>` })] },
  { id: "informacion-aduanera", caso: "Mercancía importada con número de pedimento", cubre: ["informacion-aduanera", "gasto"],
    emisor: FRONTERA, receptor: CLIENTE, subtotal: "18000.00", total: "20880.00",
    conceptos: [c("43211503", "2", "H87", "Computadora portátil importada", "9000.00", "18000.00", { t: [iva("18000.00", "2880.00")], dentro: `<cfdi:InformacionAduanera NumeroPedimento="26  47  3807  6000123"/>` })] },
  { id: "partes", caso: "Concepto con partes (kit)", cubre: ["partes", "gasto"],
    emisor: FRONTERA, receptor: CLIENTE, subtotal: "2400.00", total: "2784.00",
    conceptos: [c("43211507", "1", "SET", "Kit de periféricos", "2400.00", "2400.00", { unidad: "Juego", t: [iva("2400.00", "384.00")],
      dentro: `<cfdi:Parte ClaveProdServ="43211507" Cantidad="1" Descripcion="Teclado"/><cfdi:Parte ClaveProdServ="43211507" Cantidad="1" Descripcion="Ratón"/>` })] },
  { id: "cantidades-con-decimales", caso: "Cantidad y valor unitario con seis decimales; el importe se redondea a centavos", cubre: ["decimales", "gasto"],
    emisor: GASOLINERA, receptor: CLIENTE, forma: "28", subtotal: "862.07", total: "1000.00",
    conceptos: [c("15101515", "37.481304", "LTR", "Gasolina Premium", "23.000000", "862.07", { unidad: "Litro", t: [iva("862.07", "137.93")] })] },
  { id: "redondeo-un-centavo", caso: "El IVA de los conceptos suma un centavo menos que el total de impuestos declarado: manda el total declarado", cubre: ["redondeo", "varios-conceptos"],
    emisor: PAPELERIA, receptor: CLIENTE, subtotal: "100.02", total: "116.02",
    conceptos: [
      c("44121701", "1", "H87", "Marcador fluorescente", "33.34", "33.34", { t: [iva("33.34", "5.33")] }),
      c("44121701", "1", "H87", "Marcador permanente", "33.34", "33.34", { t: [iva("33.34", "5.33")] }),
      c("44121701", "1", "H87", "Marcador para pizarrón", "33.34", "33.34", { t: [iva("33.34", "5.33")] }),
    ], totalTrasladado: "16.00" },
  { id: "sin-impuestos-globales", caso: "Sin nodo Impuestos del comprobante: se suman los impuestos de los conceptos", cubre: ["sin-global"],
    emisor: PAPELERIA, receptor: CLIENTE, sinGlobal: true, subtotal: "700.00", total: "812.00",
    conceptos: [c("44121600", "2", "H87", "Pizarrón de corcho", "350.00", "700.00", { t: [iva("700.00", "112.00")] })] },
  { id: "unidad-serie-folio", caso: "Con serie, folio, condiciones de pago, número de identificación y unidad en texto", cubre: ["unidad", "serie-folio"],
    emisor: INDUSTRIAS, receptor: CLIENTE, serie: "FAC", folio: "000123", condiciones: "Contado", subtotal: "960.00", total: "1113.60",
    conceptos: [c("31162800", "8", "KGM", "Tornillo hexagonal galvanizado", "120.00", "960.00", { noId: "TOR-HEX-8", unidad: "Kilogramo", t: [iva("960.00", "153.60")] })] },
  { id: "caracteres-especiales", caso: "Nombres y descripciones con &, comillas, eñes y acentos", cubre: ["caracteres-especiales"],
    emisor: ESPECIAL, receptor: CLIENTE, subtotal: "7200.00", total: "8352.00",
    conceptos: [c("56101700", "2", "H87", 'Escritorio "Ejecutivo" 1.60 m <línea Ñandú> & cajonera', "3600.00", "7200.00", { t: [iva("7200.00", "1152.00")] })] },
  { id: "uuid-en-minusculas", caso: "UUID del timbre en minúsculas: se guarda en mayúsculas", cubre: ["uuid"],
    emisor: PAPELERIA, receptor: CLIENTE, uuid: "ab1000aa-1b2c-4d3e-8f9a-0123456789ab", subtotal: "100.00", total: "116.00",
    conceptos: [c("44121701", "20", "H87", "Lápiz del número 2", "5.00", "100.00", { t: [iva("100.00", "16.00")] })] },
  { id: "con-bom", caso: "Archivo que empieza con la marca BOM de UTF-8", cubre: ["bom"],
    emisor: PAPELERIA, receptor: CLIENTE, subtotal: "250.00", total: "290.00", mutar: (xml) => `﻿${xml}`,
    conceptos: [c("44121600", "1", "H87", "Guillotina para papel", "250.00", "250.00", { t: [iva("250.00", "40.00")] })] },
  { id: "seguro-pago-con-cheque", caso: "Prima de seguro pagada con cheque", cubre: ["gasto", "iva16"],
    emisor: INDUSTRIAS, receptor: CLIENTE, forma: "02", subtotal: "9800.00", total: "11368.00",
    conceptos: [c("84131500", "1", "E48", "Seguro de oficina, prima anual", "9800.00", "9800.00", { t: [iva("9800.00", "1568.00")] })] },
  { id: "mantenimiento-vehiculo", caso: "Refacciones y mano de obra en dos conceptos con unidades distintas", cubre: ["gasto", "varios-conceptos", "unidad"],
    emisor: FLETES, receptor: CLIENTE, subtotal: "5200.00", total: "6032.00",
    conceptos: [
      c("25172504", "4", "H87", "Llanta 205/55 R16", "1000.00", "4000.00", { unidad: "Pieza", t: [iva("4000.00", "640.00")] }),
      c("78181500", "3", "HUR", "Mano de obra de alineación y balanceo", "400.00", "1200.00", { unidad: "Hora", t: [iva("1200.00", "192.00")] }),
    ] },

  // --- Cancelados: el XML no cambia al cancelarse; el estado lo da el SAT (estadoSat en el esperado) ---
  { id: "cancelada-emitida", caso: "Factura emitida que después se canceló ante el SAT", cubre: ["cancelado", "ingreso"], estadoSat: "cancelada",
    emisor: CLIENTE, receptor: INDUSTRIAS, subtotal: "6000.00", total: "6960.00",
    conceptos: [c("80101500", "1", "E48", "Taller de planeación (cancelado)", "6000.00", "6000.00", { t: [iva("6000.00", "960.00")] })] },
  { id: "cancelada-recibida", caso: "Gasto recibido que el proveedor canceló", cubre: ["cancelado", "gasto"], estadoSat: "cancelada",
    emisor: PAPELERIA, receptor: CLIENTE, subtotal: "480.00", total: "556.80",
    conceptos: [c("14111507", "4", "XBX", "Papel bond oficio, caja", "120.00", "480.00", { t: [iva("480.00", "76.80")] })] },
  { id: "cancelada-con-relacion", caso: "Factura cancelada y sustituida: la sustituta la relaciona (ver sustitucion)", cubre: ["cancelado", "sustitucion"], estadoSat: "cancelada",
    emisor: CLIENTE, receptor: INDUSTRIAS, uuid: "AB100099-0000-4000-8000-000000000099", subtotal: "15000.00", total: "17400.00",
    conceptos: [c("80101500", "1", "E48", "Asesoría administrativa de septiembre", "15000.00", "15000.00", { t: [iva("15000.00", "2400.00")] })] },

  // --- Complementos y addenda ---
  { id: "donativo", caso: "Recibo de donativo con complemento de donatarias", cubre: ["complemento", "donativo", "sin-impuestos"],
    emisor: FUNDACION, receptor: { ...CLIENTE, uso: "G03" }, subtotal: "5000.00", total: "5000.00",
    conceptos: [c("84101600", "1", "ACT", "Donativo en efectivo", "5000.00", "5000.00", { objeto: "01" })],
    complementos: [`<donat:Donatarias xmlns:donat="http://www.sat.gob.mx/donat" version="1.1" noAutorizacion="325-SAT-09-IV-E-12345" fechaAutorizacion="2019-01-10" leyenda="Este comprobante ampara un donativo, el cual será destinado por la donataria a los fines propios de su objeto social."/>`] },
  { id: "leyendas-fiscales", caso: "Complemento de leyendas fiscales", cubre: ["complemento"],
    emisor: INDUSTRIAS, receptor: CLIENTE, subtotal: "1000.00", total: "1160.00",
    conceptos: [c("31162800", "10", "KGM", "Clavo para concreto", "100.00", "1000.00", { t: [iva("1000.00", "160.00")] })],
    complementos: [`<leyendasFisc:LeyendasFiscales xmlns:leyendasFisc="http://www.sat.gob.mx/leyendasFiscales" version="1.0"><leyendasFisc:Leyenda disposicionFiscal="RESDERAUTH" norma="Artículo 2. Fracción IV." textoLeyenda="El saldo aquí reflejado fue calculado conforme a la norma."/></leyendasFisc:LeyendasFiscales>`] },
  { id: "colegiatura-iedu", caso: "Colegiatura exenta con complemento de concepto (instituciones educativas)", cubre: ["complemento-concepto", "exento"],
    emisor: COLEGIO, receptor: PADRE, subtotal: "4500.00", total: "4500.00",
    conceptos: [c("86121500", "1", "E48", "Colegiatura de octubre, primaria", "4500.00", "4500.00", { t: [ivaExento("4500.00")],
      dentro: `<cfdi:ComplementoConcepto><iedu:instEducativas xmlns:iedu="http://www.sat.gob.mx/iedu" version="1.0" nombreAlumno="Luis Pérez Soto" CURP="PESL150312HNLRTS07" nivelEducativo="Primaria" autRVOE="PRIM-2010-123" rfcPago="PELJ800101AB1"/></cfdi:ComplementoConcepto>` })] },
  { id: "addenda", caso: "Con addenda privada del receptor (no tiene esquema del SAT)", cubre: ["addenda"],
    emisor: CLIENTE, receptor: INDUSTRIAS, subtotal: "2200.00", total: "2552.00",
    conceptos: [c("80101500", "1", "E48", "Capacitación en sitio", "2200.00", "2200.00", { t: [iva("2200.00", "352.00")] })],
    addenda: `<Pedido xmlns="urn:industrias-ejemplo:addenda" numero="OC-7781" proveedor="000512"><Linea posicion="10"/></Pedido>` },
  { id: "complemento-sin-esquema", caso: "Con un complemento que no está en esquemas/cfdi: se acepta sin revisarlo", cubre: ["complemento"],
    emisor: CLIENTE, receptor: INDUSTRIAS, subtotal: "1800.00", total: "2088.00",
    conceptos: [c("80101500", "1", "E48", "Diagnóstico de procesos", "1800.00", "1800.00", { t: [iva("1800.00", "288.00")] })],
    complementos: [`<otro:Complemento xmlns:otro="urn:ejemplo:complemento-desconocido" version="9.9"><otro:Dato valor="1"/></otro:Complemento>`] },

  // --- Se guardan pero quedan fuera del resumen (cumplen el esquema; los importes no cuadran) ---
  { id: "conceptos-no-suman", caso: "Los conceptos no suman el subtotal", cubre: ["descuadre"], descuadre: true, exclusion: "Los conceptos no suman el subtotal",
    emisor: PAPELERIA, receptor: CLIENTE, subtotal: "1500.00", total: "1740.00",
    conceptos: [c("44121600", "1", "H87", "Silla de visita", "1000.00", "1000.00", { t: [iva("1000.00", "160.00")] })], totalTrasladado: "240.00" },
  { id: "total-no-cuadra", caso: "Subtotal más impuestos no da el total", cubre: ["descuadre"], descuadre: true, exclusion: "Los importes y los impuestos no suman el total",
    emisor: PAPELERIA, receptor: CLIENTE, subtotal: "1000.00", total: "1260.00",
    conceptos: [c("44121600", "1", "H87", "Silla de visita", "1000.00", "1000.00", { t: [iva("1000.00", "160.00")] })] },

  // --- Rechazados ---
  { id: "sin-timbre", caso: "Sin timbre fiscal: cumple el esquema, pero no es una factura timbrada", cubre: ["rechazado"],
    emisor: CLIENTE, receptor: INDUSTRIAS, sinTimbre: true, subtotal: "100.00", total: "116.00", error: "El CFDI no está timbrado (no tiene Timbre Fiscal Digital)",
    conceptos: [c("80101500", "1", "E48", "Borrador sin timbrar", "100.00", "100.00", { t: [iva("100.00", "16.00")] })] },
  { id: "moneda-fuera-de-catalogo", caso: "INVÁLIDO A PROPÓSITO: moneda que no está en el catálogo", cubre: ["rechazado", "xsd-invalido"],
    emisor: PAPELERIA, receptor: CLIENTE, subtotal: "100.00", total: "116.00", mutar: (xml) => xml.replace('Moneda="MXN"', 'Moneda="PESOS"'),
    xsd: "El atributo Moneda del nodo Comprobante tiene el valor \"PESOS\", que no está en el catálogo del SAT",
    conceptos: [c("44121701", "20", "H87", "Lápiz del número 2", "5.00", "100.00", { t: [iva("100.00", "16.00")] })] },
  { id: "falta-lugar-expedicion", caso: "INVÁLIDO A PROPÓSITO: falta un atributo obligatorio", cubre: ["rechazado", "xsd-invalido"],
    emisor: PAPELERIA, receptor: CLIENTE, subtotal: "100.00", total: "116.00", mutar: (xml) => xml.replace(/ LugarExpedicion="[^"]*"/, ""),
    xsd: "Falta el atributo obligatorio LugarExpedicion en el nodo Comprobante",
    conceptos: [c("44121701", "20", "H87", "Lápiz del número 2", "5.00", "100.00", { t: [iva("100.00", "16.00")] })] },
  { id: "rfc-con-formato-invalido", caso: "INVÁLIDO A PROPÓSITO: RFC del emisor con formato inválido", cubre: ["rechazado", "xsd-invalido"],
    emisor: PAPELERIA, receptor: CLIENTE, subtotal: "100.00", total: "116.00", mutar: (xml) => xml.replace('Rfc="PDE150101XY2"', 'Rfc="PDE-150101"'),
    xsd: "El atributo Rfc del nodo Emisor tiene el valor \"PDE-150101\", que no tiene la longitud permitida",
    conceptos: [c("44121701", "20", "H87", "Lápiz del número 2", "5.00", "100.00", { t: [iva("100.00", "16.00")] })] },
  { id: "clave-producto-inexistente", caso: "INVÁLIDO A PROPÓSITO: clave de producto que no existe en el catálogo", cubre: ["rechazado", "xsd-invalido"],
    emisor: PAPELERIA, receptor: CLIENTE, subtotal: "100.00", total: "116.00", mutar: (xml) => xml.replace('ClaveProdServ="44121701"', 'ClaveProdServ="99999999"'),
    xsd: "El atributo ClaveProdServ del nodo Concepto tiene el valor \"99999999\", que no está en el catálogo del SAT",
    conceptos: [c("44121701", "20", "H87", "Lápiz del número 2", "5.00", "100.00", { t: [iva("100.00", "16.00")] })] },
  { id: "cfdi-3-3", caso: "CFDI versión 3.3 (ya no se acepta)", cubre: ["rechazado"],
    emisor: PAPELERIA, receptor: CLIENTE, subtotal: "100.00", total: "116.00",
    mutar: (xml) => xml.replace("http://www.sat.gob.mx/cfd/4", "http://www.sat.gob.mx/cfd/3").replace('Version="4.0"', 'Version="3.3"'),
    error: "Solo se aceptan CFDI 4.0 (este es versión 3.3)",
    conceptos: [c("44121701", "20", "H87", "Lápiz del número 2", "5.00", "100.00", { t: [iva("100.00", "16.00")] })] },
];

// Dos archivos que no salen de la plantilla.
const sueltos = [
  { id: "no-es-cfdi", caso: "XML que no es un CFDI", cubre: ["rechazado"], error: "No es un CFDI: no tiene el nodo Comprobante",
    xml: `<?xml version="1.0" encoding="utf-8"?>\n<catalogo><producto clave="1">Papel</producto></catalogo>\n` },
  { id: "xml-mal-formado", caso: "XML cortado a la mitad (mal formado)", cubre: ["rechazado"], error: "El archivo no es un XML válido",
    xml: `<?xml version="1.0" encoding="utf-8"?>\n<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" Version="4.0" Fecha="2026-10-01T08:00:00" SubTotal="100.00" Moneda="MXN" Total="116.00" TipoDeComprobante="I" Exportacion="01" LugarExpedicion="64000">\n  <cfdi:Emisor Rfc="PDE150101XY2" Nombre="Papelería Demo SA de CV" RegimenFisc` },
];

// ---------- De cada caso: el XML ----------
function impuestosDeConcepto(k) {
  const nodo = (nombre, i) => `<cfdi:${nombre}${atributos({ Base: i.base, Impuesto: i.impuesto, TipoFactor: i.factor, TasaOCuota: i.tasa, Importe: i.importe })}/>`;
  if (k.t.length + k.r.length === 0) return "";
  const t = k.t.length ? `<cfdi:Traslados>${k.t.map((i) => nodo("Traslado", i)).join("")}</cfdi:Traslados>` : "";
  const r = k.r.length ? `<cfdi:Retenciones>${k.r.map((i) => nodo("Retencion", i)).join("")}</cfdi:Retenciones>` : "";
  return `<cfdi:Impuestos>${t}${r}</cfdi:Impuestos>`;
}

const pesos = (cents) => (cents / 100).toFixed(2);

// Nodo Impuestos del comprobante: agrupa los de los conceptos como lo hace quien emite.
function impuestosGlobales(caso) {
  const traslados = new Map();
  const retenciones = new Map();
  for (const k of caso.conceptos) {
    for (const i of k.t) {
      const clave = `${i.impuesto}|${i.factor}|${i.tasa ?? ""}`;
      const g = traslados.get(clave) ?? { ...i, base: 0, importe: 0 };
      traslados.set(clave, { ...g, base: g.base + centavos(i.base), importe: g.importe + centavos(i.importe ?? "0") });
    }
    for (const i of k.r) retenciones.set(i.impuesto, (retenciones.get(i.impuesto) ?? 0) + centavos(i.importe));
  }
  if (traslados.size + retenciones.size === 0) return { xml: "", trasladado: 0, retenido: 0 };
  const gravados = [...traslados.values()].filter((g) => g.factor !== "Exento");
  const sumaTraslados = gravados.reduce((s, g) => s + g.importe, 0);
  const retenido = [...retenciones.values()].reduce((s, v) => s + v, 0);
  // totalTrasladado: lo que el emisor declaró, cuando no es la suma exacta (caso de redondeo).
  const trasladado = caso.totalTrasladado !== undefined ? centavos(caso.totalTrasladado) : sumaTraslados;
  const r = retenciones.size
    ? `<cfdi:Retenciones>${[...retenciones].map(([impuesto, v]) => `<cfdi:Retencion Impuesto="${impuesto}" Importe="${pesos(v)}"/>`).join("")}</cfdi:Retenciones>` : "";
  const t = traslados.size
    ? `<cfdi:Traslados>${[...traslados.values()].map((g) => `<cfdi:Traslado${atributos({
        Base: pesos(g.base), Impuesto: g.impuesto, TipoFactor: g.factor, TasaOCuota: g.tasa, Importe: g.factor === "Exento" ? undefined : pesos(g.importe),
      })}/>`).join("")}</cfdi:Traslados>` : "";
  const totales = atributos({ TotalImpuestosRetenidos: retenciones.size ? pesos(retenido) : undefined, TotalImpuestosTrasladados: gravados.length ? pesos(trasladado) : undefined });
  return { xml: `<cfdi:Impuestos${totales}>${r}${t}</cfdi:Impuestos>`, trasladado, retenido };
}

function armar(caso, n) {
  const tipo = caso.tipo ?? "I";
  const fecha = caso.fecha ?? `2026-10-${String((n % 27) + 1).padStart(2, "0")}T${String(8 + (n % 10)).padStart(2, "0")}:15:00`;
  const fechaTimbrado = fecha.replace(":15:00", ":16:30");
  const uuid = caso.uuid ?? uuidDe(n);
  const sello = falso(`sello-${caso.id}`, 256);
  const forma = caso.forma === undefined ? "03" : caso.forma;
  const metodo = caso.metodo === undefined ? "PUE" : caso.metodo;
  const moneda = caso.moneda ?? "MXN";
  const globales = impuestosGlobales(caso);

  // Revisión de los datos del caso: lo escrito a mano debe cuadrar (salvo los casos que descuadran a propósito).
  if (!caso.descuadre) {
    const suma = caso.conceptos.reduce((s, k) => s + centavos(k.importe), 0);
    if (suma !== centavos(caso.subtotal)) throw new Error(`${caso.id}: los conceptos suman ${pesos(suma)} y el subtotal dice ${caso.subtotal}`);
    const descuentos = caso.conceptos.reduce((s, k) => s + centavos(k.descuento ?? "0"), 0);
    if (descuentos !== centavos(caso.descuento ?? "0")) throw new Error(`${caso.id}: los descuentos no suman ${caso.descuento}`);
    const total = centavos(caso.subtotal) - descuentos + globales.trasladado - globales.retenido
      + centavos(caso.localTrasladado ?? "0") - centavos(caso.localRetenido ?? "0");
    if (total !== centavos(caso.total)) throw new Error(`${caso.id}: el total debería ser ${pesos(total)} y dice ${caso.total}`);
  }

  const { emisor, receptor } = caso;
  const conceptos = caso.conceptos.map((k) => {
    const hijos = impuestosDeConcepto(k) + (k.dentro ?? "");
    const a = atributos({
      ClaveProdServ: k.clave, NoIdentificacion: k.noId, Cantidad: k.cantidad, ClaveUnidad: k.claveUnidad, Unidad: k.unidad,
      Descripcion: k.descripcion, ValorUnitario: k.valorUnitario, Importe: k.importe, Descuento: k.descuento, ObjetoImp: k.objeto,
    });
    return hijos ? `    <cfdi:Concepto${a}>${hijos}</cfdi:Concepto>` : `    <cfdi:Concepto${a}/>`;
  }).join("\n");
  const timbre = caso.sinTimbre ? "" : `<tfd:TimbreFiscalDigital xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital"${atributos({
    Version: "1.1", UUID: uuid, FechaTimbrado: fechaTimbrado, RfcProvCertif: "SPR190613I52", SelloCFD: sello,
    NoCertificadoSAT: "30001000000500003456", SelloSAT: falso(`sat-${caso.id}`, 256),
  })}/>`;
  const complementos = [...(caso.complementos ?? []), timbre].filter(Boolean);
  const lineas = [
    `<?xml version="1.0" encoding="utf-8"?>`,
    `<!-- Conjunto de referencia M1 (datos inventados, sin valor fiscal). ${caso.caso.replace(/--/g, "-")} -->`,
    `<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4"${atributos({
      Version: "4.0", Serie: caso.serie, Folio: caso.folio, Fecha: fecha, Sello: sello, FormaPago: forma, NoCertificado: "30001000000500003416",
      Certificado: falso("certificado", 96), CondicionesDePago: caso.condiciones, SubTotal: caso.subtotal, Descuento: caso.descuento, Moneda: moneda,
      TipoCambio: caso.tipoCambio, Total: caso.total, TipoDeComprobante: tipo, Exportacion: "01", MetodoPago: metodo, LugarExpedicion: emisor.cp,
    })}>`,
    caso.infoGlobal ? `  <cfdi:InformacionGlobal${atributos(caso.infoGlobal)}/>` : "",
    ...(caso.relacionados ?? []).map((g) => `  <cfdi:CfdiRelacionados TipoRelacion="${g.tipo}">${g.uuids.map((u) => `<cfdi:CfdiRelacionado UUID="${u}"/>`).join("")}</cfdi:CfdiRelacionados>`),
    `  <cfdi:Emisor${atributos({ Rfc: emisor.rfc, Nombre: emisor.nombre, RegimenFiscal: emisor.regimen })}/>`,
    `  <cfdi:Receptor${atributos({ Rfc: receptor.rfc, Nombre: receptor.nombre, DomicilioFiscalReceptor: receptor.cp, ResidenciaFiscal: receptor.residencia, NumRegIdTrib: receptor.idTrib, RegimenFiscalReceptor: receptor.regimen, UsoCFDI: receptor.uso })}/>`,
    `  <cfdi:Conceptos>`,
    conceptos,
    `  </cfdi:Conceptos>`,
    caso.sinGlobal || !globales.xml ? "" : `  ${globales.xml}`,
    complementos.length ? `  <cfdi:Complemento>\n${complementos.map((x) => `    ${x}`).join("\n")}\n  </cfdi:Complemento>` : "",
    caso.addenda ? `  <cfdi:Addenda>${caso.addenda}</cfdi:Addenda>` : "",
    `</cfdi:Comprobante>`,
  ].filter(Boolean);
  const xml = `${lineas.join("\n")}\n`;

  // ---------- De cada caso: lo que el lector debe devolver (sin pasar por el lector) ----------
  const esperado = { archivo: "", caso: caso.caso, cubre: caso.cubre, estadoSat: caso.estadoSat ?? "vigente", xsd: caso.xsd ?? null };
  if (caso.xsd) esperado.error = `No cumple el esquema oficial del CFDI 4.0: ${caso.xsd}`;
  else if (caso.error) esperado.error = caso.error;
  else {
    esperado.factura = {
      uuid_fiscal: uuid.toUpperCase(),
      tipo_comprobante: tipo,
      rfc_emisor: emisor.rfc,
      nombre_emisor: emisor.nombre,
      rfc_receptor: receptor.rfc,
      nombre_receptor: receptor.nombre,
      uso_cfdi: receptor.uso,
      forma_pago: forma,
      metodo_pago: metodo,
      subtotal: caso.subtotal,
      total: caso.total,
      moneda,
      tipo_cambio: caso.tipoCambio ?? null,
      emitido_en: `${fecha}-06:00`,
      timbrado_en: `${fechaTimbrado}-06:00`,
      sello,
      regimen_receptor: receptor.regimen,
      relacionados: (caso.relacionados ?? []).flatMap((g) => g.uuids.map((u) => ({ tipo_relacion: g.tipo, uuid: u.toUpperCase() }))),
    };
    esperado.conceptos = caso.conceptos.map((k) => ({
      clave_prod_serv: k.clave,
      descripcion: k.descripcion,
      cantidad: k.cantidad,
      unidad: k.unidad ?? k.claveUnidad,
      importe: k.importe,
      ...(k.descuento && { descuento: k.descuento }),
      objeto_impuesto: k.objeto,
      impuestos: [
        ...k.t.filter((i) => i.factor !== "Exento").map((i) => ({ tipo: "trasladado", impuesto: NOMBRE_IMPUESTO[i.impuesto], tasa: Number(i.tasa), importe: i.importe })),
        ...k.r.map((i) => ({ tipo: "retenido", impuesto: NOMBRE_IMPUESTO[i.impuesto], tasa: Number(i.tasa), importe: i.importe })),
      ],
    }));
    esperado.exclusion = caso.exclusion ?? null;
  }
  return { xml: caso.mutar ? caso.mutar(xml) : xml, esperado };
}

// ---------- Escritura ----------
const carpetaXml = new URL("xml/", carpeta);
mkdirSync(carpetaXml, { recursive: true });
for (const viejo of readdirSync(carpetaXml)) if (viejo.endsWith(".xml")) rmSync(new URL(viejo, carpetaXml));

const esperados = [];
const repetidos = new Set();
[...casos, ...sueltos].forEach((caso, i) => {
  const n = i + 1;
  if (repetidos.has(caso.id)) throw new Error(`Caso repetido: ${caso.id}`);
  repetidos.add(caso.id);
  const archivo = `${String(n).padStart(2, "0")}-${caso.id}.xml`;
  const { xml, esperado } = caso.xml
    ? { xml: caso.xml, esperado: { archivo, caso: caso.caso, cubre: caso.cubre, estadoSat: "vigente", xsd: null, error: caso.error } }
    : armar(caso, n);
  esperado.archivo = archivo;
  writeFileSync(new URL(archivo, carpetaXml), xml);
  esperados.push(esperado);
});
writeFileSync(new URL("esperado.json", carpeta), `${JSON.stringify(esperados, null, 2)}\n`);
console.log(`${esperados.length} XML en pruebas/conjunto-referencia/xml/ y su esperado.json`);
