import assert from "node:assert/strict";
import { test } from "node:test";
import { esDeducible } from "../src/lib/deducibilidad.ts";
import { agruparExclusiones, calcularResumen, cuadraConPeriodo, facturasDeCategoria, motivoExclusion } from "../src/lib/resumen.ts";

test("las facturas excluidas del resumen se agrupan por motivo y el total cuadra con el periodo (C5)", () => {
  const r = calcularResumen([
    factura({ id: "A" }),
    factura({ id: "B", estadoRevision: "por_revisar" }),
    factura({ id: "C", estadoRevision: "por_revisar" }),
    factura({ id: "D", estadoSat: "cancelada" }),
    factura({ id: "E", estadoRevision: "por_confirmar" }),
    factura({ id: "F", estadoRevision: "excluido", motivoExclusion: "Los importes y los impuestos no suman el total" }),
  ]);
  assert.deepEqual(
    agruparExclusiones(r.excluidas).map((g) => [g.motivo, g.facturas.map((x) => x.id)]),
    [
      ["Pendiente de aprobar", ["B", "C"]],
      ["Cancelada ante el SAT", ["D"]],
      ["Excluida del resumen: Los importes y los impuestos no suman el total", ["F"]],
      ["Por confirmar", ["E"]],
    ],
  );
  assert.equal(r.incluidas, 1);
  assert.equal(cuadraConPeriodo(r.incluidas, r.excluidas.length, 6), true);
  assert.equal(cuadraConPeriodo(r.incluidas, r.excluidas.length, 7), false);
  assert.deepEqual(agruparExclusiones([]), []);
});

test("la marca por factura (A7) gana sobre la categoría en gastos deducibles e IVA acreditable", () => {
  // Misma factura de papelería (categoría deducible) con las tres marcas posibles, resuelta como en datos.ts.
  const conMarca = (marca) => calcularResumen([factura({
    conceptos: [{ importe: 1000, categoria: "Gastos de oficina y papelería", deducible: esDeducible(marca, true), impuestos: [iva(1000)] }],
  })]).totales;
  assert.deepEqual([conMarca(null).gastosDeducibles, conMarca(null).ivaAcreditable], [1000, 160]); // según la categoría
  assert.deepEqual([conMarca(true).gastosDeducibles, conMarca(true).ivaAcreditable], [1000, 160]);
  assert.deepEqual([conMarca(false).gastosDeducibles, conMarca(false).ivaAcreditable], [0, 0]); // no deducible
  assert.equal(conMarca(false).gastos, 1000); // el gasto sigue contando, solo no se deduce
  // Una categoría no deducible marcada como deducible por el contador sí se deduce.
  const r = calcularResumen([factura({
    conceptos: [{ importe: 500, categoria: "Gastos no deducibles", deducible: esDeducible(true, false), impuestos: [iva(500)] }],
  })]).totales;
  assert.deepEqual([r.gastosDeducibles, r.ivaAcreditable], [500, 80]);
});

test("C10: las facturas de una categoría son las incluidas que la componen y suman lo mismo que su fila", () => {
  const papeleria = "Gastos de oficina y papelería";
  const facturas = [
    factura({ id: "A" }),
    factura({ id: "B", total: 580, conceptos: [{ importe: 500, categoria: papeleria, deducible: false, impuestos: [iva(500)] }] }),
    factura({ id: "C", tipoComprobante: "E", total: 116, conceptos: [{ importe: 100, categoria: papeleria, deducible: true, impuestos: [iva(100)] }] }),
    factura({ id: "D", estadoRevision: "por_revisar" }), // pendiente: no entra
    factura({ id: "E", estadoSat: "cancelada" }), // cancelada: no entra
    factura({ id: "F", total: 116, conceptos: [{ importe: 100, categoria: "Combustible", deducible: true, impuestos: [iva(100)] }] }),
    factura({ id: "G", relacion: "emitida", conceptos: [{ importe: 1000, categoria: papeleria, deducible: true, impuestos: [iva(1000)] }] }),
  ];
  const aportes = facturasDeCategoria(facturas, "Gasto", papeleria);
  assert.deepEqual(aportes.map((a) => a.id), ["A", "B", "C"]); // ni pendientes, ni canceladas, ni otra categoría, ni ingresos
  assert.deepEqual(aportes.find((a) => a.id === "C").importe, -100); // la nota de crédito resta
  assert.deepEqual([aportes[1].gastoDeducible, aportes[1].ivaAcreditable], [0, 0]); // marcada no deducible (A7)

  const fila = calcularResumen(facturas).filas.find((f) => f.tipo === "Gasto" && f.categoria === papeleria);
  const suma = (campo) => aportes.reduce((s, a) => s + Math.round(a[campo] * 100), 0) / 100;
  for (const campo of ["importe", "gastoDeducible", "ivaTrasladado", "ivaAcreditable", "isrRetenido", "ivaRetenido"]) {
    assert.equal(suma(campo), fila[campo], campo);
  }
  assert.equal(aportes.length, fila.facturas);
  assert.deepEqual(facturasDeCategoria(facturas, "Ingreso", papeleria).map((a) => a.id), ["G"]);
  assert.deepEqual(facturasDeCategoria(facturas, "Gasto", "No existe"), []);
});

