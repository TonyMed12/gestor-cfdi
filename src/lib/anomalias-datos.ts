// Anomalías (I3): lectura desde la base. Las reglas están en src/lib/anomalias.ts (sin dependencias, probadas).
// Se calculan al mostrar la bandeja o la revisión; no se guardan ni cambian el estado de ninguna factura.
import { detectarAnomalias, type Anomalia, type FacturaAnalizable } from "./anomalias";
import { getLimiteEfectivo } from "./configuracion-datos";
import { supabaseServidor } from "./supabase-servidor";
import type { Factura } from "./types";

type FilaHistorial = {
  id: string; cliente_id: string; uuid_fiscal: string; relacion: string; tipo_comprobante: string; rfc_emisor: string;
  rfc_receptor: string; total: string; moneda: string; emitido_en: string; forma_pago: string | null; estado_revision: string;
};

const aAnalizable = (f: Factura): FacturaAnalizable => ({
  id: f.id, clienteId: f.clienteId, uuid: f.uuidFiscal, relacion: f.relacion, tipoComprobante: f.tipoComprobante,
  rfcEmisor: f.emisorRfc, rfcReceptor: f.receptorRfc, total: f.total, moneda: f.moneda, fecha: f.fechaEmision,
  formaPago: f.formaPago, excluida: f.estadoRevision === "excluido",
});

// Alertas de cada factura: id → anomalías (solo aparecen las facturas que tienen alguna).
// Lee el historial de cada cliente con las contrapartes de estas facturas (hasta 1000 por sentido, las más recientes).
// Si algo falla, devuelve el mapa vacío: las alertas son avisos y no deben impedir abrir la bandeja.
export async function getAnomalias(facturas: Factura[]): Promise<Map<string, Anomalia[]>> {
  const alertas = new Map<string, Anomalia[]>();
  if (facturas.length === 0) return alertas;
  try {
    const supabase = await supabaseServidor();
    const clientes = [...new Set(facturas.map((f) => f.clienteId))];
    const historial: FacturaAnalizable[] = [];
    for (const relacion of ["recibida", "emitida"] as const) {
      const columna = relacion === "recibida" ? "rfc_emisor" : "rfc_receptor";
      const rfcs = [...new Set(facturas.filter((f) => f.relacion === relacion).map((f) => (relacion === "recibida" ? f.emisorRfc : f.receptorRfc)))];
      if (rfcs.length === 0) continue;
      const { data, error } = await supabase
        .from("factura")
        .select("id, cliente_id, uuid_fiscal, relacion, tipo_comprobante, rfc_emisor, rfc_receptor, total, moneda, emitido_en, forma_pago, estado_revision")
        .eq("relacion", relacion).neq("estado_revision", "excluido").in("cliente_id", clientes).in(columna, rfcs)
        .order("emitido_en", { ascending: false }).limit(1000);
      if (error) throw new Error(error.message);
      for (const f of (data ?? []) as unknown as FilaHistorial[]) {
        historial.push({
          id: f.id, clienteId: f.cliente_id, uuid: f.uuid_fiscal, relacion: f.relacion, tipoComprobante: f.tipo_comprobante,
          rfcEmisor: f.rfc_emisor, rfcReceptor: f.rfc_receptor, total: Number(f.total), moneda: f.moneda, fecha: f.emitido_en,
          formaPago: f.forma_pago,
        });
      }
    }
    const limite = await getLimiteEfectivo();
    for (const f of facturas) {
      const lista = detectarAnomalias(aAnalizable(f), historial, limite);
      if (lista.length > 0) alertas.set(f.id, lista);
    }
  } catch (e) {
    console.error("Anomalías:", e instanceof Error ? e.message : e);
  }
  return alertas;
}
