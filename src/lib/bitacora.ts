import type { SupabaseClient } from "@supabase/supabase-js";

// Las acciones que guarda la bitácora (enum accion_bitacora de la base).
// "rechazar" se registra como "corrigio" con detalle.decision = "rechazada" (src/app/revision/[facturaId]/acciones.ts).
// "elimino_cliente" es de D5 (supabase/39-eliminar-datos-y-retencion.sql): la escribe la base al eliminar.
export type AccionBitacora = "subio" | "corrigio" | "aprobo" | "exporto" | "cerro_periodo" | "elimino_cliente"
  | "aviso_cliente" | "configuro" // I2 e I3/F3 (supabase/38-aviso-al-cliente.sql)
  | "restablecio_contrasena" | "cambio_rol" // T3 (supabase/44-bitacora-usuarios.sql)
  | "asigno_archivo" | "descarto_archivo" // T4 (supabase/45-archivos-sin-cliente.sql)
  | "confirmo_automaticamente" // T5 (supabase/46-confirmacion-automatica.sql)
  | "edito_cliente" // T8 (supabase/47-contacto-del-cliente.sql)
  | "reconsulto_sat" | "reintento_lectura" | "genero_enlace" // T15 (supabase/48-bitacora-mas-acciones.sql)
  | "cambio_categoria" | "cambio_clave" | "cambio_regla" | "creo_usuario"
  | "quito_app_codigos" | "cambio_dos_pasos"
  | "aprobo_automaticamente" | "devolvio_a_revision" // O-17 (supabase/56-aprobacion-automatica.sql)
  ; // O-06 (supabase/53-bitacora-dos-pasos.sql)

// Lo mínimo del cliente de Supabase que usa la bitácora: así se prueba contra una base de prueba (M6).
type ClienteBitacora = Pick<SupabaseClient, "from">;

// Registra una acción de la persona en sesión (RF-47). La base pone quién la hizo y cuándo.
export async function registrarAccion(
  cliente: ClienteBitacora,
  accion: AccionBitacora,
  detalle?: Record<string, unknown>,
  facturaId?: string,
) {
  const { error } = await cliente
    .from("bitacora")
    .insert({ accion, detalle, factura_id: facturaId });
  if (error) throw new Error(`No se pudo registrar en la bitácora: ${error.message}`);
}

// T15: anota un cambio que ya se hizo. Si no se puede registrar, el cambio no se deshace ni se le muestra como fallido.
export async function anotarAccion(cliente: ClienteBitacora, accion: AccionBitacora, detalle: Record<string, unknown>) {
  try {
    await registrarAccion(cliente, accion, detalle);
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
  }
}

// M6: un archivo que el cliente subió por su enlace (/enviar/<token>). Ahí no hay una persona en sesión: lo escribe
// el servidor con la clave de servicio, sin usuario, con el despacho del cliente y detalle.origen = "enlace"
// (supabase/41-bitacora-envios-por-enlace.sql). Nunca lanza: el archivo ya quedó guardado y no se revierte.
export async function registrarEnvioPorEnlace(
  admin: ClienteBitacora,
  clienteId: string,
  archivo: string,
  resultado: string,
): Promise<boolean> {
  try {
    const { data: cliente } = await admin.from("clientes").select("despacho_id").eq("id", clienteId).maybeSingle();
    if (!cliente) return false;
    const { error } = await admin.from("bitacora").insert({
      accion: "subio",
      despacho_id: cliente.despacho_id,
      detalle: { origen: "enlace", cliente_id: clienteId, archivo, resultado },
    });
    return !error;
  } catch {
    return false;
  }
}