// Fábrica de facturas de prueba: aprobada, vigente, de ingreso (I), en pesos. Cada prueba cambia lo que necesita.
const iva = (base, tasa = 0.16) => ({ tipo: "trasladado", impuesto: "IVA", tasa, importe: Math.round(base * tasa * 100) / 100 });
const factura = (cambios = {}) => ({
  id: cambios.id ?? "F",
  tipoComprobante: "I",
  relacion: "recibida",
  moneda: "MXN",
  estadoRevision: "clasificado",
  estadoSat: "vigente",
  motivoExclusion: null,
  total: 1160,
  conceptos: [{ importe: 1000, categoria: "Gastos de oficina y papelería", deducible: true, impuestos: [iva(1000)] }],
  ...cambios,
});

test("una factura recibida suma al gasto, al IVA acreditable y a su categoría", () => {
  const r = calcularResumen([factura()]);
  assert.deepEqual(r.totales, {
    ingresos: 0, gastos: 1000, gastosDeducibles: 1000, ivaTrasladado: 0, ivaAcreditable: 160,
    retencionesAFavor: 0, retencionesPorEnterar: 0,
  });
  assert.deepEqual(r.filas, [{
    tipo: "Gasto", categoria: "Gastos de oficina y papelería", facturas: 1, importe: 1000, gastoDeducible: 1000,
    ivaTrasladado: 160, ivaAcreditable: 160, iepsTrasladado: 0, isrRetenido: 0, ivaRetenido: 0,
  }]);
  assert.equal(r.incluidas, 1);
  assert.deepEqual(r.excluidas, []);
});

test("conjunto conocido: ingresos con retenciones, gastos deducibles y no deducibles, y una nota de crédito", () => {
  // Calculado a mano:
  // Ingresos: 10,000 (servicios) - 1,000 (nota de crédito) = 9,000. IVA trasladado: 1,600 - 160 = 1,440.
  //   Retenciones que le hicieron al cliente: ISR 1,000 (10 %) + IVA 1,066.67 = 2,066.67.
  // Gastos: 10,000 (honorarios) + 2,000 (papelería) + 500 (no deducible) + 300 (tasa 0) = 12,800.
  //   IVA acreditable: 1,600 (honorarios) + 320 (papelería) = 1,920. El no deducible (80) no acredita;
  //   la tasa 0 no tiene IVA.
  //   Retención que hizo el cliente: ISR 125 (1.25 % RESICO de los honorarios).
  const r = calcularResumen([
    factura({
      id: "ING", relacion: "emitida", total: 9533.33,
      conceptos: [{ importe: 10000, categoria: "Servicios prestados", deducible: true, impuestos: [
        iva(10000), { tipo: "retenido", impuesto: "ISR", tasa: 0.1, importe: 1000 },
        { tipo: "retenido", impuesto: "IVA", tasa: 0.106667, importe: 1066.67 },
      ] }],
    }),
    factura({
      id: "NC", relacion: "emitida", tipoComprobante: "E", total: 1160,
      conceptos: [{ importe: 1000, categoria: "Servicios prestados", deducible: true, impuestos: [iva(1000)] }],
    }),
    factura({ id: "PAP", total: 2320, conceptos: [{ importe: 2000, categoria: "Gastos de oficina y papelería", deducible: true, impuestos: [iva(2000)] }] }),
    factura({ id: "ND", total: 580, conceptos: [{ importe: 500, categoria: "Gastos no deducibles", deducible: false, impuestos: [iva(500)] }] }),
    factura({ id: "T0", total: 300, conceptos: [{ importe: 300, categoria: "Compras de mercancía o insumos", deducible: true, impuestos: [iva(300, 0)] }] }),
    factura({
      id: "RES", total: 11475, conceptos: [{ importe: 10000, categoria: "Honorarios y servicios profesionales", deducible: true, impuestos: [
        iva(10000), { tipo: "retenido", impuesto: "ISR", tasa: 0.0125, importe: 125 },
      ] }],
    }),
  ]);
  // Gastos deducibles: 12,800 - 500 (no deducible) = 12,300.
  assert.deepEqual(r.totales, {
    ingresos: 9000, gastos: 12800, gastosDeducibles: 12300, ivaTrasladado: 1440, ivaAcreditable: 1920,
    retencionesAFavor: 2066.67, retencionesPorEnterar: 125,
  });
  assert.deepEqual(r.filas.map((f) => [f.tipo, f.categoria, f.facturas, f.importe]), [
    ["Ingreso", "Servicios prestados", 2, 9000],
    ["Gasto", "Honorarios y servicios profesionales", 1, 10000],
    ["Gasto", "Gastos de oficina y papelería", 1, 2000],
    ["Gasto", "Gastos no deducibles", 1, 500],
    ["Gasto", "Compras de mercancía o insumos", 1, 300],
  ]);
  assert.equal(r.filas.find((f) => f.categoria === "Gastos no deducibles").ivaAcreditable, 0);
  assert.equal(r.incluidas, 6);
  assert.deepEqual(r.ajusteNoDesglosado, { importe: 0, facturas: 0 });
});

