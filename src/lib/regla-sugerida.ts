// T21 (RF-37): qué regla por emisor tiene sentido ofrecer después de una corrección. Sin dependencias.

export type ReglaOfrecida = { rfc: string; categoriaId: string; categoria: string };

export function reglaSugerida(
  factura: { relacion: "emitida" | "recibida"; emisorRfc: string; conceptos: { id?: string; categoria?: string }[] },
  corregidas: Record<string, string>, // id del concepto → id de la categoría elegida
  categoriasDelDespacho: { id: string; nombre: string }[],
): ReglaOfrecida | undefined {
  if (factura.relacion !== "recibida") return undefined; // en las emitidas el emisor es el propio cliente
  const nombre = new Map(categoriasDelDespacho.map((c) => [c.id, c.nombre]));
  // Solo los conceptos cuya categoría de verdad cambió (aprobar lo propuesto no es corregir).
  const nuevas = new Set(
    factura.conceptos.flatMap((c) => {
      const id = c.id ? corregidas[c.id] : undefined;
      return id && nombre.get(id) !== c.categoria ? [id] : [];
    }),
  );
  if (nuevas.size !== 1) return undefined; // si se corrigió hacia varias categorías, no hay una sola regla
  const [categoriaId] = nuevas;
  const categoria = nombre.get(categoriaId);
  return categoria ? { rfc: factura.emisorRfc, categoriaId, categoria } : undefined;
}
