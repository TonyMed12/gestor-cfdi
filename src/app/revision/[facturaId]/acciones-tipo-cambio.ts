"use server";

import { revalidatePath } from "next/cache";
import { registrarAccion } from "@/lib/bitacora";
import { leerMotivoCierre, mensajeErrorCierre } from "@/lib/cierre";
import { supabaseServidor } from "@/lib/supabase-servidor";
import { leerTipoCambio } from "@/lib/tipo-cambio";

// Captura a mano el tipo de cambio de una factura en otra moneda (L7): cuando el XML no lo trae, la factura se leyó
// de un PDF o el contador quiere usar otro (por ejemplo, el publicado en el DOF para esa fecha).
// Solo administrador y contador. Queda en la bitácora con el valor anterior. En un periodo cerrado, si la factura
// ya está aprobada, cambia el resumen: pide el motivo (D4, supabase/29-tipo-de-cambio.sql).
export async function capturarTipoCambio(
  facturaId: string,
  valor: string,
  motivoCierre?: string,
): Promise<{ error?: string; requiereMotivo?: boolean }> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(facturaId)) return { error: "Factura no válida." };
  const leido = leerTipoCambio(valor);
  if ("error" in leido) return { error: leido.error };

  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "La sesión venció. Es necesario iniciar sesión de nuevo." };
  const { data: yo } = await supabase.from("usuario").select("rol").eq("id", user.id).maybeSingle();
  if (!yo || !["administrador", "contador"].includes(yo.rol)) {
    return { error: "Solo el administrador o el contador pueden capturar el tipo de cambio." };
  }
  // RLS: solo facturas de su despacho.
  const { data: factura } = await supabase
    .from("factura")
    .select("id, cliente_id, moneda, tipo_cambio, tipo_cambio_origen, estado_revision, periodo(estado, mes_anio)")
    .eq("id", facturaId)
    .maybeSingle();
  if (!factura) return { error: "No se encontró la factura." };
  if (factura.moneda === "MXN" || factura.moneda === "XXX") {
    return { error: "Esta factura no está en otra moneda: no lleva tipo de cambio." };
  }
  const anterior = factura.tipo_cambio === null ? null : Number(factura.tipo_cambio);
  if (anterior === leido.tipoCambio) return {};

  // Periodo cerrado y factura aprobada: el cambio mueve el resumen cerrado, así que necesita motivo.
  const periodo = factura.periodo as unknown as { estado: string; mes_anio: string } | null;
  const cerrado = periodo?.estado === "cerrado" && factura.estado_revision === "clasificado";
  let detalleCierre: Record<string, string> = {};
  if (cerrado) {
    const motivo = leerMotivoCierre(motivoCierre);
    if ("error" in motivo) return { error: motivo.error, requiereMotivo: true };
    detalleCierre = { motivo_periodo_cerrado: motivo.motivo, periodo_cerrado: periodo.mes_anio };
  }

  // Primero la bitácora: si no se puede registrar, no se cambia nada.
  try {
    await registrarAccion(
      supabase,
      "corrigio",
      { tipo_cambio: leido.tipoCambio, tipo_cambio_anterior: anterior, origen_anterior: factura.tipo_cambio_origen, moneda: factura.moneda, ...detalleCierre },
      facturaId,
    );
  } catch {
    return { error: "No se pudo registrar el cambio. Es necesario intentarlo de nuevo." };
  }
  const { data: actualizada, error } = await supabase
    .from("factura")
    .update({ tipo_cambio: leido.tipoCambio, tipo_cambio_origen: "manual" })
    .eq("id", facturaId)
    .select("id");
  if (error) return { error: mensajeErrorCierre(error) ?? "No se pudo guardar el tipo de cambio." };
  if (!actualizada?.length) return { error: "No hay permiso para cambiar esta factura." };

  revalidatePath(`/revision/${facturaId}`);
  revalidatePath("/resumen");
  revalidatePath(`/clientes/${factura.cliente_id}`);
  return {};
}
