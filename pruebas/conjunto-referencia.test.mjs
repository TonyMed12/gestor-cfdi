// M1: conjunto de referencia de más de 50 XML. Todos los campos leídos deben coincidir con el esperado,
// y todos deben cumplir el esquema oficial (E1) salvo los inválidos a propósito.
// Datos, cobertura y cómo añadir XML reales: pruebas/conjunto-referencia/LEEME.md.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { leerCfdi } from "../src/lib/cfdi.ts";
import { leerCfdiValidado, validarXsd } from "../src/lib/validar-xsd.ts";

const carpeta = new URL("./conjunto-referencia/", import.meta.url);
const esperados = JSON.parse(readFileSync(new URL("esperado.json", carpeta), "utf8"));
const xmlDe = (archivo) => readFileSync(new URL(`xml/${archivo}`, carpeta), "utf8");

// Campos que devuelve leerCfdi. Si el lector gana un campo, se añade aquí y al esperado: así ninguno queda sin comparar.
const CAMPOS_FACTURA = [
  "uuid_fiscal", "tipo_comprobante", "rfc_emisor", "nombre_emisor", "rfc_receptor", "nombre_receptor", "uso_cfdi",
  "forma_pago", "metodo_pago", "subtotal", "total", "moneda", "tipo_cambio", "emitido_en", "timbrado_en", "sello",
  "regimen_receptor", "relacionados",
];
const CAMPOS_CONCEPTO = ["clave_prod_serv", "descripcion", "cantidad", "unidad", "importe", "objeto_impuesto", "impuestos"];
const CAMPOS_IMPUESTO = ["tipo", "impuesto", "tasa", "importe"];

test("el conjunto tiene 50 XML o más y cada XML tiene su esperado", () => {
  const enDisco = readdirSync(new URL("xml/", carpeta)).filter((n) => n.endsWith(".xml")).sort();
  assert.ok(enDisco.length >= 50, `solo hay ${enDisco.length}`);
  assert.deepEqual(esperados.map((e) => e.archivo).sort(), enDisco);
});

test("cubre los casos que pide la tarea", () => {
  const cubiertos = new Set(esperados.flatMap((e) => e.cubre));
  const pedidos = [
    "cancelado", "retenciones", "varios-conceptos", "exento", "cedular", "impuestos-locales", "nota-credito", "pago", "nomina",
    "moneda-extranjera", "descuento", "tasa0", "ieps", "relacionados", "traslado", "complemento", "addenda", "xsd-invalido",
  ];
  for (const p of pedidos) assert.ok(cubiertos.has(p), `falta un caso de: ${p}`);
  assert.ok(esperados.filter((e) => e.estadoSat === "cancelada").length >= 2);
});

test("todos cumplen el esquema oficial, salvo los inválidos a propósito", async () => {
  // Los que no son XML bien formados o no son CFDI 4.0 no se mandan al esquema: los explica leerCfdi.
  const aValidar = esperados.filter((e) => e.factura || e.xsd || e.error === "El CFDI no está timbrado (no tiene Timbre Fiscal Digital)");
  assert.ok(aValidar.filter((e) => e.xsd).length >= 3);
  const fallas = await validarXsd(aValidar.map((e) => xmlDe(e.archivo)));
  aValidar.forEach((e, i) => {
    const motivo = fallas[i]?.motivo ?? null;
    if (e.xsd) assert.equal(motivo, `No cumple el esquema oficial del CFDI 4.0: ${e.xsd}`, e.archivo);
    else assert.equal(motivo, null, `${e.archivo}: ${motivo}`);
  });
});

for (const e of esperados.filter((x) => x.factura)) {
  test(`${e.archivo}: todos los campos leídos coinciden`, () => {
    const leido = leerCfdi(xmlDe(e.archivo));
    assert.equal(leido.error, undefined, leido.error);
    // Ni un campo de más ni de menos: lo que el lector devuelve es exactamente lo esperado.
    assert.deepEqual(Object.keys(leido.factura).sort(), [...CAMPOS_FACTURA].sort());
    for (const campo of CAMPOS_FACTURA) assert.deepEqual(leido.factura[campo], e.factura[campo], `factura.${campo}`);
    assert.equal(leido.conceptos.length, e.conceptos.length, "número de conceptos");
    leido.conceptos.forEach((k, i) => {
      // El descuento solo viene en los conceptos que lo traen.
      assert.deepEqual(Object.keys(k).sort(), [...CAMPOS_CONCEPTO, ...(e.conceptos[i].descuento ? ["descuento"] : [])].sort());
      assert.equal(k.descuento, e.conceptos[i].descuento, `concepto ${i + 1}: descuento`);
      for (const campo of CAMPOS_CONCEPTO) assert.deepEqual(k[campo], e.conceptos[i][campo], `concepto ${i + 1}: ${campo}`);
      for (const imp of k.impuestos) assert.deepEqual(Object.keys(imp).sort(), [...CAMPOS_IMPUESTO].sort());
    });
    assert.equal(leido.exclusion, e.exclusion, "motivo de exclusión");
  });
}

test("los rechazados se rechazan con su motivo", async () => {
  const rechazados = esperados.filter((x) => !x.factura);
  assert.ok(rechazados.length >= 5);
  for (const e of rechazados) {
    const leido = await leerCfdiValidado(xmlDe(e.archivo));
    assert.equal(leido.error, e.error, e.archivo);
  }
});
