// T22 (RNF-06): de las facturas aprobadas, cuántas se aprobaron con la categoría propuesta, sin corregir.
// Sin dependencias.

export const MINIMO_PARA_PORCENTAJE = 10;

export const NOMBRE_ORIGEN: Record<string, string> = {
  regla: "Clave asignada a mano", emisor: "Regla por emisor", base: "Regla base",
  division: "División del SAT", ia: "Inteligencia artificial", sin: "Sin propuesta",
};

export type Aprobada = { clienteId: string; mes: string; origen: string; corregida: boolean };
export type FilaAciertos = { clienteId: string; mes: string; origen: string; total: number; sinCorregir: number; porcentaje: number | null };

// Una fila por cliente, mes y origen, más la fila «todas» de cada cliente y mes. Con menos de 10 no hay porcentaje.
export function medirAciertos(facturas: Aprobada[]): FilaAciertos[] {
  const grupos = new Map<string, FilaAciertos>();
  for (const f of facturas) {
    for (const origen of ["todas", f.origen]) {
      const clave = `${f.clienteId}|${f.mes}|${origen}`;
      const g = grupos.get(clave) ?? { clienteId: f.clienteId, mes: f.mes, origen, total: 0, sinCorregir: 0, porcentaje: null };
      g.total += 1;
      if (!f.corregida) g.sinCorregir += 1;
      grupos.set(clave, g);
    }
  }
  return [...grupos.values()]
    .map((g) => ({ ...g, porcentaje: g.total < MINIMO_PARA_PORCENTAJE ? null : Math.round((g.sinCorregir / g.total) * 100) }))
    .sort((a, b) => b.mes.localeCompare(a.mes) || a.clienteId.localeCompare(b.clienteId) ||
      Number(b.origen === "todas") - Number(a.origen === "todas") || a.origen.localeCompare(b.origen));
}
