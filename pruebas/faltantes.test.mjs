// I1. Faltantes: PDF sin XML y CFDI relacionados cuyo original no está (criterio en docs/19-faltantes-avisos-y-anomalias.md).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  contarPorCliente, CRITERIO_FALTANTES, faltantesDePdf, faltantesDeRelacion, ordenarFaltantes,
} from "../src/lib/faltantes.ts";

const factura = (extra = {}) => ({
  id: "f1", cliente_id: "c1", archivo_id: "a1", uuid_fiscal: "AAAAAAAA-1111-4222-8333-444444444444", relacion: "recibida",
  tipo_comprobante: "I", rfc_emisor: "PRO010101AA1", nombre_emisor: "Proveedor Uno SA de CV", rfc_receptor: "CLI010101BB2",
  nombre_receptor: "Cliente SA", total: "1160.5", moneda: "MXN", emitido_en: "2026-11-15T10:00:00", estado_revision: "por_revisar", ...extra,
});

test("a) una factura leída de PDF es un faltante: falta su XML", () => {
  const [f] = faltantesDePdf([factura()]);
  assert.equal(f.tipo, "pdf_sin_xml");
  assert.deepEqual({ c: f.clienteId, fa: f.facturaId, a: f.archivoId, u: f.uuid }, { c: "c1", fa: "f1", a: "a1", u: "AAAAAAAA-1111-4222-8333-444444444444" });
  assert.equal(f.motivo, "Se leyó del PDF y su XML no ha llegado: factura de Proveedor Uno SA de CV por $1,160.50 del 15 de noviembre de 2026.");
  assert.equal(f.paraCliente, "Factura de Proveedor Uno SA de CV por $1,160.50 del 15 de noviembre de 2026 (folio fiscal AAAAAAAA-1111-4222-8333-444444444444): tenemos el PDF, falta el archivo XML.");
});

test("a) en emitidas se nombra al receptor; sin nombre, el RFC; otra moneda se indica", () => {
  const [f] = faltantesDePdf([factura({ relacion: "emitida", nombre_receptor: null, moneda: "USD", total: 100 })]);
  assert.match(f.paraCliente, /^Factura para CLI010101BB2 por \$100\.00 USD del/);
});

test("las facturas excluidas (canceladas, rechazadas) no generan faltantes", () => {
  assert.deepEqual(faltantesDePdf([factura({ estado_revision: "excluido" })]), []);
  const relacion = { tipo_relacion: "01", uuid_relacionado: "X", factura_relacionada_id: null, factura: factura({ estado_revision: "excluido" }) };
  assert.deepEqual(faltantesDeRelacion([relacion]), []);
});

test("b) un CFDI relacionado sin su original es un faltante; con el original enlazado, no", () => {
  const nota = factura({ id: "f2", archivo_id: "a2", tipo_comprobante: "E", total: 200 });
  const lista = faltantesDeRelacion([
    { tipo_relacion: "01", uuid_relacionado: "bbbbbbbb-1111-4222-8333-444444444444", factura_relacionada_id: null, factura: nota },
    { tipo_relacion: "04", uuid_relacionado: "CCCCCCCC-1111-4222-8333-444444444444", factura_relacionada_id: "f9", factura: nota },
  ]);
  assert.equal(lista.length, 1);
  assert.equal(lista[0].tipo, "relacionado_sin_original");
  assert.equal(lista[0].uuid, "BBBBBBBB-1111-4222-8333-444444444444");
  assert.equal(lista[0].facturaId, "f2");
  assert.match(lista[0].motivo, /lo relaciona \(nota de crédito\) y el original no está en el repositorio/);
  assert.match(lista[0].paraCliente, /^Factura con folio fiscal BBBBBBBB-1111-4222-8333-444444444444: la menciona el comprobante de Proveedor Uno SA de CV por \$200\.00 .* Falta su archivo XML\.$/);
});

test("b) el mismo original relacionado por varias facturas cuenta una vez por cliente", () => {
  const r = (id, cliente) => ({ tipo_relacion: "07", uuid_relacionado: "DDDD", factura_relacionada_id: null, factura: factura({ id, cliente_id: cliente }) });
  const lista = faltantesDeRelacion([r("f1", "c1"), r("f2", "c1"), r("f3", "c2")]);
  assert.deepEqual(lista.map((f) => f.clienteId), ["c1", "c2"]);
  assert.match(faltantesDeRelacion([{ ...r("f1", "c1"), tipo_relacion: "99" }])[0].motivo, /\(CFDI relacionado\)/);
});

test("el aviso al cliente no lleva datos internos (ids ni estados de revisión)", () => {
  const todos = [...faltantesDePdf([factura()]), ...faltantesDeRelacion([{ tipo_relacion: "01", uuid_relacionado: "X1", factura_relacionada_id: null, factura: factura() }])];
  for (const f of todos) assert.doesNotMatch(f.paraCliente, /\bf1\b|\ba1\b|por_revisar|repositorio|excluid/);
});

test("cuenta por cliente y ordena de la más antigua a la más reciente", () => {
  const lista = faltantesDePdf([
    factura({ id: "f1", cliente_id: "c1", emitido_en: "2026-11-20T00:00:00" }),
    factura({ id: "f2", cliente_id: "c2", emitido_en: "2026-10-01T00:00:00" }),
    factura({ id: "f3", cliente_id: "c1", emitido_en: "2026-09-05T00:00:00" }),
  ]);
  assert.deepEqual([...contarPorCliente(lista)], [["c1", 2], ["c2", 1]]);
  assert.deepEqual(ordenarFaltantes(lista).map((f) => f.facturaId), ["f3", "f2", "f1"]);
});

test("el criterio se puede cambiar: apagar un detector o limitar los tipos de relación", () => {
  const relacion = { tipo_relacion: "04", uuid_relacionado: "X", factura_relacionada_id: null, factura: factura() };
  const original = { ...CRITERIO_FALTANTES };
  try {
    CRITERIO_FALTANTES.pdfSinXml = false;
    CRITERIO_FALTANTES.tiposRelacion = ["01"];
    assert.deepEqual(faltantesDePdf([factura()]), []);
    assert.deepEqual(faltantesDeRelacion([relacion]), []);
    CRITERIO_FALTANTES.incluirExcluidas = true;
    CRITERIO_FALTANTES.tiposRelacion = null;
    assert.equal(faltantesDeRelacion([{ ...relacion, factura: factura({ estado_revision: "excluido" }) }]).length, 1);
  } finally {
    Object.assign(CRITERIO_FALTANTES, original);
  }
});

test("c) una factura PPD sin complemento de pago (la detecta el módulo de pagos) toma la forma de faltante", async () => {
  const { faltantesDePpd } = await import("../src/lib/faltantes.ts");
  const [f] = faltantesDePpd([{ facturaId: "f7", clienteId: "c1", uuid: "PPD-1", relacion: "emitida", contraparte: "Comprador SA", fecha: "2026-10-02T09:00:00", total: "5800", moneda: "MXN" }]);
  assert.deepEqual({ t: f.tipo, c: f.clienteId, fa: f.facturaId, u: f.uuid }, { t: "ppd_sin_pago", c: "c1", fa: "f7", u: "PPD-1" });
  assert.equal(f.motivo, "Factura PPD para Comprador SA por $5,800.00 del 2 de octubre de 2026 sin complemento de pago en el repositorio.");
  assert.match(f.paraCliente, /nos falta el XML del comprobante de pago \(complemento de pago\)\.$/);
});
