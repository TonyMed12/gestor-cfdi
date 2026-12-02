// E4/E5/M3: representaciones impresas SINTÉTICAS de CFDI, hechas con pdf-lib, con diseños distintos entre sí.
// No son facturas reales ni salen de generadores reales: imitan variaciones de diseño (tabla, etiquetas en otro
// orden, dos columnas, conceptos en ficha, varias páginas, datos mínimos y el diseño original que ya se leía).
// Cada una trae los datos esperados para comparar con la lectura.
//
// Uso:  node pruebas/pdf-sinteticos/generar.mjs [carpeta]   → escribe los PDF en la carpeta (por omisión, ./salida aquí)
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

// RFC con dígito verificador correcto (módulo 11), para que la comprobación del lector no los marque.
const TABLA = "0123456789ABCDEFGHIJKLMN&OPQRSTUVWXYZ Ñ";
export function rfcValido(base) {
  const r = base.padStart(12, " ");
  let suma = 0;
  for (let i = 0; i < 12; i++) suma += TABLA.indexOf(r[i]) * (13 - i);
  const resto = suma % 11;
  return base + (resto === 0 ? "0" : resto === 1 ? "A" : String(11 - resto));
}

const dinero = (n) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const redondo = (n) => Math.round(n * 100) / 100;

