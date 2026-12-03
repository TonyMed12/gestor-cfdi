// Capa 0 (docs/clasificacion-por-reglas.md, 4.1): qué es el comprobante, antes de mirar sus conceptos.
import { CATEGORIA_NOMINA } from "./tablas.ts";

export type Relacion = "emitida" | "recibida";
export type Lado = "ingreso" | "gasto";

export type Naturaleza =
  | { clasifica: false; lado: Lado; motivo: string }
  | { clasifica: true; lado: Lado; categoriaFija?: string; motivo?: string };

const SIN_CLASIFICAR: Record<string, string> = {
  P: "Comprobante de pago: no se clasifica; el importe ya está en la factura que paga",
  T: "Comprobante de traslado: no se clasifica ni suma",
};

// La nómina que emite el cliente como patrón es un gasto, aunque sea una factura emitida.
export const esNominaPagada = (tipo: string, relacion: Relacion): boolean => tipo === "N" && relacion === "emitida";

export const ladoDeFactura = (tipo: string, relacion: Relacion): Lado =>
  esNominaPagada(tipo, relacion) || relacion === "recibida" ? "gasto" : "ingreso";

export const seClasifica = (tipo: string): boolean => !(tipo in SIN_CLASIFICAR);

export function naturaleza(tipo: string, relacion: Relacion): Naturaleza {
  const lado = ladoDeFactura(tipo, relacion);
  if (!seClasifica(tipo)) return { clasifica: false, lado, motivo: SIN_CLASIFICAR[tipo] };
  if (esNominaPagada(tipo, relacion)) {
    return { clasifica: true, lado, categoriaFija: CATEGORIA_NOMINA, motivo: "Nómina emitida por el cliente: es un gasto de sueldos y salarios" };
  }
  return { clasifica: true, lado };
}
