// CL-14: régimen capturado de cada cliente y el que muestran sus facturas recibidas, como sugerencia.
import { supabaseServidor } from "./supabase-servidor";

export type RegimenDeCliente = { id: string; nombre: string; regimen: string; segunFacturas?: string };

// null: falta el script 67.
export async function getRegimenesDeClientes(): Promise<RegimenDeCliente[] | null> {
  const supabase = await supabaseServidor();
  const [clientes, facturas] = await Promise.all([
    supabase.from("clientes").select("id, razon_social, regimen_fiscal").eq("activo", true).order("razon_social"),
    supabase.from("factura").select("cliente_id, regimen_receptor").eq("relacion", "recibida")
      .not("regimen_receptor", "is", null).order("emitido_en", { ascending: false }).limit(1000),
  ]);
  if (clientes.error) return null;
  const ultimo = new Map<string, string>();
  for (const f of facturas.data ?? []) {
    if (!ultimo.has(f.cliente_id as string)) ultimo.set(f.cliente_id as string, f.regimen_receptor as string);
  }
  return clientes.data.map((c) => ({
    id: c.id as string, nombre: c.razon_social as string,
    regimen: (c.regimen_fiscal as string | null) ?? "", segunFacturas: ultimo.get(c.id as string),
  }));
}