// Generador de números con semilla, para que los conjuntos sean siempre los mismos.
export function azar(semilla) {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const EMPRESAS = [
  ["Comercializadora del Bajío SA de CV", "CBA150312"], ["Servicios Integrales Monarca SC", "SIM090825"],
  ["Papelería y Cómputo Reforma SA de CV", "PCR110607"], ["Transportes Sierra Norte SA de CV", "TSN020130"],
  ["Ferretería La Central SA de CV", "FLC970415"], ["Consultores Fiscales Unidos SC", "CFU180921"],
  ["Distribuidora Médica del Golfo SA de CV", "DMG051118"], ["Alimentos Selectos de Occidente SA de CV", "ASO130228"],
];
const PERSONAS = [["María Fernanda López Hernández", "LOHF850412"], ["Jorge Ramírez Soto", "RASJ790930"], ["Ana Sofía Torres Gil", "TOGA910105"]];
const PRODUCTOS = [
  ["43211503", "Computadora portátil 14 pulgadas", "H87", 14999], ["44121701", "Bolígrafos caja con 12 piezas", "XBX", 85.5],
  ["80111600", "Servicio de personal temporal", "E48", 3200], ["78101800", "Flete terrestre de mercancía", "E48", 4750],
  ["44103103", "Tóner negro para impresora", "H87", 1249.9], ["81112100", "Servicio de internet mensual", "E48", 599],
  ["31162800", "Tornillería surtida por kilo", "KGM", 96.4], ["84111500", "Servicios de contabilidad", "E48", 5000],
  ["50202300", "Agua purificada garrafón 20 l", "H87", 42], ["72154000", "Mantenimiento de aire acondicionado", "E48", 1850],
];

// Datos de una factura de prueba. `opciones`: conceptos (cuántos), tasaCero (índices sin IVA), honorarios (retenciones).
export function datosFactura(semilla, opciones = {}) {
  const r = azar(semilla);
  const hex = (n) => Array.from({ length: n }, () => "0123456789ABCDEF"[Math.floor(r() * 16)]).join("");
  const elegir = (lista) => lista[Math.floor(r() * lista.length)];
  const homoclave = () => Array.from({ length: 2 }, () => "ABCDEFGHJKLMNPRSTUVWXY123456789"[Math.floor(r() * 31)]).join("");
  const e = opciones.honorarios ? elegir(PERSONAS) : elegir(EMPRESAS);
  let c = elegir(EMPRESAS);
  while (c === e) c = elegir(EMPRESAS);
  const dia = String(1 + Math.floor(r() * 27)).padStart(2, "0");
  const mes = String(1 + Math.floor(r() * 12)).padStart(2, "0");
  const hora = `${String(8 + Math.floor(r() * 10)).padStart(2, "0")}:${String(Math.floor(r() * 60)).padStart(2, "0")}:${String(Math.floor(r() * 60)).padStart(2, "0")}`;
  const n = opciones.conceptos ?? 1 + Math.floor(r() * 4);
  const conceptos = Array.from({ length: n }, (_, i) => {
    const p = opciones.honorarios ? PRODUCTOS[7] : PRODUCTOS[(Math.floor(r() * PRODUCTOS.length) + i) % PRODUCTOS.length];
    const cantidad = opciones.honorarios ? 1 : 1 + Math.floor(r() * 9);
    const importe = redondo(cantidad * p[3]);
    const tasa = (opciones.tasaCero ?? []).includes(i) ? 0 : 0.16;
    return { clave: p[0], descripcion: p[1], unidad: p[2], cantidad, valorUnitario: p[3], importe, tasa, iva: redondo(importe * tasa) };
  });
  const subtotal = redondo(conceptos.reduce((s, x) => s + x.importe, 0));
  const iva = redondo(conceptos.reduce((s, x) => s + x.iva, 0));
  const retIsr = opciones.honorarios ? redondo(subtotal * 0.1) : 0;
  const retIva = opciones.honorarios ? redondo(subtotal * 0.106667) : 0;
  return {
    uuid: `${hex(8)}-${hex(4)}-${hex(4)}-${hex(4)}-${hex(12)}`,
    serie: "A", folio: String(100 + Math.floor(r() * 9000)),
    emisor: { nombre: e[0], rfc: rfcValido(e[1] + homoclave()), regimen: opciones.honorarios ? "612" : "601" },
    receptor: { nombre: c[0], rfc: rfcValido(c[1] + homoclave()), regimen: "601", cp: "06600" },
    fecha: `2026-${mes}-${dia}T${hora}`, timbrado: `2026-${mes}-${dia}T${hora.slice(0, 6)}59`,
    tipo: "I", uso: "G03", formaPago: "03", metodoPago: "PUE", moneda: "MXN", lugar: "37000",
    conceptos, subtotal, iva, retIsr, retIva, total: redondo(subtotal + iva - retIsr - retIva),
    sello: Array.from({ length: 5 }, () => hex(16)).join("") + "kJ9x+Zq/T3mB7w==",
  };
}

const dma = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)} ${iso.slice(11)}`;

async function lienzo() {
  const doc = await PDFDocument.create();
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const negrita = await doc.embedFont(StandardFonts.HelveticaBold);
  const serif = await doc.embedFont(StandardFonts.TimesRoman);
  const mono = await doc.embedFont(StandardFonts.Courier);
  let pagina = doc.addPage([612, 792]);
  const api = {
    doc, normal, negrita, serif, mono,
    nueva: () => (pagina = doc.addPage([612, 792])),
    t: (texto, x, y, o = {}) => pagina.drawText(String(texto), { x, y, size: o.size ?? 9, font: o.font ?? normal, color: rgb(0, 0, 0) }),
    // texto alineado a la derecha en x
    d: (texto, x, y, o = {}) => {
      const font = o.font ?? normal;
      const size = o.size ?? 9;
      pagina.drawText(String(texto), { x: x - font.widthOfTextAtSize(String(texto), size), y, size, font });
    },
    linea: (x1, y1, x2, y2) => pagina.drawLine({ start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 0.6, color: rgb(0.3, 0.3, 0.3) }),
    caja: (x, y, w, h, gris = 0.9) => pagina.drawRectangle({ x, y, width: w, height: h, color: rgb(gris, gris, gris) }),
  };
  return api;
}

// 1) Tabla: datos generales en una tabla de etiqueta-valor y conceptos en tabla con encabezado.
async function disenoTabla(f) {
  const p = await lienzo();
  p.t("FACTURA ELECTRÓNICA (CFDI 4.0)", 40, 750, { size: 14, font: p.negrita });
  const filas = [
    ["Emisor:", f.emisor.nombre], ["RFC Emisor:", f.emisor.rfc], ["Régimen fiscal emisor:", f.emisor.regimen],
    ["Receptor:", f.receptor.nombre], ["RFC Receptor:", f.receptor.rfc], ["Uso CFDI:", `${f.uso} - Gastos en general`],
    ["Folio fiscal:", f.uuid], ["Fecha de emisión:", f.fecha], ["Fecha de certificación:", f.timbrado],
    ["Tipo de comprobante:", "I - Ingreso"], ["Forma de pago:", `${f.formaPago} - Transferencia`], ["Método de pago:", `${f.metodoPago} - Pago en una sola exhibición`],
    ["Moneda:", f.moneda], ["Serie:", f.serie], ["Folio:", f.folio],
  ];
  let y = 720;
  for (const [a, b] of filas) {
    p.t(a, 40, y, { font: p.negrita });
    p.t(b, 190, y);
    y -= 14;
  }
  y -= 10;
  p.caja(40, y - 4, 532, 14);
  p.t("Clave", 44, y, { font: p.negrita });
  p.t("Cant.", 100, y, { font: p.negrita });
  p.t("Unidad", 140, y, { font: p.negrita });
  p.t("Descripción", 190, y, { font: p.negrita });
  p.d("P. unitario", 480, y, { font: p.negrita });
  p.d("Importe", 568, y, { font: p.negrita });
  for (const c of f.conceptos) {
    y -= 16;
    p.t(c.clave, 44, y);
    p.t(c.cantidad.toFixed(2), 100, y);
    p.t(c.unidad, 140, y);
    p.t(c.descripcion, 190, y);
    p.d(dinero(c.valorUnitario), 480, y);
    p.d(dinero(c.importe), 568, y);
  }
  y -= 30;
  p.d("Subtotal:", 480, y, { font: p.negrita });
  p.d(`$ ${dinero(f.subtotal)}`, 568, y);
  p.d("IVA 16%:", 480, y - 14, { font: p.negrita });
  p.d(`$ ${dinero(f.iva)}`, 568, y - 14);
  p.d("Total:", 480, y - 28, { font: p.negrita });
  p.d(`$ ${dinero(f.total)}`, 568, y - 28, { font: p.negrita });
  p.t(`Sello digital del CFDI: ${f.sello}`, 40, 60, { size: 6 });
  return p.doc.save();
}

// 2) Etiquetas en otro orden: totales arriba, receptor antes que emisor, fechas dd/mm/aaaa, letra con serifas.
async function disenoOtroOrden(f) {
  const p = await lienzo();
  const o = { font: p.serif, size: 10 };
  p.t(`TOTAL: $${dinero(f.total)} ${f.moneda}`, 380, 750, { font: p.serif, size: 13 });
  p.t(`Subtotal $${dinero(f.subtotal)}`, 380, 734, o);
  p.t(`I.V.A. trasladado $${dinero(f.iva)}`, 380, 720, o);
  p.t("Comprobante Fiscal Digital por Internet", 40, 750, { font: p.serif, size: 13 });
  p.t(`UUID: ${f.uuid.toLowerCase()}`, 40, 730, o);
  p.t(`Fecha y hora de certificación: ${dma(f.timbrado)}`, 40, 716, o);
  p.t(`Fecha y hora de expedición: ${dma(f.fecha)}`, 40, 702, o);
  p.t("CLIENTE", 40, 676, { font: p.serif, size: 11 });
  p.t(f.receptor.nombre, 40, 662, o);
  p.t(`R.F.C. ${f.receptor.rfc}    Uso del CFDI: ${f.uso}    Régimen fiscal receptor: ${f.receptor.regimen}`, 40, 648, o);
  p.t("EXPEDIDO POR", 40, 622, { font: p.serif, size: 11 });
  p.t(f.emisor.nombre, 40, 608, o);
  p.t(`R.F.C. ${f.emisor.rfc}    Lugar de expedición: ${f.lugar}`, 40, 594, o);
  p.t(`Efecto del comprobante: Ingreso     Método de pago: ${f.metodoPago}     Forma de pago: ${f.formaPago}     Moneda: ${f.moneda}`, 40, 570, o);
  let y = 540;
  p.t("Descripción", 40, y, o);
  p.t("Clave SAT", 290, y, o);
  p.t("Unidad", 360, y, o);
  p.d("Cantidad", 450, y, o);
  p.d("Precio", 510, y, o);
  p.d("Importe", 572, y, o);
  p.linea(40, y - 4, 572, y - 4);
  for (const c of f.conceptos) {
    y -= 16;
    p.t(c.descripcion, 40, y, o);
    p.t(c.clave, 290, y, o);
    p.t(c.unidad, 360, y, o);
    p.d(String(c.cantidad), 450, y, o);
    p.d(dinero(c.valorUnitario), 510, y, o);
    p.d(dinero(c.importe), 572, y, o);
  }
  p.t(`RFC del proveedor de certificación: SAT970701NN3`, 40, 80, o);
  return p.doc.save();
}

// 3) Dos columnas: emisor a la izquierda y receptor a la derecha, con los mismos rótulos en ambas.
async function disenoDosColumnas(f) {
  const p = await lienzo();
  p.t("EMISOR", 40, 750, { font: p.negrita, size: 11 });
  p.t("RECEPTOR", 320, 750, { font: p.negrita, size: 11 });
  p.t(f.emisor.nombre, 40, 734);
  p.t(f.receptor.nombre, 320, 734);
  p.t(`RFC: ${f.emisor.rfc}`, 40, 720);
  p.t(`RFC: ${f.receptor.rfc}`, 320, 720);
  p.t(`Régimen fiscal: ${f.emisor.regimen}`, 40, 706);
  p.t(`Uso CFDI: ${f.uso}`, 320, 706);
  p.t(`C.P. ${f.lugar}`, 40, 692);
  p.t(`C.P. ${f.receptor.cp}`, 320, 692);
  p.linea(40, 682, 572, 682);
  p.t(`Folio Fiscal: ${f.uuid}`, 40, 666);
  p.t(`Serie y folio: ${f.serie} ${f.folio}`, 320, 666);
  p.t(`Fecha de emisión: ${f.fecha.replace("T", " ")}`, 40, 652);
  p.t(`Fecha de timbrado: ${f.timbrado.replace("T", " ")}`, 320, 652);
  p.t(`Tipo de comprobante: (I) Ingreso`, 40, 638);
  p.t(`Forma de pago: ${f.formaPago}   Método de pago: ${f.metodoPago}`, 320, 638);
  let y = 606;
  p.caja(40, y - 4, 532, 14, 0.85);
  p.t("Cantidad", 44, y, { font: p.negrita });
  p.t("Clave unidad", 96, y, { font: p.negrita });
  p.t("Clave prod/serv", 166, y, { font: p.negrita });
  p.t("Concepto", 246, y, { font: p.negrita });
  p.d("Valor unitario", 500, y, { font: p.negrita });
  p.d("Importe", 568, y, { font: p.negrita });
  for (const c of f.conceptos) {
    y -= 16;
    p.t(String(c.cantidad), 44, y);
    p.t(c.unidad, 96, y);
    p.t(c.clave, 166, y);
    p.t(c.descripcion, 246, y);
    p.d(`$${dinero(c.valorUnitario)}`, 500, y);
    p.d(`$${dinero(c.importe)}`, 568, y);
  }
  y -= 34;
  // Totales como tabla: rótulos en un renglón e importes en el siguiente.
  p.t("Subtotal", 330, y, { font: p.negrita });
  p.t("IVA 16%", 420, y, { font: p.negrita });
  p.t("Total", 510, y, { font: p.negrita });
  p.t(dinero(f.subtotal), 330, y - 14);
  p.t(dinero(f.iva), 420, y - 14);
  p.t(dinero(f.total), 510, y - 14);
  return p.doc.save();
}

// 4) Ficha: cada concepto como lista de etiquetas, con retenciones (recibo de honorarios), letra monoespaciada.
async function disenoFicha(f) {
  const p = await lienzo();
  const o = { font: p.mono, size: 9 };
  p.t("RECIBO DE HONORARIOS - CFDI", 40, 752, { font: p.mono, size: 12 });
  p.t(`Nombre emisor: ${f.emisor.nombre}`, 40, 730, o);
  p.t(`RFC emisor: ${f.emisor.rfc}`, 40, 718, o);
  p.t(`Nombre receptor: ${f.receptor.nombre}`, 40, 700, o);
  p.t(`RFC receptor: ${f.receptor.rfc}`, 40, 688, o);
  p.t(`Uso de CFDI: ${f.uso}`, 40, 676, o);
  p.t(`Folio fiscal (UUID):`, 40, 656, o);
  p.t(f.uuid, 40, 644, o);
  p.t(`Fecha de emisión: ${f.fecha}`, 40, 626, o);
  p.t(`Fecha de certificación del CFDI: ${f.timbrado}`, 40, 614, o);
  p.t(`Tipo de comprobante: Ingreso`, 40, 602, o);
  p.t(`Forma de pago: ${f.formaPago}`, 40, 590, o);
  p.t(`Metodo de pago: ${f.metodoPago}`, 40, 578, o);
  let y = 550;
  f.conceptos.forEach((c, i) => {
    p.t(`CONCEPTO ${i + 1}`, 40, y, o);
    p.t(`Clave prod. serv.: ${c.clave}`, 60, y - 12, o);
    p.t(`Descripción: ${c.descripcion}`, 60, y - 24, o);
    p.t(`Cantidad: ${c.cantidad}`, 60, y - 36, o);
    p.t(`Unidad: ${c.unidad}`, 200, y - 36, o);
    p.t(`Valor unitario: ${dinero(c.valorUnitario)}`, 60, y - 48, o);
    p.t(`Importe: ${dinero(c.importe)}`, 60, y - 60, o);
    y -= 84;
  });
  p.t(`Subtotal: ${dinero(f.subtotal)}`, 340, y, o);
  p.t(`IVA trasladado 16%: ${dinero(f.iva)}`, 340, y - 12, o);
  p.t(`ISR retenido: ${dinero(f.retIsr)}`, 340, y - 24, o);
  p.t(`IVA retenido: ${dinero(f.retIva)}`, 340, y - 36, o);
  p.t(`Total: ${dinero(f.total)}`, 340, y - 48, o);
  return p.doc.save();
}

// 5) Varias páginas: muchos conceptos (algunos a tasa 0) que pasan a la segunda página; totales al final.
async function disenoVariasPaginas(f) {
  const p = await lienzo();
  const cabecera = () => {
    p.t(f.emisor.nombre, 40, 760, { font: p.negrita, size: 11 });
    p.t(`RFC: ${f.emisor.rfc}`, 40, 746);
  };
  cabecera();
  p.t(`Facturado a: ${f.receptor.nombre}`, 40, 724);
  p.t(`RFC cliente: ${f.receptor.rfc}`, 40, 712);
  p.t(`Folio fiscal: ${f.uuid}`, 300, 760);
  p.t(`Fecha de emisión: ${dma(f.fecha)}`, 300, 746);
  p.t(`Fecha de certificación: ${dma(f.timbrado)}`, 300, 732);
  p.t(`Uso CFDI: ${f.uso}   Tipo de comprobante: I   Método de pago: ${f.metodoPago}`, 300, 718);
  p.t(`Forma de pago: ${f.formaPago}   Moneda: ${f.moneda}`, 300, 704);
  const encabezado = (y) => {
    p.t("ClaveProdServ", 40, y, { font: p.negrita });
    p.t("Descripción", 120, y, { font: p.negrita });
    p.d("Cantidad", 400, y, { font: p.negrita });
    p.d("Valor unit.", 480, y, { font: p.negrita });
    p.d("Importe", 568, y, { font: p.negrita });
    p.linea(40, y - 4, 572, y - 4);
  };
  let y = 676;
  encabezado(y);
  for (const c of f.conceptos) {
    y -= 22;
    if (y < 80) {
      p.t("Continúa en la página siguiente", 40, 50, { size: 8 });
      p.nueva();
      cabecera();
      y = 700;
      encabezado(y + 22);
    }
    p.t(c.clave, 40, y);
    p.t(c.descripcion, 120, y);
    p.d(c.cantidad.toFixed(3), 400, y);
    p.d(dinero(c.valorUnitario), 480, y);
    p.d(dinero(c.importe), 568, y);
  }
  y -= 40;
  p.d("SUBTOTAL", 480, y);
  p.d(dinero(f.subtotal), 568, y);
  p.d("IMPUESTOS TRASLADADOS IVA", 480, y - 14);
  p.d(dinero(f.iva), 568, y - 14);
  p.d("TOTAL", 480, y - 28, { font: p.negrita });
  p.d(dinero(f.total), 568, y - 28, { font: p.negrita });
  return p.doc.save();
}

// 6) Datos mínimos: solo UUID, RFC, fecha y total. Todo lo demás debe quedar PENDIENTE.
async function disenoMinimo(f) {
  const p = await lienzo();
  p.t("Comprobante", 40, 750, { size: 14 });
  p.t(`Folio Fiscal ${f.uuid}`, 40, 720);
  p.t(`Emisor RFC ${f.emisor.rfc}`, 40, 700);
  p.t(`Receptor RFC ${f.receptor.rfc}`, 40, 686);
  p.t(`Fecha: ${dma(f.fecha)}`, 40, 672);
  p.t(`Total $ ${dinero(f.total)}`, 40, 640, { size: 12 });
  return p.doc.save();
}

// 7) Diseño original (el que ya se leía antes de E4), con un solo concepto: no debe dejar de leerse.
async function disenoOriginal(f) {
  const p = await lienzo();
  const c = f.conceptos[0];
  p.t(f.emisor.nombre.toUpperCase(), 40, 760, { font: p.negrita, size: 11 });
  p.t(f.emisor.rfc, 40, 746);
  p.t(`REGIMEN FISCAL EMISOR: ${f.emisor.regimen}`, 40, 732);
  p.t(`SERIE: ${f.serie}`, 400, 760);
  p.t(`FOLIO: ${f.folio}`, 400, 746);
  p.t(`FECHA Y HORA DE EMISIÓN ${dma(f.fecha).slice(0, 16)}`, 400, 732);
  p.t(`LUGAR DE EXPEDICIÓN: ${f.lugar}`, 400, 718);
  p.t(`TIPO DE COMPROBANTE: ${f.tipo}`, 400, 704);
  p.t(`RFC : ${f.receptor.rfc}`, 40, 690);
  p.t(`REGIMEN FISCAL RECEPTOR: ${f.receptor.regimen}`, 40, 676);
  p.t(`${f.uso} - Gastos en general`, 40, 662);
  p.t(`FORMA DE PAGO: ${f.formaPago}`, 40, 648);
  p.t(`${f.metodoPago} - Pago en una sola exhibición`, 200, 648);
  p.t(`MONEDA: ${f.moneda}`, 400, 648);
  p.t(`${c.cantidad.toFixed(3)} PZA ${c.unidad} ${c.clave}-${c.descripcion}`, 40, 610);
  p.t(`${c.valorUnitario.toFixed(6)} ${c.iva.toFixed(2)} ${c.importe.toFixed(2)}`, 40, 596);
  p.t(`${f.subtotal.toFixed(2)}`, 500, 560);
  p.t(`${f.iva.toFixed(2)}`, 500, 546);
  p.t(`${f.total.toFixed(2)}`, 500, 532);
  p.t(`Folio Fiscal: ${f.uuid}`, 40, 500);
  p.t(`Fecha Hora de Certificación: ${dma(f.timbrado).slice(0, 16)}`, 40, 486);
  p.t(`SELLO DIGITAL DE CFDI:`, 40, 460);
  p.t(f.sello, 40, 448, { size: 6 });
  p.t(`MUNICIPIO`, 40, 430);
  return p.doc.save();
}

export const DISENOS = [
  { nombre: "tabla", generar: disenoTabla, opciones: { conceptos: 3 } },
  { nombre: "otro-orden", generar: disenoOtroOrden, opciones: { conceptos: 2 } },
  { nombre: "dos-columnas", generar: disenoDosColumnas, opciones: { conceptos: 4 } },
  { nombre: "ficha", generar: disenoFicha, opciones: { conceptos: 2, honorarios: true } },
  { nombre: "varias-paginas", generar: disenoVariasPaginas, opciones: { conceptos: 38, tasaCero: [2, 9, 30] } },
  { nombre: "minimo", generar: disenoMinimo, opciones: { conceptos: 1 } },
  { nombre: "original", generar: disenoOriginal, opciones: { conceptos: 1 } },
];

// Un PDF por diseño, con sus datos esperados. La semilla cambia los datos, no el diseño.
export async function generarPdfs(semilla = 1) {
  const salida = [];
  for (const [i, d] of DISENOS.entries()) {
    const datos = datosFactura(semilla * 100 + i, d.opciones);
    salida.push({ nombre: d.nombre, datos, bytes: await d.generar(datos) });
  }
  return salida;
}

export async function generarPdf(nombre, semilla) {
  const d = DISENOS.find((x) => x.nombre === nombre);
  const datos = datosFactura(semilla, d.opciones);
  return { nombre, datos, bytes: await d.generar(datos) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const carpeta = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), "salida");
  mkdirSync(carpeta, { recursive: true });
  for (const p of await generarPdfs()) {
    writeFileSync(join(carpeta, `${p.nombre}.pdf`), p.bytes);
    writeFileSync(join(carpeta, `${p.nombre}.json`), JSON.stringify(p.datos, null, 2));
  }
  console.log(`PDF sintéticos escritos en ${carpeta}`);
}
