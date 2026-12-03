"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { anotarAccion, registrarAccion } from "@/lib/bitacora";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { supabaseServidor } from "@/lib/supabase-servidor";
import { contrasenaTemporal, motivoNoCambiarRol } from "@/lib/usuarios";

// "cliente" (G8): cuenta del portal, ligada a un solo cliente del despacho.
const ROLES = ["administrador", "contador", "auxiliar", "cliente"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// El permiso se comprueba en el servidor; el navegador no es de fiar.
// Si al administrador se le exige la verificación en dos pasos y su sesión no la pasó, la base no le reconoce el rol
// (script 34) y las escrituras de abajo fallan por RLS.
async function administradorActual() {
  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "La sesión venció. Es necesario iniciar sesión de nuevo." };
  const { data: yo } = await supabase
    .from("usuario")
    .select("rol, activo, despacho_id")
    .eq("id", user.id)
    .maybeSingle();
  if (!yo?.activo || yo.rol !== "administrador") {
    return { error: "No hay permiso para administrar usuarios." };
  }
  return { supabase, user, despachoId: yo.despacho_id as string };
}

export async function crearUsuario(datos: FormData): Promise<{ error?: string }> {
  const nombre = String(datos.get("nombre") ?? "").trim();
  const correo = String(datos.get("correo") ?? "").trim().toLowerCase();
  const rol = String(datos.get("rol") ?? "");
  const contrasena = String(datos.get("contrasena") ?? "");
  const clienteId = String(datos.get("cliente") ?? "");
  const exigirDosPasos = datos.get("dos_pasos") === "on"; // G2

  if (!nombre || !/^\S+@\S+\.\S+$/.test(correo)) {
    return { error: "Se requieren un nombre y un correo válido." };
  }
  if (!ROLES.includes(rol)) return { error: "Debe elegirse un rol." };
  if (contrasena.length < 8) {
    return { error: "La contraseña temporal debe tener al menos 8 caracteres." };
  }
  if (rol === "cliente" && !UUID.test(clienteId)) {
    return { error: "Debe elegirse a qué cliente pertenece esta cuenta del portal." };
  }

  const sesion = await administradorActual();
  if ("error" in sesion) return { error: sesion.error };

  if (rol === "cliente") {
    // RLS: solo si el cliente es de este despacho (la base lo vuelve a revisar, script 35).
    const { data: cliente } = await sesion.supabase.from("clientes").select("id").eq("id", clienteId).maybeSingle();
    if (!cliente) return { error: "No se encontró el cliente." };
  }

  const admin = supabaseAdmin();
  const { data: creado, error: errorCuenta } = await admin.auth.admin.createUser({
    email: correo,
    password: contrasena,
    email_confirm: true,
  });
  if (errorCuenta || !creado.user) {
    return {
      error:
        errorCuenta?.code === "email_exists"
          ? "Ya existe una cuenta con ese correo."
          : "No se pudo crear la cuenta.",
    };
  }

  // La fila se inserta con la sesión del administrador, así que también pasa por RLS.
  const { error: errorFila } = await sesion.supabase.from("usuario").insert({
    id: creado.user.id,
    despacho_id: sesion.despachoId,
    nombre,
    correo,
    rol,
    exigir_dos_pasos: exigirDosPasos,
    ...(rol === "cliente" ? { cliente_id: clienteId } : {}),
  });
  if (errorFila) {
    await admin.auth.admin.deleteUser(creado.user.id); // no deja cuentas sin fila en usuario
    return { error: "No se pudo guardar el usuario." };
  }
  await anotarAccion(sesion.supabase, "creo_usuario", { nombre, cambio: `rol ${rol}` });

  revalidatePath("/usuarios");
  return {};
}

export async function cambiarEstadoUsuario(
  id: string,
  activo: boolean,
): Promise<{ error?: string }> {
  const sesion = await administradorActual();
  if ("error" in sesion) return { error: sesion.error };
  if (id === sesion.user.id) {
    return { error: "No es posible desactivar la cuenta propia." };
  }

  // RLS limita el cambio a usuarios del mismo despacho: si no es de este despacho, no actualiza nada.
  const { data, error } = await sesion.supabase
    .from("usuario")
    .update({ activo })
    .eq("id", id)
    .select("id");
  if (error || data.length === 0) return { error: "No se pudo actualizar el usuario." };

  // Además de la fila, se bloquea la cuenta para que no pueda iniciar sesión.
  const { error: errorCuenta } = await supabaseAdmin().auth.admin.updateUserById(id, {
    ban_duration: activo ? "none" : "876000h",
  });
  if (errorCuenta) {
    await sesion.supabase.from("usuario").update({ activo: !activo }).eq("id", id);
    return { error: "No se pudo cambiar el acceso de la cuenta." };
  }

  revalidatePath("/usuarios");
  return {};
}

