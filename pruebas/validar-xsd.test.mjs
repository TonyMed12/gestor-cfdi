// E1: un XML se valida contra el esquema oficial del CFDI 4.0 (esquemas/cfdi/) antes de leerse.
// Un atributo inválido se rechaza con el nombre del atributo; los XML de referencia pasan.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { leerCfdiValidado, traducirErrorXsd, validarXsd } from "../src/lib/validar-xsd.ts";

const carpeta = new URL("./conjunto-resumen/xml/", import.meta.url);
const base = readFileSync(new URL("04-renta-persona-fisica.xml", carpeta), "utf8");
const motivo = async (xml) => (await validarXsd([xml]))[0]?.motivo ?? null;

test("los XML de referencia del resumen cumplen el esquema", async () => {
  const nombres = readdirSync(carpeta).filter((n) => n.endsWith(".xml"));
  assert.equal(nombres.length, 11);
  const fallas = await validarXsd(nombres.map((n) => readFileSync(new URL(n, carpeta), "utf8")));
  nombres.forEach((n, i) => assert.equal(fallas[i], null, `${n}: ${fallas[i]?.motivo}`));
});

test("un atributo con valor fuera de catálogo se rechaza con su nombre", async () => {
  const m = await motivo(base.replace('Moneda="MXN"', 'Moneda="PESOS"'));
  assert.equal(m, "No cumple el esquema oficial del CFDI 4.0: El atributo Moneda del nodo Comprobante tiene el valor \"PESOS\", que no está en el catálogo del SAT");
});

test("formato, rango, atributo vacío, faltante y no permitido nombran el atributo", async () => {
  assert.match(await motivo(base.replace('Fecha="2026-10-01T08:00:00"', 'Fecha="2026-10-01"')),
    /El atributo Fecha del nodo Comprobante tiene el valor "2026-10-01", que no es válido$/);
  assert.match(await motivo(base.replace('Total="9533.33"', 'Total="-1"')),
    /El atributo Total del nodo Comprobante tiene el valor "-1", que está fuera del rango permitido$/);
  assert.match(await motivo(base.replace('Rfc="PELJ800101AB1"', 'Rfc=""')),
    /El atributo Rfc del nodo Emisor está vacío, que no tiene la longitud permitida$/);
  assert.match(await motivo(base.replace(' LugarExpedicion="64000"', "")),
    /Falta el atributo obligatorio LugarExpedicion en el nodo Comprobante$/);
  assert.match(await motivo(base.replace('Exportacion="01"', 'Exportacion="01" Inventado="x"')),
    /El atributo Inventado del nodo Comprobante no está permitido en el CFDI 4\.0$/);
  assert.match(await motivo(base.replace('ClaveProdServ="80131502"', 'ClaveProdServ="99999999"')),
    /El atributo ClaveProdServ del nodo Concepto tiene el valor "99999999", que no está en el catálogo del SAT$/);
});

test("catálogos enormes (código postal, clave de producto): se rechazan sin esperar a libxml2", async () => {
  const inicio = Date.now();
  assert.match(await motivo(base.replace('LugarExpedicion="64000"', 'LugarExpedicion="00001"')),
    /El atributo LugarExpedicion del nodo Comprobante tiene el valor "00001", que no está en el catálogo del SAT$/);
  assert.match(await motivo(base.replace('DomicilioFiscalReceptor="64000"', 'DomicilioFiscalReceptor="ABCDE"')),
    /El atributo DomicilioFiscalReceptor del nodo Receptor tiene el valor "ABCDE"/);
  assert.ok(Date.now() - inicio < 2000, `tardó ${Date.now() - inicio} ms`);
});

test("nodos faltantes o fuera de lugar se explican", async () => {
  assert.match(await motivo(base.replace(/<cfdi:Conceptos>[\s\S]*<\/cfdi:Conceptos>/, "")),
    /El nodo Impuestos no va en ese lugar \(se esperaba Conceptos\)$/);
  assert.match(await motivo(base.replace(/<cfdi:Receptor[^>]*\/>/, "")),
    /El nodo Conceptos no va en ese lugar \(se esperaba Receptor\)$/);
});

