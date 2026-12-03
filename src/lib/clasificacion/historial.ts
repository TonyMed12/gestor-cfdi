// CL-12 (sección 7 del diseño): regla estadística simple. Si las últimas 5 facturas de un emisor se aprobaron en la
// misma categoría y sin corregirla, se sugiere la regla por emisor. Nada se aplica solo.
export const APROBACIONES_PARA_SUGERIR = 5;

export type Aprobacion = { rfc: string; nombre: string; categorias: string[]; corregida: boolean };
export type Sugerencia = { rfc: string; nombre: string; categoria: string };

// `aprobaciones` viene de la más reciente a la más antigua.
export function sugerirPorHistorial(
  aprobaciones: Aprobacion[],
  conRegla: ReadonlySet<string>,
  descartadas: ReadonlySet<string>, // «RFC|categoría»
): Sugerencia[] {
  const porEmisor = new Map<string, Aprobacion[]>();
  for (const a of aprobaciones) {
    const suyas = porEmisor.get(a.rfc);
    if (!suyas) porEmisor.set(a.rfc, [a]);
    else if (suyas.length < APROBACIONES_PARA_SUGERIR) suyas.push(a);
  }
  return [...porEmisor].flatMap(([rfc, ultimas]) => {
    if (conRegla.has(rfc) || ultimas.length < APROBACIONES_PARA_SUGERIR) return [];
    const [categoria] = ultimas[0].categorias;
    const iguales = ultimas.every((a) => !a.corregida && a.categorias.length > 0 && a.categorias.every((c) => c === categoria));
    return iguales && !descartadas.has(`${rfc}|${categoria}`) ? [{ rfc, nombre: ultimas[0].nombre, categoria }] : [];
  });
}
