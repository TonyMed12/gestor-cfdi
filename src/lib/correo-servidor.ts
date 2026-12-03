import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  buzonCorreo, configCorreo, direccionDeAlias, generarAlias,
  type DepsCorreo, type EstadoCorreo, type ResultadoAdjunto,
} from "@/lib/correo";
import { registrarRechazo, revisarAntesDeGuardar } from "@/lib/revision-archivos";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServidor } from "@/lib/supabase-servidor";

// Recepción por correo (J2), la parte que toca la base (supabase/42-correo-entrante.sql). Las reglas están en
// src/lib/correo.ts. Las tablas del correo solo las escribe el servidor con la clave de servicio.

// Un registro que se quedó en "procesando" (el servidor se cayó a medias) se puede retomar pasado este tiempo, cuando
// el servicio de correo reintente. Lo ya guardado no se duplica: el repositorio reconoce el mismo contenido (RF-05).
const MINUTOS_PARA_RETOMAR = 5;

type Guardar = DepsCorreo["guardar"];

// Lo que el recorrido de un correo necesita de la base. `admin`: cliente con la clave de servicio.
// `guardar`: la subida normal (guardarAdjuntoDeCorreo, en la ficha del cliente).
export function depsCorreo(admin: SupabaseClient, guardar: Guardar): DepsCorreo {
  return {
    async buscarCliente(alias) {
      const { data, error } = await admin
        .from("correo_cliente").select("clientes(id, despacho_id, rfc, razon_social, activo)")
        .eq("alias", alias).maybeSingle();
      // Un fallo de la base no es "dirección desconocida": se avisa para que el servicio de correo reintente.
      if (error) throw new Error(`No se pudo buscar la dirección: ${error.message}`);
      const c = (data?.clientes ?? null) as unknown as
        | { id: string; despacho_id: string; rfc: string; razon_social: string; activo: boolean } | null;
      return c ? { id: c.id, despachoId: c.despacho_id, rfc: c.rfc, razonSocial: c.razon_social, activo: c.activo } : null;
    },

    async reservar(cliente, datos) {
      const { data, error } = await admin.from("correo_recibido").insert({
        cliente_id: cliente.id, mensaje_id: datos.mensajeId, remitente: datos.remitente,
        asunto: datos.asunto, destinatario: datos.destinatario,
      }).select("id").maybeSingle();
      if (data) return data.id as string;
      if (error?.code !== "23505") throw new Error(`No se pudo registrar el correo: ${error?.message}`);
      // Ya existe (reintento del servicio de correo). Solo se retoma si se quedó a medias hace rato.
      const limite = new Date(Date.now() - MINUTOS_PARA_RETOMAR * 60_000).toISOString();
      const { data: retomado } = await admin.from("correo_recibido")
        .update({ recibido_en: new Date().toISOString() })
        .eq("cliente_id", cliente.id).eq("mensaje_id", datos.mensajeId).eq("estado", "procesando").lt("recibido_en", limite)
        .select("id").maybeSingle();
      return (retomado?.id as string | undefined) ?? null;
    },

    // G3: el ZIP completo pasa por el revisor antes de abrirse; cada archivo que trae se revisa al guardarse.
    async revisarZip(cliente, nombre, bytes) {
      const revision = await revisarAntesDeGuardar(nombre, bytes);
      if (revision.ok) return null;
      await registrarRechazo(admin, {
        nombre, bytes, revision, origen: "correo", clienteId: cliente.id, despachoId: cliente.despachoId,
      });
      return revision.motivo;
    },

    guardar,

    async cerrar(registroId, estado, motivo, adjuntos) {
      const { error } = await admin.from("correo_recibido").update({
        estado, motivo,
        adjuntos: adjuntos.slice(0, 150).map((a) => ({ nombre: a.nombre.slice(0, 300), texto: a.texto.slice(0, 500), bien: a.bien })),
      }).eq("id", registroId);
      // Los archivos ya están guardados: no se pide un reintento por esto.
      if (error) console.error("Correo entrante: no se pudo cerrar el registro:", error.message);
    },

    // RF-47. Sin usuario: lo recibió el servidor. Lleva el despacho del cliente y, en el detalle, el remitente
    // (scripts 41 y 42: un registro sin usuario solo se admite con origen "enlace" o "correo").
    async bitacora(cliente, detalle) {
      const { error } = await admin.from("bitacora").insert({ accion: "subio", detalle, despacho_id: cliente.despachoId });
      if (error) throw new Error(`No se pudo registrar en la bitácora: ${error.message}`);
    },
  };
}

