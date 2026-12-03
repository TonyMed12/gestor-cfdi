"use server";

import { revalidatePath } from "next/cache";
import { procesarDocumentoArchivo, procesarXml } from "@/app/clientes/[clienteId]/acciones";
import { registrarAccion } from "@/lib/bitacora";
import { leerCfdi } from "@/lib/cfdi";
import { motivoNoAsignar } from "@/lib/entrada";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServidor } from "@/lib/supabase-servidor";
import { rfcsEn } from "@/lib/texto-fiscal";

// T4: lo que se hace con un archivo de la bandeja de entrada que no coincidió con ningún cliente.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_ESTA = "El archivo ya no está en \"Sin cliente\"; es necesario recargar la página.";

async function sesionDeDecisor() {
  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "La sesión venció. Es necesario iniciar sesión de nuevo." } as const;
  const { data: yo } = await supabase.from("usuario").select("despacho_id, rol, activo").eq("id", user.id).maybeSingle();
  if (!yo?.activo || !["administrador", "contador"].includes(yo.rol)) {
    return { error: "Solo el administrador o el contador pueden hacer esto." } as const;
  }
  return { supabase, userId: user.id, despachoId: yo.despacho_id as string } as const;
}

// Con la sesión (RLS): solo un archivo sin cliente de su despacho.
async function archivoSinCliente(supabase: Awaited<ReturnType<typeof supabaseServidor>>, id: string, despachoId: string) {
  const { data } = await supabase
    .from("archivo")
    .select("id, tipo, ruta_original, huella_sha256, motivo_error, descartado_en")
    .eq("id", id).eq("despacho_id", despachoId).is("cliente_id", null)
    .maybeSingle();
  return data;
}

export async function asignarArchivo(archivoId: string, clienteId: string): Promise<{ ok: boolean; texto: string }> {
  const sesion = await sesionDeDecisor();
  if ("error" in sesion) return { ok: false, texto: sesion.error ?? "" };
  if (!UUID.test(archivoId) || !UUID.test(clienteId)) return { ok: false, texto: "Debe elegirse un cliente." };
  const archivo = await archivoSinCliente(sesion.supabase, archivoId, sesion.despachoId);
  if (!archivo || archivo.descartado_en) return { ok: false, texto: NO_ESTA };
  // RLS: solo un cliente de su despacho que la persona pueda ver.
  const { data: cliente } = await sesion.supabase
    .from("clientes").select("id, rfc, razon_social, activo").eq("id", clienteId).maybeSingle();
  if (!cliente) return { ok: false, texto: "No se encontró el cliente." };
  if (!cliente.activo) return { ok: false, texto: "Ese cliente está desactivado: no recibe archivos nuevos." };

  const admin = supabaseAdmin();
  const { data: descarga } = await admin.storage.from("facturas").download(archivo.ruta_original);
  if (!descarga) return { ok: false, texto: "No se pudo abrir el archivo." };

  // RN-03 antes de moverlo: si el documento es de otro RFC, se queda donde está y se dice por qué.
  let motivo: string | null = null;
  if (archivo.tipo === "xml") {
    const leido = leerCfdi(await descarga.text());
    if ("error" in leido) return { ok: false, texto: leido.error };
    motivo = motivoNoAsignar(cliente.rfc, [leido.factura.rfc_emisor, leido.factura.rfc_receptor]);
  } else {
    try {
      const { leerDocumento } = await import("@/lib/leer-documento");
      const doc = await leerDocumento(new Uint8Array(await descarga.arrayBuffer()), archivo.tipo as "pdf" | "imagen");
      motivo = motivoNoAsignar(
        cliente.rfc,
        doc.cfdi ? [doc.cfdi.factura.rfc_emisor, doc.cfdi.factura.rfc_receptor] : null,
        rfcsEn(doc.texto),
      );
    } catch {
      return { ok: false, texto: "No se pudo leer el documento para comprobar su RFC. Es necesario intentarlo de nuevo." };
    }
  }
  if (motivo) return { ok: false, texto: motivo };

  const { data: repetido } = await admin
    .from("archivo").select("id")
    .eq("cliente_id", cliente.id).eq("huella_sha256", archivo.huella_sha256).neq("estado", "error")
    .maybeSingle();
  if (repetido) return { ok: false, texto: "Ese cliente ya tiene este mismo archivo en su repositorio." };

  // El contenido no cambia: solo se mueve a la carpeta del cliente, que es la que abren sus permisos.
  const nombre = archivo.ruta_original.split("/").pop() as string;
  const ruta = `${cliente.id}/${archivo.id}/${nombre}`;
  const { error: errorMover } = await admin.storage.from("facturas").move(archivo.ruta_original, ruta);
  if (errorMover) return { ok: false, texto: "No se pudo mover el archivo; es necesario volver a intentarlo." };
  const { data: movido, error } = await admin
    .from("archivo").update({ cliente_id: cliente.id, ruta_original: ruta, estado: "recibido", motivo_error: null })
    .eq("id", archivo.id).is("cliente_id", null).is("descartado_en", null).select("id");
  if (error || !movido?.length) {
    await admin.storage.from("facturas").move(ruta, archivo.ruta_original);
    return { ok: false, texto: "No se pudo asignar el archivo; es necesario volver a intentarlo." };
  }

  // El mismo camino que al reintentar la lectura desde la ficha del cliente.
  const lectura = archivo.tipo === "xml" ? await procesarXml(archivo.id) : await procesarDocumentoArchivo(archivo.id);
  let nota = "";
  try {
    await registrarAccion(sesion.supabase, "asigno_archivo", { archivo: nombre, cliente_id: cliente.id, resultado: lectura.texto });
  } catch {
    nota = " (sin registro en la bitácora)";
  }
  revalidatePath("/entrada");
  revalidatePath("/dashboard");
  revalidatePath(`/clientes/${cliente.id}`);
  return { ok: true, texto: `Asignado a ${cliente.razon_social}. ${lectura.texto}${nota}` };
}