test("solo entran las aprobadas, no canceladas, de ingreso o egreso y en pesos o con tipo de cambio (RN-01, RN-05, RN-06, L7)", () => {
  const casos = [
    [{ estadoRevision: "excluido", motivoExclusion: "Los conceptos no suman el subtotal" }, "Excluida del resumen: Los conceptos no suman el subtotal"],
    [{ estadoSat: "cancelada" }, "Cancelada ante el SAT"],
    [{ estadoRevision: "por_confirmar" }, "Por confirmar"],
    [{ estadoRevision: "por_revisar" }, "Pendiente de aprobar"],
    [{ tipoComprobante: "P" }, "Comprobante de pago: el importe ya está en la factura que paga"],
    [{ tipoComprobante: "N" }, "Recibo de nómina: aún no se incluye en el resumen"],
    [{ moneda: "USD" }, "En USD: falta el tipo de cambio"],
  ];
  for (const [cambios, motivo] of casos) assert.equal(motivoExclusion(factura(cambios)), motivo, motivo);
  assert.equal(motivoExclusion(factura()), null);
  assert.equal(motivoExclusion(factura({ estadoSat: null })), null); // sin consultar al SAT: entra
  // Una cancelada no entra aunque esté aprobada.
  const r = calcularResumen([factura({ id: "A" }), factura({ id: "B", estadoSat: "cancelada" })]);
  assert.equal(r.totales.gastos, 1000);
  assert.deepEqual(r.excluidas, [{ id: "B", motivo: "Cancelada ante el SAT" }]);
  assert.equal(r.incluidas + r.excluidas.length, 2);
});

test("la diferencia con el total (retención local o descuento) se informa aparte", () => {
  // Caso real: asesoría de 8,849.63 con IVA, ISR 1.25 % y retención cedular de 176.99 que no se guarda por concepto.
  const r = calcularResumen([factura({
    relacion: "emitida", total: 9977.96,
    conceptos: [{ importe: 8849.63, categoria: "Servicios prestados", deducible: true, impuestos: [
      { tipo: "trasladado", impuesto: "IVA", tasa: 0.16, importe: 1415.94 },
      { tipo: "retenido", impuesto: "ISR", tasa: 0.0125, importe: 110.62 },
    ] }],
  })]);
  assert.deepEqual(r.ajusteNoDesglosado, { importe: -176.99, facturas: 1 });
  assert.equal(r.totales.ingresos, 8849.63);
});

test("con la retención cedular guardada (script 70) la factura cuadra y no hay diferencia que informar", () => {
  const r = calcularResumen([factura({
    relacion: "emitida", total: 9977.96, impuestosLocales: -176.99,
    conceptos: [{ importe: 8849.63, categoria: "Servicios prestados", deducible: true, impuestos: [
      { tipo: "trasladado", impuesto: "IVA", tasa: 0.16, importe: 1415.94 },
      { tipo: "retenido", impuesto: "ISR", tasa: 0.0125, importe: 110.62 },
    ] }],
  })]);
  assert.deepEqual(r.ajusteNoDesglosado, { importe: 0, facturas: 0 });
});

test("las sumas en centavos no acumulan errores de redondeo", () => {
  const muchas = Array.from({ length: 10 }, (_, i) => factura({ id: `F${i}`, total: 0.116, conceptos: [
    { importe: 0.1, categoria: "Gastos de oficina y papelería", deducible: true, impuestos: [] },
  ] }));
  assert.equal(calcularResumen(muchas).totales.gastos, 1);
});

// ---------- L7: tipo de cambio ----------

