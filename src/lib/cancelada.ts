// Una factura cancelada ante el SAT no es un fallo de lectura (O-07). El archivo se guarda con estado "error" y este
// motivo (supabase/31, guardar_factura); aquí se traduce a su propio estado, "cancelada".
export const MOTIVO_CANCELADA = "Cancelada ante el SAT";

export const esCancelada = (estado: string, motivo: string | null | undefined) =>
  estado === "error" && motivo === MOTIVO_CANCELADA;

export const estadoVisibleDeArchivo = (estado: string, motivo: string | null | undefined) =>
  esCancelada(estado, motivo) ? "cancelada" : estado;

// O-08: si el estado ante el SAT no quedó guardado pero el motivo dice que está cancelada, la insignia lo refleja:
// nunca "Sin consultar" junto a "Cancelada ante el SAT".
export const estadoSatVisible = (estadoSat: string | null | undefined, motivo: string | null | undefined) =>
  estadoSat ?? (motivo === MOTIVO_CANCELADA ? "cancelada" : null);
