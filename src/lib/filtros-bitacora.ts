// T15 (RF-47, RNF-22): filtros de la bitácora. Viven en la URL, como los de la bandeja. Sin dependencias.

export type FiltrosBitacora = {
  persona?: string; accion?: string; cliente?: string; desde?: string; hasta?: string; texto?: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export function leerFiltrosBitacora(p: Record<string, string | undefined>): FiltrosBitacora {
  const f: FiltrosBitacora = {};
  if (UUID.test(p.persona ?? "")) f.persona = p.persona;
  if (/^[a-z_0-9]{3,40}$/.test(p.accion ?? "")) f.accion = p.accion;
  if (UUID.test(p.cliente ?? "")) f.cliente = p.cliente;
  if (DIA.test(p.desde ?? "")) f.desde = p.desde;
  if (DIA.test(p.hasta ?? "")) f.hasta = p.hasta;
  const texto = (p.texto ?? "").trim().slice(0, 80);
  if (texto) f.texto = texto;
  return f;
}

// Límites del rango en hora del centro de México (UTC-6, sin horario de verano). «Hasta» incluye todo ese día.
export const inicioDelDia = (dia: string) => `${dia}T00:00:00-06:00`;
export const finDelDia = (dia: string) => `${dia}T23:59:59.999-06:00`;

const sinAcentos = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Lo que la base no filtra: el cliente (puede venir en el detalle o en la factura) y el texto libre del detalle.
export function coincideRegistro(
  f: FiltrosBitacora,
  registro: { detalle: Record<string, unknown> | null; factura: { cliente_id?: string } | null },
  textoVisible: string,
): boolean {
  if (f.cliente && registro.detalle?.cliente_id !== f.cliente && registro.factura?.cliente_id !== f.cliente) return false;
  if (f.texto && !sinAcentos(`${textoVisible} ${JSON.stringify(registro.detalle ?? {})}`).includes(sinAcentos(f.texto))) return false;
  return true;
}
