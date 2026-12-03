// Nivel de confianza de una categoría propuesta (docs/clasificacion-por-reglas.md, secciones 4 y 9.3).
export const NIVELES = ["alta", "media", "baja"] as const;
export type Nivel = (typeof NIVELES)[number];

export const NOMBRE_DE_NIVEL: Record<Nivel, string> = { alta: "Confianza alta", media: "Confianza media", baja: "Confianza baja" };

export const nivelDeConfianza = (confianza: number): Nivel => (confianza >= 85 ? "alta" : confianza >= 60 ? "media" : "baja");

type Propuesta = { categoria?: string; confianza?: number };

// Una factura tiene el nivel de su concepto menos seguro; un concepto sin categoría cuenta como baja.
export function nivelDeFactura(conceptos: Propuesta[]): Nivel | undefined {
  if (conceptos.length === 0) return undefined;
  return nivelDeConfianza(Math.min(...conceptos.map((c) => (c.categoria ? c.confianza ?? 0 : 0))));
}

// Sección 9.3: cuántos conceptos tienen categoría propuesta y con qué confianza.
export function cobertura(conceptos: Propuesta[]) {
  const porNivel: Record<Nivel, number> = { alta: 0, media: 0, baja: 0 };
  let conCategoria = 0;
  for (const c of conceptos) {
    if (!c.categoria) continue;
    conCategoria++;
    porNivel[nivelDeConfianza(c.confianza ?? 0)]++;
  }
  return {
    conceptos: conceptos.length,
    conCategoria,
    porcentaje: conceptos.length ? Math.round((conCategoria / conceptos.length) * 100) : 0,
    porNivel,
  };
}
