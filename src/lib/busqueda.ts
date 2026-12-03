// Búsqueda por folio fiscal (UUID) (B1). Sin dependencias, para poder probarla sola.

export const MINIMO_FRAGMENTO_UUID = 4;

const FORMATO_UUID = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/;

export type BusquedaUuid =
  | { tipo: "vacia" }
  | { tipo: "completo"; uuid: string }
  | { tipo: "fragmento"; fragmento: string }
  | { tipo: "invalida"; error: string };

// Pone los guiones de un UUID a un trozo que empieza en la posición `inicio` de sus 32 caracteres.
function conGuiones(trozo: string, inicio: number): string {
  let salida = "";
  for (let i = 0; i < trozo.length; i++) {
    if (i > 0 && [8, 12, 16, 20].includes(inicio + i)) salida += "-";
    salida += trozo[i];
  }
  return salida;
}

// T13: formas en que un fragmento puede aparecer en el folio guardado (que lleva guiones). Si se escribió sin
// guiones, se prueba en cada posición posible.
export function formasDeFragmento(fragmento: string): string[] {
  if (fragmento.includes("-") || fragmento.length > 32) return [fragmento];
  const formas = new Set<string>();
  for (let inicio = 0; inicio + fragmento.length <= 32; inicio++) formas.add(conGuiones(fragmento, inicio));
  return [...formas];
}

// Limpia lo que escribe el usuario. Los UUID se guardan en mayúsculas, así que se convierte a
// mayúsculas y se quitan espacios. Un UUID completo se busca exacto; un fragmento, como parte del folio.
export function interpretarBusquedaUuid(texto: string | null | undefined): BusquedaUuid {
  const limpio = (texto ?? "").replace(/\s+/g, "").toUpperCase();
  if (limpio === "") return { tipo: "vacia" };
  if (!/^[0-9A-F-]+$/.test(limpio)) {
    return { tipo: "invalida", error: "Un folio fiscal solo tiene números, letras de la A a la F y guiones." };
  }
  if (FORMATO_UUID.test(limpio)) return { tipo: "completo", uuid: limpio };
  // T13: el folio completo pegado sin guiones.
  if (/^[0-9A-F]{32}$/.test(limpio)) return { tipo: "completo", uuid: conGuiones(limpio, 0) };
  if (limpio.replace(/-/g, "").length < MINIMO_FRAGMENTO_UUID) {
    return { tipo: "invalida", error: `Se requieren al menos ${MINIMO_FRAGMENTO_UUID} caracteres del folio fiscal.` };
  }
  return { tipo: "fragmento", fragmento: limpio };
}
