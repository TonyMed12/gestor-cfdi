// C9: lectura de los documentos relacionados de un complemento de pago (Pagos 2.0) y reglas de la alerta
// "PPD sin complemento" (src/lib/pagos.ts). La parte de la base se prueba en pruebas/pagos-y-tipo-cambio-sql.test.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { leerCfdi } from "../src/lib/cfdi.ts";
import { esperaComplemento, leerPagos, resumirPagos } from "../src/lib/pagos.ts";

const FACTURA_1 = "aaaaaaaa-0000-4000-8000-000000000001";
const FACTURA_2 = "AAAAAAAA-0000-4000-8000-000000000002";

const docto = (uuid, parcialidad, anterior, pagado, insoluto) =>
  `<pago20:DoctoRelacionado IdDocumento="${uuid}" MonedaDR="MXN" EquivalenciaDR="1" NumParcialidad="${parcialidad}" ImpSaldoAnt="${anterior}" ImpPagado="${pagado}" ImpSaldoInsoluto="${insoluto}" ObjetoImpDR="01"/>`;

const complemento = (pagos) => `<?xml version="1.0" encoding="utf-8"?>
<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" xmlns:pago20="http://www.sat.gob.mx/Pagos20" Version="4.0" Fecha="2026-11-05T10:00:00"
  SubTotal="0" Moneda="XXX" Total="0" TipoDeComprobante="P" Exportacion="01" LugarExpedicion="64000">
  <cfdi:Emisor Rfc="CEJ190312AB1" Nombre="Consultores Ejemplo SC" RegimenFiscal="601"/>
  <cfdi:Receptor Rfc="IEJ050505AB4" Nombre="Industrias Ejemplo SA de CV" DomicilioFiscalReceptor="64000" RegimenFiscalReceptor="601" UsoCFDI="CP01"/>
  <cfdi:Conceptos>
    <cfdi:Concepto ClaveProdServ="84111506" Cantidad="1" ClaveUnidad="ACT" Descripcion="Pago" ValorUnitario="0" Importe="0" ObjetoImp="01"/>
  </cfdi:Conceptos>
  <cfdi:Complemento>
    <pago20:Pagos Version="2.0">
      <pago20:Totales MontoTotalPagos="8000.00"/>
      ${pagos}
    </pago20:Pagos>
    <tfd:TimbreFiscalDigital xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" Version="1.1" UUID="BBBBBBBB-0000-4000-8000-000000000001" FechaTimbrado="2026-11-05T10:00:30"/>
  </cfdi:Complemento>
</cfdi:Comprobante>`;

test("C9: lee el documento relacionado de un complemento con un solo pago", () => {
  const xml = complemento(`<pago20:Pago FechaPago="2026-11-04T12:00:00" FormaDePagoP="03" MonedaP="MXN" TipoCambioP="1" Monto="5000.00">
    ${docto(FACTURA_1, 1, "11600.00", "5000.00", "6600.00")}</pago20:Pago>`);
  // El mismo XML es un CFDI de pago válido para la lectura general.
  const leido = leerCfdi(xml);
  assert.equal(leido.error, undefined);
  assert.equal(leido.factura.tipo_comprobante, "P");
  assert.deepEqual(leerPagos(xml), [{
    uuid_documento: FACTURA_1.toUpperCase(), // siempre en mayúsculas, como el folio fiscal guardado
    fecha_pago: "2026-11-04T12:00:00-06:00",
    forma_pago: "03",
    moneda_pago: "MXN",
    num_parcialidad: 1,
    moneda_dr: "MXN",
    imp_saldo_ant: "11600.00",
    imp_pagado: "5000.00",
    imp_saldo_insoluto: "6600.00",
  }]);
});

test("C9: varios pagos y varios documentos en el mismo complemento", () => {
  const xml = complemento(`
    <pago20:Pago FechaPago="2026-11-04T12:00:00" FormaDePagoP="03" MonedaP="MXN" Monto="5000.00">
      ${docto(FACTURA_1, 1, "11600.00", "3000.00", "8600.00")}
      ${docto(FACTURA_2, 1, "2000.00", "2000.00", "0.00")}
    </pago20:Pago>
    <pago20:Pago FechaPago="2026-11-20T12:00:00" FormaDePagoP="01" MonedaP="MXN" Monto="3000.00">
      ${docto(FACTURA_1, 2, "8600.00", "3000.00", "5600.00")}
    </pago20:Pago>`);
  const documentos = leerPagos(xml);
  assert.deepEqual(
    documentos.map((d) => [d.uuid_documento, d.num_parcialidad, d.imp_pagado, d.imp_saldo_insoluto, d.forma_pago]),
    [
      [FACTURA_1.toUpperCase(), 1, "3000.00", "8600.00", "03"],
      [FACTURA_2, 1, "2000.00", "0.00", "03"],
      [FACTURA_1.toUpperCase(), 2, "3000.00", "5600.00", "01"],
    ],
  );
});

