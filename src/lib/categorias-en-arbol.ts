// CL-10: orden de la lista de categorías: por grupo y nombre, con cada subcategoría debajo de la suya.
type Nodo = { id: string; nombre: string; grupo?: string | null; padreId?: string | null };

export function enArbol<T extends Nodo>(categorias: T[]): T[] {
  const orden = [...categorias].sort(
    (a, b) => (a.grupo ?? "~").localeCompare(b.grupo ?? "~", "es") || a.nombre.localeCompare(b.nombre, "es"),
  );
  const ids = new Set(orden.map((c) => c.id));
  const deArriba = orden.filter((c) => !c.padreId || !ids.has(c.padreId));
  return deArriba.flatMap((padre) => [padre, ...orden.filter((c) => c.padreId === padre.id)]);
}
