// Lo que la revisión necesita para calcular la deducibilidad igual que el resumen (CL-09).
import { topeDelPeriodo, type TopeDeAutomovil } from "./clasificacion/automoviles";
import { conReglasDeDeducibilidad } from "./clasificacion/deducible";
import { getLimiteEfectivo, getTopesDeAutomovil } from "./configuracion-datos";
import { getPpdPendientes } from "./ppd-pendientes-datos";
import { supabaseServidor } from "./supabase-servidor";
import type { Factura } from "./types";

export type ReglasFiscales = {
  aplican: boolean; // false en un periodo cerrado antes de que existieran las reglas
  limiteEfectivo: number;
  regimen?: string | null;
  tope?: TopeDeAutomovil;
  ivaPendiente: boolean; // PPD recibida sin complemento de pago
};

export async function getReglasFiscales(factura: Factura): Promise<ReglasFiscales> {
  const supabase = await supabaseServidor();
  const [{ data }, limiteEfectivo, topes, { data: cliente }] = await Promise.all([
    supabase.from("factura").select("periodo(estado, cerrado_en)").eq("id", factura.id).maybeSingle(),
    getLimiteEfectivo(),
    getTopesDeAutomovil(),
    // Sin el script 67 la columna no existe y la consulta no devuelve nada.
    supabase.from("clientes").select("regimen_fiscal").eq("id", factura.clienteId).maybeSingle(),
  ]);
  const periodo = data?.periodo as unknown as { estado: string; cerrado_en: string | null } | null;
  const cerradoEn = periodo?.estado === "cerrado" ? periodo.cerrado_en : null;
  const aplican = conReglasDeDeducibilidad({ cerrado: periodo?.estado === "cerrado", cerradoEn: periodo?.cerrado_en });
  const pendientes = aplican
    ? await getPpdPendientes(supabase, factura.clienteId, [{
        id: factura.id, uuid_fiscal: factura.uuidFiscal, metodo_pago: factura.metodoPago,
        relacion: factura.relacion, tipo_comprobante: factura.tipoComprobante,
      }], cerradoEn)
    : new Set<string>();
  return {
    aplican,
    limiteEfectivo,
    regimen: aplican ? (cliente?.regimen_fiscal as string | null | undefined) : undefined,
    tope: aplican ? topeDelPeriodo(topes ?? [], cerradoEn) : undefined,
    ivaPendiente: pendientes.has(factura.id),
  };
}