test("L7: una factura en dólares con tipo de cambio entra convertida a pesos", () => {
  // Calculado a mano: 100 USD × 18.50 = 1,850.00; IVA 16 USD × 18.50 = 296.00.
  const usd = factura({ id: "USD", moneda: "USD", tipoCambio: 18.5, total: 116, conceptos: [
    { importe: 100, categoria: "Servicios", deducible: true, impuestos: [iva(100)] },
  ] });
  assert.equal(motivoExclusion(usd), null);
  const r = calcularResumen([usd, factura({ id: "MXN" })]);
  assert.equal(r.incluidas, 2);
  assert.equal(r.convertidas, 1);
  assert.deepEqual(r.excluidas, []);
  assert.deepEqual(r.totales, {
    ingresos: 0, gastos: 2850, gastosDeducibles: 2850, ivaTrasladado: 0, ivaAcreditable: 456,
    retencionesAFavor: 0, retencionesPorEnterar: 0,
  });
  assert.deepEqual(r.filas.find((f) => f.categoria === "Servicios"), {
    tipo: "Gasto", categoria: "Servicios", facturas: 1, importe: 1850, gastoDeducible: 1850,
    ivaTrasladado: 296, ivaAcreditable: 296, iepsTrasladado: 0, isrRetenido: 0, ivaRetenido: 0,
  });
  // Convertir no crea una diferencia con el total: la factura cuadra en su moneda.
  assert.deepEqual(r.ajusteNoDesglosado, { importe: 0, facturas: 0 });
});

test("L7: sin tipo de cambio (vacío, cero o inválido) la factura en otra moneda sigue fuera, con su motivo", () => {
  for (const tipoCambio of [undefined, null, 0, -1, Number.NaN]) {
    assert.equal(motivoExclusion(factura({ moneda: "USD", tipoCambio })), "En USD: falta el tipo de cambio");
  }
  assert.equal(motivoExclusion(factura({ moneda: "EUR" })), "En EUR: falta el tipo de cambio");
  const r = calcularResumen([factura({ id: "A" }), factura({ id: "B", moneda: "USD" })]);
  assert.equal(r.totales.gastos, 1000);
  assert.equal(r.convertidas, 0);
  assert.deepEqual(r.excluidas, [{ id: "B", motivo: "En USD: falta el tipo de cambio" }]);
});

test("L7: en pesos el tipo de cambio no cuenta, aunque venga", () => {
  const r = calcularResumen([factura({ tipoCambio: 20 })]);
  assert.equal(r.totales.gastos, 1000);
  assert.equal(r.convertidas, 0);
});

test("L7: la conversión redondea a centavos cada importe, las notas de crédito restan y las retenciones se convierten", () => {
  // 33.33 USD × 17.4567 = 581.831811 → 581.83; IVA 5.33 × 17.4567 = 93.044211 → 93.04; ISR 3.33 × 17.4567 = 58.130811 → 58.13.
  const emitida = factura({
    id: "E1", relacion: "emitida", moneda: "USD", tipoCambio: 17.4567, total: 35.33,
    conceptos: [{ importe: 33.33, categoria: "Servicios prestados", deducible: true, impuestos: [
      { tipo: "trasladado", impuesto: "IVA", tasa: 0.16, importe: 5.33 }, { tipo: "retenido", impuesto: "ISR", tasa: 0.1, importe: 3.33 },
    ] }],
  });
  const r = calcularResumen([emitida]);
  assert.deepEqual([r.totales.ingresos, r.totales.ivaTrasladado, r.totales.retencionesAFavor], [581.83, 93.04, 58.13]);
  // La misma como nota de crédito (egreso) resta lo mismo.
  const nota = calcularResumen([emitida, { ...emitida, id: "E2", tipoComprobante: "E" }]);
  assert.deepEqual([nota.totales.ingresos, nota.totales.ivaTrasladado], [0, 0]);
  assert.equal(nota.convertidas, 2);
});

test("L7: la diferencia no desglosada de una factura en otra moneda se informa en pesos", () => {
  // Descuento de 10 USD que no está por concepto: total 106 en lugar de 116. 10 × 18.50 = 185 pesos.
  const r = calcularResumen([factura({ moneda: "USD", tipoCambio: 18.5, total: 106, conceptos: [
    { importe: 100, categoria: "Servicios", deducible: true, impuestos: [iva(100)] },
  ] })]);
  assert.deepEqual(r.ajusteNoDesglosado, { importe: -185, facturas: 1 });
});

test("L7: el detalle de una categoría (C10) también va en pesos y suma lo mismo que la fila", () => {
  const facturas = [
    factura({ id: "USD", moneda: "USD", tipoCambio: 18.5, total: 116, conceptos: [{ importe: 100, categoria: "Servicios", deducible: true, impuestos: [iva(100)] }] }),
    factura({ id: "MXN", conceptos: [{ importe: 1000, categoria: "Servicios", deducible: true, impuestos: [iva(1000)] }] }),
  ];
  const aportes = facturasDeCategoria(facturas, "Gasto", "Servicios");
  assert.deepEqual(aportes.map((a) => [a.id, a.importe, a.ivaAcreditable]), [["USD", 1850, 296], ["MXN", 1000, 160]]);
  assert.equal(calcularResumen(facturas).filas[0].importe, 2850);
});
