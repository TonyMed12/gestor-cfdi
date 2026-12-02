// Complementos de pago (C9, RF-10, RF-41): documentos relacionados de un CFDI de tipo P (Pagos 2.0,
// pago20:DoctoRelacionado). Sin dependencias de Next ni de la base: se prueba solo en pruebas/pagos.test.mjs.
// Lo que toca la base está en datos-pagos.ts.
import { XMLParser } from "fast-xml-parser";

// Un documento (factura PPD) que un complemento de pago dice que se pagó, total o parcialmente.
export type DocumentoPago = {
  uuid_documento: string; // IdDocumento: folio fiscal de la factura pagada, en mayúsculas
  fecha_pago: string | null; // FechaPago del nodo Pago, como hora del centro de México (igual que cfdi.ts)
  forma_pago: string | null; // FormaDePagoP
  moneda_pago: string | null; // MonedaP
  num_parcialidad: number | null;
  moneda_dr: string | null; // moneda del documento relacionado
  imp_saldo_ant: string | null;
  imp_pagado: string | null;
  imp_saldo_insoluto: string | null;
};

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  parseAttributeValue: false,
  parseTagValue: false,
});

const hijo = (nodo: unknown, clave: string): unknown => (nodo as Record<string, unknown> | undefined)?.[clave];
const attr = (nodo: unknown, clave: string): string | undefined => {
  const v = hijo(nodo, `@_${clave}`);
  return typeof v === "string" && v !== "" ? v : undefined;
};
const lista = (x: unknown): unknown[] => (Array.isArray(x) ? x : x === undefined || x === null || x === "" ? [] : [x]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DINERO = /^\d+(\.\d+)?$/;
const FECHA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;
const MONEDA = /^[A-Z]{3}$/;
const dinero = (s: string | undefined) => (s !== undefined && DINERO.test(s) ? s : null);

// Documentos relacionados de los pagos de un CFDI. No rechaza nada: si el XML no es un complemento de pago, no es
// válido o un documento no trae un folio fiscal válido, devuelve lo que sí se pudo leer (o una lista vacía).
export function leerPagos(xml: string): DocumentoPago[] {
  let raiz: unknown;
  try {
    raiz = parser.parse(xml);
  } catch {
    return [];
  }
  const documentos: DocumentoPago[] = [];
  for (const complemento of lista(hijo(hijo(raiz, "Comprobante"), "Complemento"))) {
    for (const pagos of lista(hijo(complemento, "Pagos"))) {
      for (const pago of lista(hijo(pagos, "Pago"))) {
        const fecha = attr(pago, "FechaPago");
        const forma = attr(pago, "FormaDePagoP");
        const monedaPago = attr(pago, "MonedaP");
        for (const docto of lista(hijo(pago, "DoctoRelacionado"))) {
          const uuid = attr(docto, "IdDocumento");
          if (!uuid || !UUID.test(uuid)) continue;
          const parcialidad = attr(docto, "NumParcialidad");
          const monedaDr = attr(docto, "MonedaDR");
          documentos.push({
            uuid_documento: uuid.toUpperCase(),
            fecha_pago: fecha && FECHA.test(fecha) ? `${fecha}-06:00` : null,
            forma_pago: forma && forma.length <= 2 ? forma : null,
            moneda_pago: monedaPago && MONEDA.test(monedaPago) ? monedaPago : null,
            num_parcialidad: parcialidad && /^\d{1,5}$/.test(parcialidad) ? Number(parcialidad) : null,
            moneda_dr: monedaDr && MONEDA.test(monedaDr) ? monedaDr : null,
            imp_saldo_ant: dinero(attr(docto, "ImpSaldoAnt")),
            imp_pagado: dinero(attr(docto, "ImpPagado")),
            imp_saldo_insoluto: dinero(attr(docto, "ImpSaldoInsoluto")),
          });
        }
      }
    }
  }
  return documentos;
}

// ¿Esta factura debe tener complemento de pago? Solo las de ingreso con método PPD que siguen contando:
// ni canceladas ante el SAT ni excluidas. Es la misma regla que la vista ppd_sin_complemento (script 30).
export function esperaComplemento(f: {
  tipoComprobante: string;
  metodoPago: string | null;
  estadoRevision: string;
  estadoSat: string | null;
}): boolean {
  return f.tipoComprobante === "I" && f.metodoPago === "PPD" && f.estadoRevision !== "excluido" && f.estadoSat !== "cancelada";
}

export type PagoRecibido = { parcialidad: number | null; pagado: number | null; saldoInsoluto: number | null; fecha: string | null };

// Lo pagado de una factura según sus complementos: suma de lo pagado (en centavos) y el saldo insoluto de la última
// parcialidad (la de número más alto o, si no traen número, la de fecha más reciente). Sin pagos: todo en null.
export function resumirPagos(pagos: PagoRecibido[]): { parcialidades: number; pagado: number | null; saldoInsoluto: number | null } {
  if (pagos.length === 0) return { parcialidades: 0, pagado: null, saldoInsoluto: null };
  const conImporte = pagos.filter((p) => p.pagado !== null);
  const ultimo = [...pagos].sort(
    (a, b) => (b.parcialidad ?? 0) - (a.parcialidad ?? 0) || (b.fecha ?? "").localeCompare(a.fecha ?? ""),
  )[0];
  return {
    parcialidades: pagos.length,
    pagado: conImporte.length === 0 ? null : conImporte.reduce((s, p) => s + Math.round((p.pagado ?? 0) * 100), 0) / 100,
    saldoInsoluto: ultimo.saldoInsoluto,
  };
}
