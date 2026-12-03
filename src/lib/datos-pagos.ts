// Complementos de pago en la base (C9, RF-41): guardar los documentos de un complemento y consultar las facturas
// PPD sin complemento de pago (vista ppd_sin_complemento, supabase/30-complementos-de-pago.sql).
// Las consultas usan la sesión de quien pregunta: RLS limita todo a su despacho. Las reglas puras están en pagos.ts.
import type { SupabaseClient } from "@supabase/supabase-js";
import { leerNomina } from "./nomina";
import { esperaComplemento, leerPagos, resumirPagos, type DocumentoPago } from "./pagos";
import type { Factura } from "./types";
import { supabaseServidor } from "./supabase-servidor";

// Guarda los documentos relacionados de un complemento de pago (factura tipo P). Reemplaza los que tuviera, así
// se puede repetir sin duplicar. `db` es quien escribe: el servidor al leer el XML, o la sesión de un administrador
// o contador al completar complementos ya guardados (RLS del script 30).
export async function guardarPagosDeComplemento(
  db: SupabaseClient,
  facturaId: string,
  documentos: DocumentoPago[],
): Promise<{ error?: string }> {
  if (documentos.length === 0) return {};
  const { error: errorBorrar } = await db.from("pago_documento").delete().eq("factura_id", facturaId);
  if (errorBorrar) return { error: errorBorrar.message };
  const { error } = await db
    .from("pago_documento")
    .insert(documentos.map((d, orden) => ({ factura_id: facturaId, orden, ...d })));
  return error ? { error: error.message } : {};
}

// Lo que la función guardar_factura no recibe y sale del XML: el tipo de cambio (L7) y, si es un complemento de
// pago, sus documentos relacionados (C9). Se llama al leer un XML nuevo y al completar facturas ya guardadas.
// No lanza errores: si algo falla, la factura ya quedó guardada y el dato se puede completar después.
export async function guardarDatosDeXml(
  db: SupabaseClient,
  facturaId: string,
  factura: { tipo_comprobante: string; moneda: string; tipo_cambio?: string | null },
  xml: string,
): Promise<{ tipoCambio: boolean; documentos: number; error?: string }> {
  const resultado: { tipoCambio: boolean; documentos: number; error?: string } = { tipoCambio: false, documentos: 0 };
  // En pesos el tipo de cambio es 1 y no se guarda; XXX ("sin moneda", complementos de pago) no se convierte.
  if (factura.tipo_cambio && factura.moneda !== "MXN" && factura.moneda !== "XXX") {
    const { data, error } = await db
      .from("factura").update({ tipo_cambio: factura.tipo_cambio, tipo_cambio_origen: "xml" })
      .eq("id", facturaId).is("tipo_cambio", null).select("id");
    if (error) resultado.error = error.code === "PC001" ? "periodo_cerrado" : error.message;
    else resultado.tipoCambio = (data ?? []).length > 0;
  }
  if (factura.tipo_comprobante === "P") {
    const documentos = leerPagos(xml);
    const { error } = await guardarPagosDeComplemento(db, facturaId, documentos);
    if (error) resultado.error = error;
    else resultado.documentos = documentos.length;
  }
  // T24: datos del complemento de nómina.
  if (factura.tipo_comprobante === "N") {
    const leida = leerNomina(xml);
    if (leida && "nomina" in leida) {
      const { error } = await db.from("nomina").upsert({ factura_id: facturaId, ...leida.nomina });
      if (error) resultado.error = error.message;
    }
  }
  return resultado;
}

// Una factura PPD (de ingreso, vigente y no excluida) que no tiene complemento de pago en el repositorio de su cliente.
export type PpdSinComplemento = {
  facturaId: string;
  clienteId: string;
  periodoId: string | null;
  uuid: string;
  relacion: "emitida" | "recibida";
  contraparte: string; // el emisor si la recibió el cliente; el receptor si la emitió
  fecha: string;
  total: string;
  moneda: string;
  estadoRevision: string;
};

type FilaPpd = {
  factura_id: string; cliente_id: string; periodo_id: string | null; uuid_fiscal: string; relacion: string;
  rfc_emisor: string; nombre_emisor: string | null; rfc_receptor: string; nombre_receptor: string | null;
  emitido_en: string; total: string; moneda: string; estado_revision: string;
};

const TAMANO_PAGINA = 1000; // tope de filas por consulta de Supabase

// Facturas PPD sin complemento de pago, de la más antigua a la más reciente. Sin filtro: todas las del despacho.
export async function getPpdSinComplemento(
  filtro: { clienteId?: string; periodoId?: string } = {},
): Promise<PpdSinComplemento[]> {
  const supabase = await supabaseServidor();
  const filas: FilaPpd[] = [];
  for (let desde = 0; ; desde += TAMANO_PAGINA) {
    let consulta = supabase
      .from("ppd_sin_complemento")
      .select("factura_id, cliente_id, periodo_id, uuid_fiscal, relacion, rfc_emisor, nombre_emisor, rfc_receptor, nombre_receptor, emitido_en, total, moneda, estado_revision");
    if (filtro.clienteId) consulta = consulta.eq("cliente_id", filtro.clienteId);
    if (filtro.periodoId) consulta = consulta.eq("periodo_id", filtro.periodoId);
    const { data, error } = await consulta.order("emitido_en").order("factura_id").range(desde, desde + TAMANO_PAGINA - 1);
    if (error) throw new Error(`No se pudieron leer las facturas PPD sin complemento de pago: ${error.message}`);
    filas.push(...((data ?? []) as unknown as FilaPpd[]));
    if (!data || data.length < TAMANO_PAGINA) break;
  }
  return filas.map((f) => {
    const recibida = f.relacion === "recibida";
    return {
      facturaId: f.factura_id,
      clienteId: f.cliente_id,
      periodoId: f.periodo_id,
      uuid: f.uuid_fiscal,
      relacion: recibida ? "recibida" : "emitida",
      contraparte: (recibida ? f.nombre_emisor : f.nombre_receptor) ?? (recibida ? f.rfc_emisor : f.rfc_receptor),
      fecha: f.emitido_en,
      total: String(f.total),
      moneda: f.moneda,
      estadoRevision: f.estado_revision,
    };
  });
}