// G2: el administrador exige (o deja de exigir) la verificación en dos pasos a una persona. Si se le exige y aún no
// tiene su app de códigos, en su siguiente pantalla se le pide darla de alta.
export async function exigirDosPasos(id: string, exigir: boolean): Promise<{ error?: string }> {
  const sesion = await administradorActual();
  if ("error" in sesion) return { error: sesion.error };
  if (!UUID.test(id)) return { error: "No se encontró el usuario." };
  // RLS: solo usuarios de su despacho.
  const { data: persona } = await sesion.supabase
    .from("usuario").select("nombre").eq("id", id).eq("despacho_id", sesion.despachoId).maybeSingle();
  if (!persona) return { error: "No se encontró el usuario." };
  // O-06: se anota antes; si la bitácora no la acepta, no se cambia nada.
  try {
    await registrarAccion(sesion.supabase, "cambio_dos_pasos", { usuario_id: id, nombre: persona.nombre, exigir: exigir === true });
  } catch {
    return { error: "No se pudo anotar en la bitácora, así que no se cambió la verificación en dos pasos." };
  }
  const { data, error } = await sesion.supabase
    .from("usuario").update({ exigir_dos_pasos: exigir === true }).eq("id", id).select("id");
  if (error || data.length === 0) return { error: "No se pudo actualizar el usuario. En la bitácora quedó el intento." };
  revalidatePath("/usuarios");
  return {};
}

// G2: quita el segundo factor de una persona (perdió o cambió su teléfono). Si se le exige, al entrar tendrá que dar
// de alta uno nuevo. No cambia su contraseña.
export async function restablecerDosPasos(id: string): Promise<{ error?: string }> {
  const sesion = await administradorActual();
  if ("error" in sesion) return { error: sesion.error };
  if (!UUID.test(id)) return { error: "No se encontró el usuario." };
  // Con la sesión (RLS): la persona debe ser de este despacho antes de tocar su cuenta con la clave de servicio.
  const { data: persona } = await sesion.supabase
    .from("usuario").select("nombre").eq("id", id).eq("despacho_id", sesion.despachoId).maybeSingle();
  if (!persona) return { error: "No se encontró el usuario." };
  // O-06: se anota antes; si la bitácora no la acepta, no se quita nada.
  try {
    await registrarAccion(sesion.supabase, "quito_app_codigos", { usuario_id: id, nombre: persona.nombre });
  } catch {
    return { error: "No se pudo anotar en la bitácora, así que no se quitó la app de códigos." };
  }

  const admin = supabaseAdmin();
  const { data: factores, error } = await admin.auth.admin.mfa.listFactors({ userId: id });
  if (error) return { error: "No se pudo consultar la verificación en dos pasos de la cuenta." };
  for (const factor of factores?.factors ?? []) {
    const { error: errorBorrar } = await admin.auth.admin.mfa.deleteFactor({ id: factor.id, userId: id });
    if (errorBorrar) return { error: "No se pudo restablecer la verificación en dos pasos." };
  }
  revalidatePath("/usuarios");
  return {};
}

// H1: deja a la persona (contador o auxiliar) exactamente con estos clientes. Todo con la sesión del administrador:
// RLS solo le deja asignar personas y clientes de su despacho, y la base rechaza otros roles (script 33).
export async function guardarClientesDeUsuario(usuarioId: string, clienteIds: string[]): Promise<{ error?: string }> {
  const sesion = await administradorActual();
  if ("error" in sesion) return { error: sesion.error };
  if (!UUID.test(usuarioId) || !Array.isArray(clienteIds) || clienteIds.some((c) => !UUID.test(c))) {
    return { error: "La lista de clientes no es válida." };
  }
  const { data: persona } = await sesion.supabase.from("usuario").select("rol").eq("id", usuarioId).maybeSingle();
  if (!persona) return { error: "No se encontró el usuario." };
  if (persona.rol !== "contador" && persona.rol !== "auxiliar") {
    return { error: "Solo se asignan clientes a contadores y auxiliares. El administrador ya ve a todos." };
  }

  const pedidos = [...new Set(clienteIds)];
  const { data: actuales, error } = await sesion.supabase
    .from("usuario_cliente").select("cliente_id").eq("usuario_id", usuarioId);
  if (error) return { error: "No se pudieron leer las asignaciones." };
  const tenia = new Set(actuales.map((a) => a.cliente_id as string));
  const agregar = pedidos.filter((c) => !tenia.has(c));
  const quitar = [...tenia].filter((c) => !pedidos.includes(c));

  if (agregar.length > 0) {
    const { error: errorAgregar } = await sesion.supabase
      .from("usuario_cliente").insert(agregar.map((cliente_id) => ({ usuario_id: usuarioId, cliente_id })));
    if (errorAgregar) return { error: "No se pudieron asignar los clientes." };
  }
  if (quitar.length > 0) {
    const { error: errorQuitar } = await sesion.supabase
      .from("usuario_cliente").delete().eq("usuario_id", usuarioId).in("cliente_id", quitar);
    if (errorQuitar) return { error: "No se pudieron quitar los clientes." };
  }

  revalidatePath("/usuarios");
  revalidatePath(`/usuarios/${usuarioId}/clientes`);
  return {};
}

