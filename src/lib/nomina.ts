// T24 (RF-10): complemento de nómina 1.2. Solo se leen estos datos; los demás complementos se quedan en el XML
// guardado, sin interpretar. Sin dependencias de Next ni de la base (pruebas/nomina.test.mjs).
import { XMLParser } from "fast-xml-parser";

export type Nomina = {
  tipo_nomina: string | null;
  fecha_pago: string; // AAAA-MM-DD
  fecha_inicial: string;
  fecha_final: string;
  dias_pagados: string;
  total_percepciones: string | null;
  total_deducciones: string | null;
  total_otros_pagos: string | null;
  rfc_receptor: string | null;
  nombre_receptor: string | null;
  curp: string | null;
  num_empleado: string | null;
  puesto: string | null;
};

const parser = new XMLParser({
  ignoreAttributes: false, attributeNamePrefix: "@_", removeNSPrefix: true, parseAttributeValue: false, parseTagValue: false,
});
const hijo = (nodo: unknown, clave: string): unknown => (nodo as Record<string, unknown> | undefined)?.[clave];
const attr = (nodo: unknown, clave: string): string | null => {
  const v = hijo(nodo, `@_${clave}`);
  return typeof v === "string" && v !== "" ? v : null;
};
const lista = (x: unknown): unknown[] => (Array.isArray(x) ? x : x === undefined || x === "" ? [] : [x]);

const DIA = /^\d{4}-\d{2}-\d{2}$/;
const NUMERO = /^\d+(\.\d+)?$/;

// null: el XML no trae complemento de nómina. Con error: lo trae mal formado y se dice qué falla.
export function leerNomina(xml: string): { nomina: Nomina } | { error: string } | null {
  let raiz: unknown;
  try {
    raiz = parser.parse(xml);
  } catch {
    return { error: "El archivo no es un XML válido" };
  }
  const comprobante = hijo(raiz, "Comprobante");
  const nodo = lista(hijo(comprobante, "Complemento")).flatMap((c) => lista(hijo(c, "Nomina")))[0];
  if (!nodo) return null;
  const version = attr(nodo, "Version");
  if (version !== "1.2") return { error: `El complemento de nómina debe ser versión 1.2 (este es ${version ?? "de versión desconocida"})` };

  for (const [campo, nombre] of [["FechaPago", "la fecha de pago"], ["FechaInicialPago", "la fecha inicial"], ["FechaFinalPago", "la fecha final"]]) {
    if (!DIA.test(attr(nodo, campo) ?? "")) return { error: `Complemento de nómina mal formado: falta ${nombre} o no es una fecha` };
  }
  if (!NUMERO.test(attr(nodo, "NumDiasPagados") ?? "")) return { error: "Complemento de nómina mal formado: faltan los días pagados" };
  for (const [campo, nombre] of [["TotalPercepciones", "percepciones"], ["TotalDeducciones", "deducciones"], ["TotalOtrosPagos", "otros pagos"]]) {
    const v = attr(nodo, campo);
    if (v !== null && !NUMERO.test(v)) return { error: `Complemento de nómina mal formado: el total de ${nombre} no es un número` };
  }
  const receptor = hijo(comprobante, "Receptor");
  const empleado = hijo(nodo, "Receptor");
  return {
    nomina: {
      tipo_nomina: attr(nodo, "TipoNomina"),
      fecha_pago: attr(nodo, "FechaPago")!,
      fecha_inicial: attr(nodo, "FechaInicialPago")!,
      fecha_final: attr(nodo, "FechaFinalPago")!,
      dias_pagados: attr(nodo, "NumDiasPagados")!,
      total_percepciones: attr(nodo, "TotalPercepciones"),
      total_deducciones: attr(nodo, "TotalDeducciones"),
      total_otros_pagos: attr(nodo, "TotalOtrosPagos"),
      rfc_receptor: attr(receptor, "Rfc"),
      nombre_receptor: attr(receptor, "Nombre"),
      curp: attr(empleado, "Curp"),
      num_empleado: attr(empleado, "NumEmpleado"),
      puesto: attr(empleado, "Puesto"),
    },
  };
}