// Cuántas facturas PPD sin complemento de pago tiene cada cliente del despacho: id del cliente → cantidad (para el tablero
// de faltantes, I1). Los clientes sin ninguna no aparecen en el mapa. Con `clienteIds`, solo esos clientes.
export async function contarPpdSinComplementoPorCliente(clienteIds?: string[]): Promise<Map<string, number>> {
  const conteo = new Map<string, number>();
  if (clienteIds && clienteIds.length === 0) return conteo;
  const supabase = await supabaseServidor();
  for (let desde = 0; ; desde += TAMANO_PAGINA) {
    let consulta = supabase.from("ppd_sin_complemento").select("cliente_id, factura_id");
    if (clienteIds) consulta = consulta.in("cliente_id", clienteIds);
    const { data, error } = await consulta.order("factura_id").range(desde, desde + TAMANO_PAGINA - 1);
    if (error) throw new Error(`No se pudieron contar las facturas PPD sin complemento de pago: ${error.message}`);
    for (const f of data ?? []) conteo.set(f.cliente_id as string, (conteo.get(f.cliente_id as string) ?? 0) + 1);
    if (!data || data.length < TAMANO_PAGINA) break;
  }
  return conteo;
}

// De estas facturas, cuáles son PPD sin complemento de pago (para marcar las filas de la bandeja de revisión).
export async function idsPpdSinComplemento(facturaIds: string[]): Promise<Set<string>> {
  if (facturaIds.length === 0) return new Set();
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("ppd_sin_complemento").select("factura_id").in("factura_id", facturaIds);
  if (error) throw new Error(`No se pudieron leer las facturas PPD sin complemento de pago: ${error.message}`);
  return new Set((data ?? []).map((f) => f.factura_id as string));
}

// Para la revisión de una factura: si espera complemento de pago (PPD de ingreso, vigente), lo que ya tiene pagado.
// Devuelve undefined si la factura no lleva complemento. parcialidades = 0 significa "PPD sin complemento de pago".
export async function getPagosParaRevision(f: Factura): Promise<Factura["pagos"]> {
  if (!esperaComplemento(f)) return undefined;
  const { pagos, parcialidades, pagado, saldoInsoluto } = await getPagosDeFactura(f.clienteId, f.uuidFiscal);
  const complementos = [...new Map(pagos.map((p) => [p.complementoId, { id: p.complementoId, uuid: p.complementoUuid }])).values()];
  return { parcialidades, pagado, saldoInsoluto, complementos };
}

export type PagoDeFactura = {
  complementoId: string; // la factura tipo P que trae el pago
  complementoUuid: string;
  fecha: string | null;
  parcialidad: number | null;
  pagado: number | null;
  saldoInsoluto: number | null;
  moneda: string | null;
};

// Complementos de pago que pagan una factura (por su folio fiscal), dentro del repositorio del mismo cliente,
// con el total pagado y el saldo insoluto. Los complementos cancelados ante el SAT no cuentan.
export async function getPagosDeFactura(
  clienteId: string,
  uuidFiscal: string,
): Promise<{ pagos: PagoDeFactura[]; parcialidades: number; pagado: number | null; saldoInsoluto: number | null }> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("pago_documento")
    .select("fecha_pago, num_parcialidad, imp_pagado, imp_saldo_insoluto, moneda_dr, factura!inner(id, uuid_fiscal, cliente_id, estado_sat)")
    .eq("uuid_documento", uuidFiscal.toUpperCase())
    .eq("factura.cliente_id", clienteId)
    .order("fecha_pago");
  if (error) throw new Error(`No se pudieron leer los complementos de pago: ${error.message}`);
  type Fila = {
    fecha_pago: string | null; num_parcialidad: number | null; imp_pagado: string | null; imp_saldo_insoluto: string | null;
    moneda_dr: string | null; factura: { id: string; uuid_fiscal: string; estado_sat: string | null };
  };
  const numero = (v: string | null) => (v === null ? null : Number(v));
  const pagos = ((data ?? []) as unknown as Fila[])
    .filter((p) => p.factura.estado_sat !== "cancelada")
    .map((p): PagoDeFactura => ({
      complementoId: p.factura.id,
      complementoUuid: p.factura.uuid_fiscal,
      fecha: p.fecha_pago,
      parcialidad: p.num_parcialidad,
      pagado: numero(p.imp_pagado),
      saldoInsoluto: numero(p.imp_saldo_insoluto),
      moneda: p.moneda_dr,
    }));
  return { pagos, ...resumirPagos(pagos) };
}