// ---------- Ficha del cliente ----------
export type CorreoRecibido = {
  id: string;
  remitente: string;
  asunto: string;
  estado: "procesando" | EstadoCorreo;
  motivo: string | null;
  adjuntos: ResultadoAdjunto[];
  recibidoEn: string;
};

export type CorreoDeCliente = {
  direccion: string | null; // null: aún no se genera, o falta configurar el dominio
  tieneAlias: boolean;
  dominioConfigurado: boolean;
  webhookActivo: boolean; // dominio y secreto configurados
  correos: CorreoRecibido[];
  error?: string; // por ejemplo, falta ejecutar el script 42
};

// ¿Quien está en sesión es administrador o contador, y el cliente es de su despacho? (RLS limita la consulta.)
// A un auxiliar nunca se le entrega la dirección, igual que el enlace de envío (G9).
export async function sesionDeDecisor(clienteId: string): Promise<SupabaseClient | null> {
  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: yo } = await supabase.from("usuario").select("rol").eq("id", user.id).maybeSingle();
  if (yo?.rol !== "administrador" && yo?.rol !== "contador") return null;
  const { data: propio } = await supabase.from("clientes").select("id").eq("id", clienteId).maybeSingle();
  return propio ? supabase : null;
}

// Dirección de correo del cliente y sus últimos correos. null si quien pregunta no puede verla.
export async function getCorreoCliente(clienteId: string): Promise<CorreoDeCliente | null> {
  const supabase = await sesionDeDecisor(clienteId);
  if (!supabase) return null;
  const buzon = buzonCorreo();
  const base = { dominioConfigurado: buzon !== null, webhookActivo: configCorreo() !== null };

  const { data: fila, error } = await supabaseAdmin()
    .from("correo_cliente").select("alias").eq("cliente_id", clienteId).maybeSingle();
  if (error) {
    console.error("Correo del cliente:", error.message);
    return { ...base, direccion: null, tieneAlias: false, correos: [], error: "No se pudo leer la dirección de correo. Debe avisarse a quien administra la instalación: falta actualizar la base de datos." };
  }
  // Los correos se leen con la sesión: RLS deja ver solo los de clientes del despacho, a administrador y contador.
  const { data: correos } = await supabase
    .from("correo_recibido").select("id, remitente, asunto, estado, motivo, adjuntos, recibido_en")
    .eq("cliente_id", clienteId).order("recibido_en", { ascending: false }).limit(10);
  return {
    ...base,
    direccion: fila && buzon ? direccionDeAlias(fila.alias, buzon) : null,
    tieneAlias: Boolean(fila),
    correos: (correos ?? []).map((c) => ({
      id: c.id, remitente: c.remitente, asunto: c.asunto, estado: c.estado, motivo: c.motivo,
      adjuntos: Array.isArray(c.adjuntos) ? (c.adjuntos as ResultadoAdjunto[]) : [], recibidoEn: c.recibido_en,
    })),
  };
}

// Genera (o reemplaza) la dirección del cliente. La anterior deja de recibir: un correo a ella se descarta.
export async function generarAliasDeCliente(clienteId: string): Promise<{ direccion?: string; error?: string }> {
  if (!(await sesionDeDecisor(clienteId))) return { error: "Solo el administrador o el contador pueden generar la dirección." };
  const buzon = buzonCorreo();
  if (!buzon) return { error: "Falta configurar el dominio del correo. Debe solicitarse a quien administra la instalación." };
  const alias = generarAlias();
  const { error } = await supabaseAdmin().from("correo_cliente").upsert(
    { cliente_id: clienteId, alias, creado_en: new Date().toISOString() },
    { onConflict: "cliente_id" },
  );
  if (error) {
    console.error("generarAliasDeCliente:", error.message);
    return { error: "No se pudo generar la dirección. Es necesario intentarlo de nuevo." };
  }
  return { direccion: direccionDeAlias(alias, buzon) };
}
