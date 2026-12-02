// Solicitudes ARCO (L4, RNF-12): acceso, rectificación, cancelación y oposición. Reglas del registro.
// Sin dependencias de Next, para probarlo solo (pruebas/arco.test.mjs). La tabla es solicitud_arco
// (supabase/40-privacidad-y-arco.sql) y el procedimiento está en docs/40-procedimiento-arco.md.
import { DIAS_RESPUESTA_ARCO } from "./aviso-privacidad.ts";
import { diasHabilesHasta, esFecha, sumarDiasHabiles } from "./dias-habiles.ts";

export const TIPOS_ARCO = {
  acceso: "Acceso",
  rectificacion: "Rectificación",
  cancelacion: "Cancelación",
  oposicion: "Oposición",
} as const;
export type TipoArco = keyof typeof TIPOS_ARCO;

export const ESTADOS_ARCO = {
  recibida: "Recibida",
  en_proceso: "En proceso",
  procedente: "Resuelta: procedente",
  improcedente: "Resuelta: improcedente",
} as const;
export type EstadoArco = keyof typeof ESTADOS_ARCO;

export const estaResuelta = (estado: string): boolean => estado === "procedente" || estado === "improcedente";

// Fecha límite para responder: 20 días hábiles desde que se recibió.
export const fechaLimiteArco = (recibidaEl: string): string => sumarDiasHabiles(recibidaEl, DIAS_RESPUESTA_ARCO);

export type AltaArco = {
  titular: string;
  contacto: string | null;
  tipo: TipoArco;
  descripcion: string;
  recibida_el: string;
  fecha_limite: string;
  cliente_id: string | null;
};

const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");

// Revisa el alta de una solicitud. `hoy` es AAAA-MM-DD: no se registra una solicitud recibida en el futuro.
export function leerAltaArco(
  datos: Record<string, unknown>,
  hoy: string,
): { ok: true; alta: AltaArco } | { ok: false; error: string } {
  const titular = texto(datos.titular);
  const tipo = texto(datos.tipo);
  const descripcion = texto(datos.descripcion);
  const contacto = texto(datos.contacto);
  const recibida = texto(datos.recibida_el) || hoy;
  const cliente = texto(datos.cliente_id);
  if (!titular || titular.length > 200) return { ok: false, error: "Escribe el nombre del titular (máximo 200 caracteres)." };
  if (!(tipo in TIPOS_ARCO)) return { ok: false, error: "Elige el derecho que se ejerce: acceso, rectificación, cancelación u oposición." };
  if (!descripcion || descripcion.length > 2000) return { ok: false, error: "Describe la solicitud (máximo 2000 caracteres)." };
  if (contacto.length > 200) return { ok: false, error: "El medio de contacto no puede pasar de 200 caracteres." };
  if (!esFecha(recibida)) return { ok: false, error: "La fecha de recepción no es válida." };
  if (recibida > hoy) return { ok: false, error: "La fecha de recepción no puede ser futura." };
  if (cliente && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cliente)) {
    return { ok: false, error: "Cliente no válido." };
  }
  return {
    ok: true,
    alta: {
      titular, contacto: contacto || null, tipo: tipo as TipoArco, descripcion,
      recibida_el: recibida, fecha_limite: fechaLimiteArco(recibida), cliente_id: cliente || null,
    },
  };
}

export type CambioArco = { estado: EstadoArco; resolucion: string | null; respondida_el: string | null };

// Revisa un cambio de estado. Resolver (procedente o improcedente) exige la resolución y la fecha de respuesta.
export function leerCambioArco(
  datos: Record<string, unknown>,
  hoy: string,
): { ok: true; cambio: CambioArco } | { ok: false; error: string } {
  const estado = texto(datos.estado);
  const resolucion = texto(datos.resolucion);
  const respondida = texto(datos.respondida_el) || hoy;
  if (!(estado in ESTADOS_ARCO)) return { ok: false, error: "Estado no válido." };
  if (resolucion.length > 2000) return { ok: false, error: "La resolución no puede pasar de 2000 caracteres." };
  if (!estaResuelta(estado)) return { ok: true, cambio: { estado: estado as EstadoArco, resolucion: resolucion || null, respondida_el: null } };
  if (resolucion.length < 5) return { ok: false, error: "Para resolver, escribe qué se respondió al titular." };
  if (!esFecha(respondida) || respondida > hoy) return { ok: false, error: "La fecha de respuesta no es válida." };
  return { ok: true, cambio: { estado: estado as EstadoArco, resolucion, respondida_el: respondida } };
}

// Cómo va el plazo de una solicitud: para avisar en la lista.
export function plazoArco(
  s: { estado: string; fecha_limite: string; respondida_el: string | null },
  hoy: string,
): { texto: string; alerta: boolean } {
  if (estaResuelta(s.estado)) {
    const aTiempo = !s.respondida_el || s.respondida_el <= s.fecha_limite;
    return { texto: aTiempo ? "Respondida en plazo" : "Respondida fuera de plazo", alerta: !aTiempo };
  }
  const faltan = diasHabilesHasta(hoy, s.fecha_limite);
  if (faltan < 0) return { texto: `Vencida hace ${-faltan} día(s) hábil(es)`, alerta: true };
  if (faltan === 0) return { texto: "Vence hoy", alerta: true };
  return { texto: `Faltan ${faltan} día(s) hábil(es)`, alerta: faltan <= 5 };
}