// Al dar de alta un cliente: los archivos que esperaban en "Sin cliente" y que son de su RFC pasan solos a su repositorio.
// Cada uno pasa por asignarArchivo, que vuelve a comprobar el RFC (RN-03): los que no corresponden se quedan donde están.
export async function asignarPendientesAlCliente(clienteId: string): Promise<{ asignados: number; revisados: number }> {
  const sesion = await sesionDeDecisor();
  if ("error" in sesion || !UUID.test(clienteId)) return { asignados: 0, revisados: 0 };
  const { data: pendientes } = await sesion.supabase
    .from("archivo").select("id")
    .eq("despacho_id", sesion.despachoId).is("cliente_id", null).is("descartado_en", null)
    .order("recibido_en").limit(200); // shortcut: 200 por alta; si hay más, se asignan a mano desde la bandeja
  let asignados = 0;
  for (const a of pendientes ?? []) {
    if ((await asignarArchivo(a.id as string, clienteId)).ok) asignados++;
  }
  return { asignados, revisados: pendientes?.length ?? 0 };
}

export async function descartarArchivo(archivoId: string, motivo: string): Promise<{ error?: string }> {
  const sesion = await sesionDeDecisor();
  if ("error" in sesion) return { error: sesion.error };
  const razon = String(motivo ?? "").trim();
  if (!UUID.test(archivoId)) return { error: NO_ESTA };
  if (razon.length < 3 || razon.length > 300) return { error: "El motivo es obligatorio (de 3 a 300 caracteres)." };
  const archivo = await archivoSinCliente(sesion.supabase, archivoId, sesion.despachoId);
  if (!archivo || archivo.descartado_en) return { error: NO_ESTA };

  const { data, error } = await supabaseAdmin()
    .from("archivo")
    .update({ descartado_en: new Date().toISOString(), descartado_por: sesion.userId, motivo_descarte: razon })
    .eq("id", archivo.id).is("cliente_id", null).is("descartado_en", null).select("id");
  if (error || !data?.length) return { error: "No se pudo descartar el archivo. Debe avisarse a quien administra el sistema." };
  try {
    await registrarAccion(sesion.supabase, "descarto_archivo", {
      archivo: archivo.ruta_original.split("/").pop(), motivo: razon,
    });
  } catch {
    revalidatePath("/entrada");
    return { error: "Se descartó, pero no quedó en la bitácora. Debe avisarse a quien administra el sistema." };
  }
  revalidatePath("/entrada");
  revalidatePath("/dashboard");
  return {};
}

// Enlace de 60 segundos para consultar un archivo sin cliente (descartado o no). El almacenamiento no deja abrir con la
// sesión lo que no cuelga de un cliente, así que se comprueba aquí que es del despacho y lo firma el servidor.
export async function urlArchivoEntrada(archivoId: string): Promise<{ url?: string; error?: string }> {
  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "La sesión venció. Es necesario iniciar sesión de nuevo." };
  const { data: yo } = await supabase.from("usuario").select("despacho_id, rol, activo").eq("id", user.id).maybeSingle();
  if (!yo?.activo || !["administrador", "contador", "auxiliar"].includes(yo.rol) || !UUID.test(archivoId)) {
    return { error: "No hay permiso para ver este archivo." };
  }
  const archivo = await archivoSinCliente(supabase, archivoId, yo.despacho_id);
  if (!archivo) return { error: NO_ESTA };
  const { data } = await supabaseAdmin().storage.from("facturas")
    .createSignedUrl(archivo.ruta_original, 60, { download: true });
  return data ? { url: data.signedUrl } : { error: "No se pudo abrir el archivo." };
}
