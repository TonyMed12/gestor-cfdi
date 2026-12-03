"use server";

import { clasificar, huellaSha256, MAX_BYTES, nombreSeguro, type TipoArchivo } from "@/lib/archivos";
import { registrarAccion } from "@/lib/bitacora";
import { registrarRechazo, revisarAntesDeGuardar } from "@/lib/revision-archivos";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServidor } from "@/lib/supabase-servidor";

export type ArchivoGuardado = { id?: string; tipo?: TipoArchivo; error?: string; nota?: string };

// Subida desde la ficha del cliente (G3, RNF-10). Antes el navegador guardaba el archivo directo en el almacenamiento;
// ahora pasa por aquí para revisarlo ANTES de registrarlo o guardarlo. Si se rechaza, no se guarda y queda constancia
// (bitácora y tabla archivo_rechazado). El registro y la subida se hacen con la sesión de la persona, así que RLS
// sigue decidiendo si ese cliente es suyo (despacho y, desde H1, asignación).
export async function guardarArchivoDeCliente(clienteId: string, datos: FormData): Promise<ArchivoGuardado> {
  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "La sesión venció. Es necesario iniciar sesión de nuevo." };
  const { data: yo } = await supabase.from("usuario").select("rol, activo, despacho_id").eq("id", user.id).maybeSingle();
  if (!yo?.activo || !["administrador", "contador", "auxiliar"].includes(yo.rol)) {
    return { error: "No hay permiso para subir facturas." };
  }
  const archivo = datos.get("archivo");
  if (!(archivo instanceof File)) return { error: "No llegó ningún archivo." };
  if (archivo.size > MAX_BYTES) return { error: "Pasa de 20 MB" };
  // RLS: solo si el cliente es de su despacho y lo tiene asignado.
  const { data: cliente } = await supabase.from("clientes").select("id").eq("id", clienteId).maybeSingle();
  if (!cliente) return { error: "No se encontró el cliente." };

  const nombre = archivo.name;
  const bytes = new Uint8Array(await archivo.arrayBuffer());

  const revision = await revisarAntesDeGuardar(nombre, bytes);
  if (!revision.ok) {
    await registrarRechazo(supabaseAdmin(), {
      nombre, bytes, revision, origen: "ficha", clienteId, despachoId: yo.despacho_id, usuarioId: user.id,
    });
    try {
      await registrarAccion(supabase, "subio", {
        archivo: nombre, cliente_id: clienteId, resultado: revision.motivo, rechazado_por_seguridad: true,
      });
    } catch {
      // el rechazo ya quedó en archivo_rechazado
    }
    return { error: revision.motivo };
  }

  const clase = clasificar(nombre, bytes);
  if ("error" in clase) return { error: clase.error };

  // Duplicado: mismo contenido ya guardado para este cliente (RF-05). Uno que quedó con error se puede volver a subir.
  const huella = await huellaSha256(bytes);
  const { data: repetido } = await supabase
    .from("archivo").select("id")
    .eq("cliente_id", clienteId).eq("huella_sha256", huella).neq("estado", "error")
    .maybeSingle();
  if (repetido) return { error: "Duplicado: ya está en el repositorio" };

  const id = crypto.randomUUID();
  const ruta = `${clienteId}/${id}/${nombreSeguro(nombre)}`;
  const { error: errorFila } = await supabase.from("archivo").insert({
    id, cliente_id: clienteId, tipo: clase.tipo, huella_sha256: huella, ruta_original: ruta,
  });
  if (errorFila) {
    return { error: errorFila.code === "23505" ? "Duplicado: ya está en el repositorio" : "No se pudo registrar el archivo" };
  }

  const { error: errorSubida } = await supabase.storage.from("facturas").upload(
    ruta, new Blob([bytes as BlobPart], { type: clase.mime }), { contentType: clase.mime },
  );
  if (errorSubida) {
    await supabase.from("archivo").update({ estado: "error", motivo_error: "No se pudo subir el archivo" }).eq("id", id);
    return { error: "No se pudo subir; es necesario volver a intentarlo" };
  }

  let nota = "";
  try {
    await registrarAccion(supabase, "subio", { archivo_id: id, nombre, cliente_id: clienteId });
  } catch {
    nota = " (sin registro en la bitácora)";
  }
  return { id, tipo: clase.tipo, nota };
}
