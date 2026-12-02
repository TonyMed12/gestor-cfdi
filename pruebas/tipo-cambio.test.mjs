// L7: tipo de cambio de las facturas en otra moneda. Reglas puras (src/lib/tipo-cambio.ts), su lectura del XML
// (src/lib/cfdi.ts) y los textos en español de México (src/lib/formato.ts).
import assert from "node:assert/strict";
import { test } from "node:test";
import { detalleCfdi, leerCfdi } from "../src/lib/cfdi.ts";
import { dinero, equivalenteEnPesos, fechaHoraMx } from "../src/lib/formato.ts";
import { aPesos, factorAPesos, faltaTipoCambio, leerTipoCambio, textoTipoCambio, tipoCambioDeXml } from "../src/lib/tipo-cambio.ts";

const cfdi = ({ moneda = "USD", tipoCambio = ' TipoCambio="18.5032"' } = {}) => `<?xml version="1.0" encoding="utf-8"?>
<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" Version="4.0" Fecha="2026-10-28T09:00:00" FormaPago="03" MetodoPago="PUE"
  SubTotal="100.00" Moneda="${moneda}"${tipoCambio} Total="116.00" TipoDeComprobante="I" Exportacion="01" LugarExpedicion="64000">
  <cfdi:Emisor Rfc="XEXX010101000" Nombre="Internet Ejemplo LLC" RegimenFiscal="616"/>
  <cfdi:Receptor Rfc="CEJ190312AB1" Nombre="Consultores Ejemplo SC" DomicilioFiscalReceptor="64000" RegimenFiscalReceptor="601" UsoCFDI="G03"/>
  <cfdi:Conceptos>
    <cfdi:Concepto ClaveProdServ="81112100" Cantidad="1" ClaveUnidad="E48" Descripcion="Internet" ValorUnitario="100.00" Importe="100.00" ObjetoImp="02">
      <cfdi:Impuestos><cfdi:Traslados><cfdi:Traslado Base="100.00" Impuesto="002" TipoFactor="Tasa" TasaOCuota="0.160000" Importe="16.00"/></cfdi:Traslados></cfdi:Impuestos>
    </cfdi:Concepto>
  </cfdi:Conceptos>
  <cfdi:Impuestos TotalImpuestosTrasladados="16.00"/>
  <cfdi:Complemento>
    <tfd:TimbreFiscalDigital xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" Version="1.1" UUID="C7000011-0000-4000-8000-000000000011" FechaTimbrado="2026-10-28T09:00:30"/>
  </cfdi:Complemento>
</cfdi:Comprobante>`;

test("L7: la lectura del CFDI guarda el TipoCambio del comprobante", () => {
  const r = leerCfdi(cfdi());
  assert.equal(r.error, undefined);
  assert.equal(r.factura.moneda, "USD");
  assert.equal(r.factura.tipo_cambio, "18.5032");
  assert.equal(detalleCfdi(cfdi()).tipoCambio, "18.5032");
});

test("L7: sin TipoCambio (o con uno inválido) la factura se lee igual y queda sin tipo de cambio", () => {
  for (const tipoCambio of ["", ' TipoCambio="abc"', ' TipoCambio="0"', ' TipoCambio="-18.5"', ' TipoCambio="18,50"']) {
    const r = leerCfdi(cfdi({ tipoCambio }));
    assert.equal(r.error, undefined, tipoCambio);
    assert.equal(r.factura.tipo_cambio, null, tipoCambio);
    assert.equal(detalleCfdi(cfdi({ tipoCambio })).tipoCambio, null, tipoCambio);
  }
  // En pesos puede venir TipoCambio="1": se lee, pero no cambia nada (factorAPesos da 1).
  assert.equal(leerCfdi(cfdi({ moneda: "MXN", tipoCambio: ' TipoCambio="1"' })).factura.tipo_cambio, "1");
});

test("L7: el tipo de cambio capturado a mano debe ser un número positivo con hasta 6 decimales", () => {
  assert.deepEqual(leerTipoCambio("18.5032"), { tipoCambio: 18.5032 });
  assert.deepEqual(leerTipoCambio(" 20 "), { tipoCambio: 20 });
  assert.deepEqual(leerTipoCambio("0.052345"), { tipoCambio: 0.052345 }); // por ejemplo, yenes
  for (const malo of ["", "   ", null, undefined, "abc", "18,50", "-1", "0", "0.0", "1e3", "18.1234567", "1000000", "$18.50"]) {
    assert.ok("error" in leerTipoCambio(malo), `debió rechazar «${malo}»`);
  }
  assert.equal(tipoCambioDeXml("18.50"), "18.50");
  assert.equal(tipoCambioDeXml(undefined), null);
});

test("L7: conversión a pesos", () => {
  assert.equal(factorAPesos("MXN", null), 1);
  assert.equal(factorAPesos("MXN", 20), 1); // en pesos el tipo de cambio no cuenta
  assert.equal(factorAPesos("USD", 18.5), 18.5);
  for (const sin of [null, undefined, 0, -3, Number.NaN, Infinity]) assert.equal(factorAPesos("USD", sin), null);
  assert.equal(aPesos(116, "USD", 18.5), 2146);
  assert.equal(aPesos(33.33, "USD", 17.4567), 581.83); // 581.831811
  assert.equal(aPesos(116, "MXN", null), 116);
  assert.equal(aPesos(116, "USD", null), null);
  assert.equal(faltaTipoCambio("USD", null), true);
  assert.equal(faltaTipoCambio("USD", 18.5), false);
  assert.equal(faltaTipoCambio("MXN", null), false);
  assert.equal(faltaTipoCambio("XXX", null), false); // complemento de pago: sin moneda
});

test("L7: textos en español de México", () => {
  assert.equal(textoTipoCambio(18.5), "18.5000");
  assert.equal(textoTipoCambio(17.456789), "17.456789");
  assert.equal(dinero("3016", "MXN"), "$3,016.00");
  assert.equal(equivalenteEnPesos(116, "USD", 18.5), "$2,146.00 MXN (TC 18.5000)");
  assert.equal(equivalenteEnPesos("116.00", "USD", 18.5), "$2,146.00 MXN (TC 18.5000)");
  assert.equal(equivalenteEnPesos(116, "USD", null), null); // falta el tipo de cambio
  assert.equal(equivalenteEnPesos(116, "MXN", null), null); // ya está en pesos
  // Fecha y hora del centro de México, con el mes en español.
  const fecha = fechaHoraMx("2026-10-15T18:00:00+00:00");
  assert.match(fecha, /15 oct 2026/);
  assert.match(fecha, /12:00/);
  assert.equal(fechaHoraMx("no es fecha"), "no es fecha");
});
