// Prioridad de la bandeja (RF-31, C-07). «Alta» queda para lo que de verdad urge; lo demás es aviso. La base aplica el
// mismo criterio y el mismo orden de motivos (supabase/59). Sin dependencias, para probarlo solo.

export const MOTIVOS_DE_PRIORIDAD = {
  cancelada: "Cancelada ante el SAT",
  lista69b: "Emisor en la lista 69-B",
  efectivo: "Pago en efectivo sobre el límite",
  atipico: "Monto atípico",
} as const;

export type SenalDePrioridad = keyof typeof MOTIVOS_DE_PRIORIDAD;

// El motivo que se muestra: el primero de la lista que aplique. Sin ninguno, la prioridad es normal.
export function motivoDePrioridad(senales: Partial<Record<SenalDePrioridad, boolean>>): string | undefined {
  const clave = (Object.keys(MOTIVOS_DE_PRIORIDAD) as SenalDePrioridad[]).find((k) => senales[k]);
  return clave && MOTIVOS_DE_PRIORIDAD[clave];
}
