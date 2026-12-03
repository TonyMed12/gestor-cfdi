// Compras PPD del periodo cuyo IVA todavía no se acredita (clasificacion/ppd.ts).
import { ppdPendientes, type Complemento } from "./clasificacion/ppd";
import type { supabaseServidor } from "./supabase-servidor";

export async function getPpdPendientes(
  supabase: Awaited<ReturnType<typeof supabaseServidor>>,
  clienteId: string,
  filas: { id: string; uuid_fiscal: string; metodo_pago?: string | null; relacion: string; tipo_comprobante: string }[],
  cerradoEn: string | null,
): Promise<Set<string>> {
  const compras = filas
    .filter((f) => f.metodo_pago === "PPD" && f.relacion === "recibida" && f.tipo_comprobante === "I")
    .map((f) => ({ id: f.id, uuid: f.uuid_fiscal, ppd: true }));
  const complementos: Complemento[] = [];
  for (let i = 0; i < compras.length; i += 150) {
    const { data, error } = await supabase
      .from("pago_documento")
      .select("uuid_documento, factura!inner(cliente_id, estado_sat, archivo(recibido_en))")
      .eq("factura.cliente_id", clienteId)
      .in("uuid_documento", compras.slice(i, i + 150).map((f) => f.uuid.toUpperCase()));
    if (error?.code === "42P01" || error?.code === "PGRST205") return new Set(); // sin el script 30
    if (error) throw new Error(`No se pudieron leer los complementos de pago: ${error.message}`);
    complementos.push(...(data as unknown as {
      uuid_documento: string; factura: { estado_sat: string | null; archivo: { recibido_en: string } | null };
    }[]).map((d) => ({
      uuidPagado: d.uuid_documento, cancelado: d.factura.estado_sat === "cancelada", recibidoEn: d.factura.archivo?.recibido_en,
    })));
  }
  return ppdPendientes(compras, complementos, cerradoEn);
}