test("varios incumplimientos: se listan los tres primeros y se cuenta el resto", async () => {
  const m = await motivo(base.replace('Moneda="MXN"', 'Moneda="X"').replace('Exportacion="01"', 'Exportacion="9"')
    .replace('FormaPago="03"', 'FormaPago="ZZ"').replace('MetodoPago="PUE"', 'MetodoPago="NO"'));
  assert.equal(m.split("; ").length, 3);
  assert.match(m, / \(y 1 más\)$/);
});

test("un complemento o una addenda sin esquema no se rechazan", async () => {
  assert.equal(await motivo(base.replace("<tfd:", '<x:Algo xmlns:x="urn:x" a="1"><x:b/></x:Algo><tfd:')), null);
  assert.equal(await motivo(base.replace("</cfdi:Comprobante>", '<cfdi:Addenda><Pedido num="1"><l/></Pedido></cfdi:Addenda></cfdi:Comprobante>')), null);
});

test("un complemento con esquema sí se valida (timbre sin UUID)", async () => {
  assert.match(await motivo(base.replace(/ UUID="[^"]+"/, "")), /Falta el atributo obligatorio UUID en el nodo TimbreFiscalDigital$/);
});

test("un XML mal formado o con entidades externas no es un XML válido", async () => {
  assert.equal(await motivo(base.replace("</cfdi:Comprobante>", "")), "El archivo no es un XML válido");
  const conEntidad = base.replace("?>", '?><!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]>').replace('Nombre="Juan', 'Nombre="&x;Juan');
  assert.equal(await motivo(conEntidad), "El archivo no es un XML válido");
});

test("un lote devuelve el resultado de cada archivo en su orden", async () => {
  const r = await validarXsd([base, base.replace('Moneda="MXN"', 'Moneda="PESOS"'), "<a>", base]);
  assert.deepEqual(r.map((f) => f === null), [true, false, false, true]);
  assert.match(r[1].motivo, /Moneda/);
  assert.equal(r[2].motivo, "El archivo no es un XML válido");
});

test("leerCfdiValidado: lee el válido, rechaza por esquema y conserva los motivos claros de leerCfdi", async () => {
  const bien = await leerCfdiValidado(base);
  assert.equal(bien.error, undefined);
  assert.equal(bien.factura.uuid_fiscal, "C7000004-0000-4000-8000-000000000004");

  const mal = await leerCfdiValidado(base.replace('UsoCFDI="G03"', 'UsoCFDI="G99"'));
  assert.match(mal.error, /El atributo UsoCFDI del nodo Receptor tiene el valor "G99", que no está en el catálogo del SAT/);

  const v33 = await leerCfdiValidado(base.replace("cfd/4", "cfd/3").replace('Version="4.0"', 'Version="3.3"'));
  assert.equal(v33.error, "Solo se aceptan CFDI 4.0 (este es versión 3.3)");
  assert.equal((await leerCfdiValidado("esto no es xml")).error, "No es un CFDI: no tiene el nodo Comprobante");
  // Cumple el esquema (el complemento es opcional), pero sin timbre no es una factura: lo dice leerCfdi.
  const sinTimbre = await leerCfdiValidado(base.replace(/<cfdi:Complemento>[\s\S]*<\/cfdi:Complemento>/, ""));
  assert.equal(sinTimbre.error, "El CFDI no está timbrado (no tiene Timbre Fiscal Digital)");
});

test("traducirErrorXsd: mensajes de libxml2 que no llegan por los casos anteriores", () => {
  assert.equal(traducirErrorXsd("Element '{urn:x}Algo': No matching global element declaration available, but demanded by the strict wildcard."), null);
  assert.deepEqual(traducirErrorXsd("Element '{http://www.sat.gob.mx/cfd/3}Comprobante': No matching global declaration available for the validation root."),
    { motivo: "El nodo raíz Comprobante no es un Comprobante de CFDI 4.0", raizAjena: true });
  assert.equal(traducirErrorXsd("Element '{http://www.sat.gob.mx/cfd/4}Traslados': Missing child element(s). Expected is ( {http://www.sat.gob.mx/cfd/4}Traslado ).").motivo,
    "Al nodo Traslados le faltan nodos obligatorios (Traslado)");
});

test("la validación de un XML tarda menos de cinco segundos", async () => {
  const inicio = Date.now();
  await validarXsd([base]);
  assert.ok(Date.now() - inicio < 5000, `tardó ${Date.now() - inicio} ms`);
});