test("C9: no rechaza nada: lo que no es un complemento o viene incompleto da una lista vacía o parcial", () => {
  assert.deepEqual(leerPagos("esto no es xml"), []);
  assert.deepEqual(leerPagos("<otra><cosa/></otra>"), []);
  assert.deepEqual(leerPagos(complemento("")), []); // complemento sin pagos
  // Una factura normal (el conjunto de C7) no trae documentos de pago.
  const papeleria = readFileSync(new URL("./conjunto-resumen/xml/03-papeleria.xml", import.meta.url), "utf8");
  assert.deepEqual(leerPagos(papeleria), []);
  // Un documento sin folio fiscal válido se omite; los importes mal escritos quedan vacíos.
  const xml = complemento(`<pago20:Pago FechaPago="ayer" FormaDePagoP="03" MonedaP="MXN" Monto="1">
    <pago20:DoctoRelacionado IdDocumento="no-es-uuid" ImpPagado="1.00"/>
    <pago20:DoctoRelacionado IdDocumento="${FACTURA_2}" NumParcialidad="x" ImpPagado="1,000.00"/></pago20:Pago>`);
  assert.deepEqual(leerPagos(xml), [{
    uuid_documento: FACTURA_2, fecha_pago: null, forma_pago: "03", moneda_pago: "MXN", num_parcialidad: null,
    moneda_dr: null, imp_saldo_ant: null, imp_pagado: null, imp_saldo_insoluto: null,
  }]);
});

test("C9: solo esperan complemento las facturas de ingreso PPD que siguen contando", () => {
  const f = (cambios = {}) => ({ tipoComprobante: "I", metodoPago: "PPD", estadoRevision: "por_revisar", estadoSat: "vigente", ...cambios });
  assert.equal(esperaComplemento(f()), true);
  assert.equal(esperaComplemento(f({ estadoRevision: "clasificado" })), true);
  assert.equal(esperaComplemento(f({ estadoSat: null })), true); // sin consultar al SAT
  assert.equal(esperaComplemento(f({ metodoPago: "PUE" })), false);
  assert.equal(esperaComplemento(f({ metodoPago: null })), false);
  assert.equal(esperaComplemento(f({ tipoComprobante: "E" })), false); // nota de crédito
  assert.equal(esperaComplemento(f({ tipoComprobante: "P" })), false); // el propio complemento
  assert.equal(esperaComplemento(f({ estadoSat: "cancelada" })), false);
  assert.equal(esperaComplemento(f({ estadoRevision: "excluido" })), false);
});

test("C9: lo pagado es la suma de las parcialidades y el saldo es el de la última", () => {
  assert.deepEqual(resumirPagos([]), { parcialidades: 0, pagado: null, saldoInsoluto: null });
  // Llegan en cualquier orden: la última parcialidad es la 2.
  assert.deepEqual(
    resumirPagos([
      { parcialidad: 2, pagado: 3000.1, saldoInsoluto: 5599.8, fecha: "2026-11-20T18:00:00Z" },
      { parcialidad: 1, pagado: 3000.1, saldoInsoluto: 8599.9, fecha: "2026-11-04T18:00:00Z" },
    ]),
    { parcialidades: 2, pagado: 6000.2, saldoInsoluto: 5599.8 },
  );
  // Sin número de parcialidad, la más reciente por fecha. Sin importes, no se inventa un pagado.
  assert.deepEqual(
    resumirPagos([
      { parcialidad: null, pagado: null, saldoInsoluto: 10, fecha: "2026-11-04T18:00:00Z" },
      { parcialidad: null, pagado: null, saldoInsoluto: 0, fecha: "2026-11-20T18:00:00Z" },
    ]),
    { parcialidades: 2, pagado: null, saldoInsoluto: 0 },
  );
});
