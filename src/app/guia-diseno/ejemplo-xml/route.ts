// XML de ejemplo (datos inventados) para la galería de /guia-diseno: lo lee VistaPreviaArchivo.
const XML = `<?xml version="1.0" encoding="utf-8"?>
<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" Version="4.0" Serie="A" Folio="1042" Fecha="2026-10-07T09:30:00" FormaPago="03" MetodoPago="PUE" SubTotal="4000.00" Moneda="MXN" Total="4640.00" TipoDeComprobante="I" Exportacion="01" LugarExpedicion="64000">
  <cfdi:Emisor Rfc="PDE150101XY2" Nombre="Papelería Demo SA de CV" RegimenFiscal="601"/>
  <cfdi:Receptor Rfc="CEJ190312AB1" Nombre="Consultores Ejemplo SC" DomicilioFiscalReceptor="64000" RegimenFiscalReceptor="601" UsoCFDI="G03"/>
  <cfdi:Conceptos>
    <cfdi:Concepto ClaveProdServ="14111507" Cantidad="1" ClaveUnidad="E48" Descripcion="Papel para impresora" ValorUnitario="1500.00" Importe="1500.00" ObjetoImp="02"/>
    <cfdi:Concepto ClaveProdServ="44103103" Cantidad="1" ClaveUnidad="E48" Descripcion="Tóner para impresora" ValorUnitario="2500.00" Importe="2500.00" ObjetoImp="02"/>
  </cfdi:Conceptos>
  <cfdi:Impuestos TotalImpuestosTrasladados="640.00"/>
  <cfdi:Complemento>
    <tfd:TimbreFiscalDigital xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" Version="1.1" UUID="C7000003-0000-4000-8000-000000000003" FechaTimbrado="2026-10-07T09:30:30"/>
  </cfdi:Complemento>
</cfdi:Comprobante>
`;

export function GET() {
  return new Response(XML, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
