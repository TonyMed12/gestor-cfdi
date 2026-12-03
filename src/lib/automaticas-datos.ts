// O-17: facturas aprobadas automáticamente. Se leen aparte para que una base sin el script 56 siga funcionando.
import { supabaseServidor } from "./supabase-servidor";

export type Automatica = {
  id: string; clienteId: string; cliente: string; emisor: string; total: number; moneda: string; emitida: string; aprobadaEn: string;
};

export async function getAutomaticas(filtro: { clienteId?: string; periodoId?: string; limite?: number } = {}): Promise<{ facturas: Automatica[]; total: number }> {
  const supabase = await supabaseServidor();
  let consulta = supabase
    .from("factura")
    .select("id, cliente_id, nombre_emisor, rfc_emisor, total, moneda, emitido_en, aprobada_auto_en, clientes(razon_social)", { count: "exact" })
    .eq("aprobada_automaticamente", true);
  if (filtro.clienteId) consulta = consulta.eq("cliente_id", filtro.clienteId);
  if (filtro.periodoId) consulta = consulta.eq("periodo_id", filtro.periodoId);
  const { data, error, count } = await consulta.order("aprobada_auto_en", { ascending: false }).limit(filtro.limite ?? 100);
  if (error) return { facturas: [], total: 0 };
  return {
    total: count ?? 0,
    facturas: (data ?? []).map((f) => ({
      id: f.id, clienteId: f.cliente_id,
      cliente: (f.clientes as unknown as { razon_social: string } | null)?.razon_social ?? "",
      emisor: f.nombre_emisor ?? f.rfc_emisor, total: Number(f.total), moneda: f.moneda,
      emitida: f.emitido_en, aprobadaEn: f.aprobada_auto_en,
    })),
  };
}

export async function getAprobadaAutomaticamente(facturaId: string): Promise<string | null> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("factura").select("aprobada_automaticamente, aprobada_auto_en").eq("id", facturaId).maybeSingle();
  return !error && data?.aprobada_automaticamente ? (data.aprobada_auto_en as string) : null;
}