// T3 (RF-45): contraseña temporal nueva. Se devuelve una sola vez para mostrarla en pantalla; no se guarda ni se
// registra. La propia no se restablece aquí: es para personas que no pueden entrar.
export async function restablecerContrasena(id: string): Promise<{ error?: string; contrasena?: string; aviso?: string }> {
  const sesion = await administradorActual();
  if ("error" in sesion) return { error: sesion.error };
  if (!UUID.test(id)) return { error: "No se encontró el usuario." };
  if (id === sesion.user.id) return { error: "Esta opción es para otras personas del despacho." };
  // Con la sesión (RLS): la persona debe ser de este despacho antes de tocar su cuenta con la clave de servicio.
  const { data: persona } = await sesion.supabase
    .from("usuario").select("nombre").eq("id", id).eq("despacho_id", sesion.despachoId).maybeSingle();
  if (!persona) return { error: "No se encontró el usuario." };

  // La acción se anota antes: si la bitácora no la acepta, no se cambia nada.
  try {
    await registrarAccion(sesion.supabase, "restablecio_contrasena", { usuario_id: id, nombre: persona.nombre });
  } catch {
    return { error: "No se pudo anotar en la bitácora, así que no se cambió la contraseña. Debe avisarse a quien administra el sistema." };
  }
  const contrasena = contrasenaTemporal(randomInt);
  const { error } = await supabaseAdmin().auth.admin.updateUserById(id, { password: contrasena });
  if (error) return { error: "No se pudo cambiar la contraseña. En la bitácora quedó el intento." };
  return { contrasena };
}

// T3 (RF-46): cambia el rol de una persona del despacho.
export async function cambiarRolUsuario(id: string, rol: string, clienteId = ""): Promise<{ error?: string }> {
  const sesion = await administradorActual();
  if ("error" in sesion) return { error: sesion.error };
  if (!UUID.test(id) || (rol === "cliente" && clienteId !== "" && !UUID.test(clienteId))) {
    return { error: "Los datos no son válidos." };
  }
  const { data: persona } = await sesion.supabase
    .from("usuario").select("nombre, rol, activo").eq("id", id).eq("despacho_id", sesion.despachoId).maybeSingle();
  if (!persona) return { error: "No se encontró el usuario." };
  const { count } = await sesion.supabase
    .from("usuario").select("id", { count: "exact", head: true })
    .eq("despacho_id", sesion.despachoId).eq("rol", "administrador").eq("activo", true).neq("id", id);
  const motivo = motivoNoCambiarRol({
    esYo: id === sesion.user.id, rolActual: persona.rol, activo: persona.activo, rolNuevo: rol, clienteId,
    otrosAdministradoresActivos: count ?? 0,
  });
  if (motivo) return { error: motivo };
  if (rol === "cliente") {
    const { data: cliente } = await sesion.supabase.from("clientes").select("id").eq("id", clienteId).maybeSingle();
    if (!cliente) return { error: "No se encontró el cliente." };
  }

  try {
    await registrarAccion(sesion.supabase, "cambio_rol", {
      usuario_id: id, nombre: persona.nombre, rol_anterior: persona.rol, rol_nuevo: rol,
      ...(rol === "cliente" ? { cliente_id: clienteId } : {}),
    });
  } catch {
    return { error: "No se pudo anotar en la bitácora, así que no se cambió el rol. Debe avisarse a quien administra el sistema." };
  }
  const { data, error } = await sesion.supabase
    .from("usuario").update({ rol, cliente_id: rol === "cliente" ? clienteId : null }).eq("id", id).select("id");
  if (error || data.length === 0) return { error: "No se pudo cambiar el rol. En la bitácora quedó el intento." };
  // Solo contadores y auxiliares tienen clientes asignados (script 33).
  if (rol !== "contador" && rol !== "auxiliar") {
    const { error: errorQuitar } = await sesion.supabase.from("usuario_cliente").delete().eq("usuario_id", id);
    if (errorQuitar) return { error: "El rol cambió, pero no se pudieron quitar sus clientes asignados." };
  }

  revalidatePath("/usuarios");
  revalidatePath(`/usuarios/${id}/clientes`);
  return {};
}
