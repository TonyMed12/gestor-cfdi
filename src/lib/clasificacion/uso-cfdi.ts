// Capa 5 (CL-05): el uso del CFDI que declara el receptor, y los avisos por uso y forma de pago
// (docs/clasificacion-por-reglas.md, 4.5). Propuesta por validar con el contador.
import { CRITERIO_ANOMALIAS } from "../anomalias.ts";

const INVERSION_MAQUINARIA = "Maquinaria y equipo";
const COMUNICACIONES = "Servicios (luz, agua, internet, teléfono)";

// G03 (gastos en general) no dice nada: decide la clave, la descripción o el emisor.
export const CATEGORIA_POR_USO: Record<string, string> = {
  G01: "Compras de mercancía o insumos",
  I01: "Inversión en inmuebles",
  I02: "Mobiliario y equipo",
  I03: "Equipo de transporte",
  I04: "Equipo de cómputo y software",
  I05: INVERSION_MAQUINARIA,
  I06: COMUNICACIONES,
  I07: COMUNICACIONES,
  I08: INVERSION_MAQUINARIA,
};

export const esUsoPersonal = (uso?: string): boolean => /^D\d\d$/.test(uso ?? "");

export type Cabecera = {
  usoCfdi?: string;
  formaPago?: string | null;
  totalEnPesos?: number;
  limiteEfectivo?: number;
};

const pesos = (n: number) => `$${n.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const efectivoSobreElLimite = (c: Cabecera): boolean =>
  c.formaPago === CRITERIO_ANOMALIAS.formaPagoEfectivo &&
  (c.totalEnPesos ?? 0) > (c.limiteEfectivo ?? CRITERIO_ANOMALIAS.limiteEfectivoPorDefecto);

export const combustibleEnEfectivo = (c: Cabecera, categoria?: string): boolean =>
  c.formaPago === CRITERIO_ANOMALIAS.formaPagoEfectivo && categoria === "Combustible";

// Avisos de un gasto. No cambian la categoría.
export function alertasDeCabecera(c: Cabecera, categoria?: string): string[] {
  const alertas: string[] = [];
  if (combustibleEnEfectivo(c, categoria)) alertas.push("Combustible pagado en efectivo: no es deducible, sea cual sea el monto");
  else if (efectivoSobreElLimite(c)) {
    alertas.push(`Pago en efectivo mayor a ${pesos(c.limiteEfectivo ?? CRITERIO_ANOMALIAS.limiteEfectivoPorDefecto)}: no es deducible`);
  }
  if (c.usoCfdi === "S01") alertas.push("Uso del CFDI S01 (sin efectos fiscales): no es deducible");
  if (esUsoPersonal(c.usoCfdi)) alertas.push(`Uso del CFDI ${c.usoCfdi}: es una deducción personal`);
  return alertas;
}
