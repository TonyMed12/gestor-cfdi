"use server";

import { revalidatePath } from "next/cache";
import { registrarAccion } from "@/lib/bitacora";
import { reconsultarPeriodo } from "@/app/clientes/[clienteId]/acciones";
import { horasVigenciaSat, leerMotivoSinSat, mensajeErrorCierre, puedeCerrar, sinConsultaReciente } from "@/lib/cierre";
import { esMesAnio } from "@/lib/formato";
import { supabaseServidor } from "@/lib/supabase-servidor";

// Cierra un periodo del cliente (D4, RF-43). Solo el administrador o el contador, y solo sin facturas por revisar.
// Después, aprobar, corregir o rechazar una factura del periodo pide un motivo que queda en la bitácora (RN-07).
// La base pone la fecha y quién lo cerró, y vuelve a revisar que no haya pendientes (supabase/22-cierre-de-periodo.sql).
export async function cerrarPeriodo(clienteId: string, mesAnio: string, motivoSinSat?: string): Promise<{ error?: string; satCaido?: boolean }> {
  if (!/^[0-9a-f-]{36}$/i.test(clienteId) || !esMesAnio(mesAnio)) return { error: "Periodo no válido." };
  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "La sesión venció. Es necesario iniciar sesión de nuevo." };
  const { data: yo } = await supabase.from("usuario").select("rol").eq("id", user.id).maybeSingle();
  if (!yo || !["administrador", "contador"].includes(yo.rol)) {
    return { error: "Solo el administrador o el contador pueden cerrar un periodo." };
  }

  // RLS: solo periodos de clientes de tu despacho.
  const { data: periodo } = await supabase
    .from("periodo")
    .select("id, estado, factura(estado_revision, estado_sat, fecha_consulta_sat)")
    .eq("cliente_id", clienteId)
    .eq("mes_anio", mesAnio)
    .maybeSingle();
  if (!periodo) return { error: "No se encontró ese periodo del cliente." };
  if (periodo.estado === "cerrado") return { error: "El periodo ya está cerrado." };
  let filas = periodo.factura as { estado_revision: string; estado_sat: string | null; fecha_consulta_sat: string | null }[];
  const estados = filas.map((f) => f.estado_revision);
  const revision = puedeCerrar({
    porRevisar: estados.filter((e) => e === "por_revisar").length,
    porConfirmar: estados.filter((e) => e === "por_confirmar").length,
  });
  if (!revision.ok) return { error: revision.motivo };

  // O-14: sin una consulta reciente al SAT no se cierra. La excepción (servicio caído) se comprueba aquí mismo,
  // volviendo a consultar: el navegador no puede declararla por su cuenta.
  const horas = horasVigenciaSat(process.env.SAT_VIGENCIA_HORAS);
  let motivoPendiente: string | undefined;
  if (sinConsultaReciente(filas, new Date(), horas) > 0) {
    if (motivoSinSat === undefined) return { error: `Hay facturas sin consulta al SAT en las últimas ${horas} horas: deben consultarse antes de cerrar.` };
    const leido = leerMotivoSinSat(motivoSinSat);
    if ("error" in leido) return { error: leido.error, satCaido: true };
    const consulta = await reconsultarPeriodo(clienteId, mesAnio);
    const { data: despues, error: errorDespues } = await supabase
      .from("factura").select("estado_revision, estado_sat, fecha_consulta_sat").eq("periodo_id", periodo.id);
    if (errorDespues) return { error: "No se pudieron leer las facturas del periodo. Es necesario intentarlo de nuevo." };
    filas = despues;
    if (sinConsultaReciente(filas, new Date(), horas) > 0) {
      if (!consulta.sinRespuesta) return { error: `No se pudo completar la consulta al SAT: ${consulta.texto}` };
      motivoPendiente = leido.motivo;
    }
  }

  const incluidasFinal = filas.filter((f) => f.estado_revision === "clasificado" && f.estado_sat !== "cancelada").length;

  // Primero la bitácora: si no se puede registrar, no se cierra.
  try {
    await registrarAccion(supabase, "cerro_periodo", {
      cliente_id: clienteId,
      mes_anio: mesAnio,
      periodo_id: periodo.id,
      facturas: estados.length,
      incluidas: incluidasFinal,
      excluidas: filas.length - incluidasFinal,
      ...(motivoPendiente ? { motivo_sin_sat: motivoPendiente } : {}),
    });
  } catch {
    return { error: "No se pudo registrar el cierre. Es necesario intentarlo de nuevo." };
  }
  const { data: cerrado, error } = await supabase
    .from("periodo")
    .update({ estado: "cerrado" })
    .eq("id", periodo.id)
    .eq("estado", "abierto")
    .select("id");
  if (error) return { error: mensajeErrorCierre(error) ?? "No se pudo cerrar el periodo." };
  if (!cerrado?.length) return { error: "El periodo cambió mientras tanto. Es necesario recargar la página." };

  revalidatePath("/resumen");
  revalidatePath(`/clientes/${clienteId}/periodos`);
  revalidatePath(`/clientes/${clienteId}/periodos/${mesAnio}`);
  return {};
}
