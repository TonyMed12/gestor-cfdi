// Contrato del motor de clasificación (docs/clasificacion-por-reglas.md, sección 3).
import type { Relacion } from "./naturaleza.ts";
import type { ReglasPropias } from "./propias.ts";
import type { Cabecera } from "./uso-cfdi.ts";

export type Capa = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type OrigenMotor = "mano" | "emisor" | "concepto" | "base" | "uso_cfdi" | "prefijo" | "palabra" | "historial";

export type Alternativa = { categoria: string; capa: Capa; motivo: string };

export type ResultadoClasificacion = {
  categoria?: string;
  capa: Capa | null; // null: sin clasificar
  origen?: OrigenMotor;
  reglaId?: string; // se llena cuando las reglas pasen a la base (CL-11)
  confianza: number; // 0 a 100
  motivo: string;
  dudoso: boolean; // otra capa decente propone una categoría distinta
  alternativas: Alternativa[];
  deducible: { porcentaje: number; motivo: string };
  alertas: string[];
};

// Lo que una nota de crédito hereda de la factura que corrige (herencia.ts).
export type Herencia = { categoria: string; uuid: string; otras: string[] };

export type EntradaConcepto = Cabecera & {
  clave: string;
  descripcion?: string; // la del concepto (capas 3 y 7)
  relacion: Relacion;
  tipoComprobante?: string; // I por omisión
  manual?: string; // categoría asignada a mano a la clave
  deEmisor?: string; // regla por RFC
  emisorAprendido?: boolean; // esa regla salió del historial y no se ha confirmado (CL-12)
  base?: string; // regla base por clave exacta
  heredada?: Herencia;
  reglas?: ReglasPropias; // las que agregó el despacho (CL-11)
  importeEnPesos?: number; // del concepto, para las reglas por monto
};
