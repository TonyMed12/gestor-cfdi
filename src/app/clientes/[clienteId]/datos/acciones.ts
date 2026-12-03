"use server";

import { revalidatePath } from "next/cache";
import { mensajeErrorEliminacion, MOTIVO_MAXIMO } from "@/lib/eliminacion";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServidor } from "@/lib/supabase-servidor";

const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOTE_ARCHIVOS = 100; // rutas por llamada al almacenamiento

// El permiso se comprueba en el servidor (y otra vez en la base): solo el administrador activo.
async function administradorActual() {
  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "La sesión venció. Es necesario iniciar sesión de nuevo." } as const;
  const { data: yo } = await supabase.from("usuario").select("rol, activo").eq("id", user.id).maybeSingle();
  if (!yo?.activo || yo.rol !== "administrador") {
    return { error: "Solo el administrador puede eliminar los datos de un cliente." } as const;
  }
  return { supabase };
}

// Borra del almacenamiento los archivos originales de un cliente ya eliminado de la base.
// Usa la clave de servicio porque, sin el cliente, RLS ya no reconoce esas rutas como del despacho. Las rutas no
// vienen del navegador: las entrega la base (eliminar_datos_cliente, o el registro de la eliminación leído con la
// sesión del administrador, que RLS limita a su despacho). Solo se aceptan rutas de la carpeta de ese cliente.
async function borrarDelAlmacenamiento(clienteId: string, rutas: string[]): Promise<{ borrados: number; pendientes: number }> {
  const propias = rutas.filter((r) => r.startsWith(`${clienteId}/`));
  const almacen = supabaseAdmin().storage.from("facturas");
  let borrados = 0;
  let pendientes = rutas.length - propias.length;
  for (let i = 0; i < propias.length; i += LOTE_ARCHIVOS) {
    const lote = propias.slice(i, i + LOTE_ARCHIVOS);
    const { data, error } = await almacen.remove(lote);
    if (error) pendientes += lote.length;
    else borrados += data?.length ?? 0;
  }
  return { borrados, pendientes };
}

export type ResultadoEliminacion = {
  error?: string;
  eliminacionId?: string;
  archivosBorrados?: number;
  archivosPendientes?: number; // > 0: los datos ya se borraron, pero faltan archivos; se reintenta en /clientes/eliminados
};

// Elimina los datos de un cliente (D5, RF-50; L5, RNF-14). Solo el administrador.
// 1) La base revisa todo (RFC escrito, exportación previa, retención y solicitud del cliente), borra los datos en una
//    sola transacción y deja constancia en la bitácora (supabase/39-eliminar-datos-y-retencion.sql).
// 2) Después se borran los archivos originales del almacenamiento. Si eso falla, los datos ya no están y las rutas
//    quedan anotadas en el registro de la eliminación para reintentar.
export async function eliminarDatosCliente(
  clienteId: string,
  rfcEscrito: string,
  aSolicitudDelCliente: boolean,
  motivo: string,
): Promise<ResultadoEliminacion> {
  if (!ES_UUID.test(clienteId)) return { error: "Cliente no válido." };
  if (motivo.length > MOTIVO_MAXIMO) return { error: `El motivo no puede pasar de ${MOTIVO_MAXIMO} caracteres.` };
  const r = await administradorActual();
  if ("error" in r) return { error: r.error };

  const { data, error } = await r.supabase.rpc("eliminar_datos_cliente", {
    p_cliente: clienteId,
    p_rfc: rfcEscrito,
    p_a_solicitud: aSolicitudDelCliente === true,
    p_motivo: motivo.trim() || null,
  });
  if (error) return { error: mensajeErrorEliminacion(error) };
  const resultado = data as { eliminacion_id: string; rutas: string[]; cuentas_portal?: string[] };

  // Las cuentas del portal de ese cliente (G8) ya no tienen fila en usuario: se borra también su acceso.
  // Los ids los entrega la base, de ese cliente; si falla, la cuenta queda sin permisos de todos modos.
  for (const cuenta of resultado.cuentas_portal ?? []) {
    const { error: errorCuenta } = await supabaseAdmin().auth.admin.deleteUser(cuenta);
    if (errorCuenta) console.error(`Eliminación ${resultado.eliminacion_id}: no se pudo borrar el acceso ${cuenta}:`, errorCuenta.message);
  }

  const archivos = await borrarDelAlmacenamiento(clienteId, resultado.rutas ?? []);
  if (archivos.pendientes === 0) {
    await r.supabase.rpc("confirmar_archivos_eliminados", { p_eliminacion: resultado.eliminacion_id, p_borrados: archivos.borrados });
  }

  revalidatePath("/clientes");
  revalidatePath("/clientes/eliminados");
  revalidatePath("/dashboard");
  revalidatePath("/bandeja");
  revalidatePath("/resumen");
  return { eliminacionId: resultado.eliminacion_id, archivosBorrados: archivos.borrados, archivosPendientes: archivos.pendientes };
}

// Reintenta borrar del almacenamiento los archivos de una eliminación que quedó a medias.
export async function reintentarBorradoArchivos(eliminacionId: string): Promise<ResultadoEliminacion> {
  if (!ES_UUID.test(eliminacionId)) return { error: "Eliminación no válida." };
  const r = await administradorActual();
  if ("error" in r) return { error: r.error };

  // RLS: solo las eliminaciones del despacho del administrador.
  const { data: registro } = await r.supabase
    .from("eliminacion_cliente").select("id, cliente_id, estado, rutas_pendientes").eq("id", eliminacionId).maybeSingle();
  if (!registro) return { error: "No se encontró esa eliminación." };
  if (registro.estado !== "datos_borrados") return { error: "Esa eliminación ya está terminada." };

  const archivos = await borrarDelAlmacenamiento(registro.cliente_id, (registro.rutas_pendientes as string[] | null) ?? []);
  if (archivos.pendientes > 0) {
    return { error: "Aún no se pudieron borrar todos los archivos. Es necesario intentarlo de nuevo más tarde.", archivosPendientes: archivos.pendientes };
  }
  const { error } = await r.supabase.rpc("confirmar_archivos_eliminados", { p_eliminacion: eliminacionId, p_borrados: archivos.borrados });
  if (error) return { error: mensajeErrorEliminacion(error) };
  revalidatePath("/clientes/eliminados");
  return { eliminacionId, archivosBorrados: archivos.borrados, archivosPendientes: 0 };
}
