"use server";

import { revalidatePath } from "next/cache";
import { anotarAccion } from "@/lib/bitacora";
import { supabaseServidor } from "@/lib/supabase-servidor";

// En ilike, % y _ son comodines: se escapan para comparar el nombre tal cual (sin importar mayúsculas).
const sinComodines = (texto: string) => texto.replace(/[\\%_]/g, (c) => `\\${c}`);

const mensajeGuardado = (codigo: string | undefined, otro: string) =>
  codigo === "CT001" ? "Ya existe una categoría con ese nombre."
    : codigo === "CT002" ? "Solo hay un nivel: la categoría elegida ya es subcategoría, o esta ya tiene subcategorías."
      : otro;

// Crear o editar una categoría del despacho. Sin id = crear; con id = editar.
// RLS deja crear y editar solo a administrador y contador (script 04); aquí se revisa lo mismo antes.
export async function guardarCategoria(datos: FormData): Promise<{ error?: string }> {
  const id = String(datos.get("id") ?? "");
  const nombre = String(datos.get("nombre") ?? "").trim();
  const deducible = datos.get("deducible") === "on";

  if (!nombre) return { error: "Falta el nombre." };
  if (nombre.length > 60) return { error: "El nombre no puede pasar de 60 caracteres." };

  // B-17: vacío = según la casilla (100 o 0). La columna solo se escribe si se captura o si ya tenía valor (script 63).
  const textoPorcentaje = String(datos.get("porcentaje") ?? "").trim().replace(",", ".").replace("%", "");
  const porcentaje = textoPorcentaje === "" ? null : Number(textoPorcentaje);
  if (porcentaje !== null && !(porcentaje >= 0 && porcentaje <= 100)) return { error: "El porcentaje deducible va de 0 a 100." };
  // La subcategoría solo se escribe si se elige o si ya tenía (script 68).
  const padre = String(datos.get("padre") ?? "");
  const extra = {
    ...(porcentaje !== null || datos.get("teniaPorcentaje") === "si" ? { porcentaje_deducible: porcentaje } : {}),
    ...(padre || datos.get("teniaPadre") === "si" ? { padre_id: padre || null } : {}),
  };

  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "La sesión venció. Es necesario iniciar sesión de nuevo." };

  const { data: yo } = await supabase
    .from("usuario")
    .select("despacho_id, rol")
    .eq("id", user.id)
    .maybeSingle();
  if (!yo || !["administrador", "contador"].includes(yo.rol)) {
    return { error: "Solo el administrador o el contador pueden cambiar categorías." };
  }

  // Se revisa el nombre antes de guardar (la base también lo revisa desde el script 26). Una categoría del despacho la
  // ven todos los clientes, así que no puede llamarse igual que otra del despacho ni que una propia de algún cliente (H3).
  const { data: repetidas } = await supabase
    .from("categoria")
    .select("id, cliente_id")
    .eq("despacho_id", yo.despacho_id)
    .ilike("nombre", sinComodines(nombre))
    .neq("id", id || "00000000-0000-0000-0000-000000000000")
    .limit(1);
  if (repetidas && repetidas.length > 0) {
    return {
      error: repetidas[0].cliente_id
        ? "Un cliente ya tiene una categoría propia con ese nombre. Se necesita otro nombre."
        : "Ya existe una categoría con ese nombre.",
    };
  }

  if (id) {
    const { data, error } = await supabase
      .from("categoria")
      .update({ nombre, deducible_default: deducible, ...extra })
      .eq("id", id)
      .is("cliente_id", null)
      .select("id");
    if (error) return { error: mensajeGuardado(error.code, "No se pudo guardar la categoría.") };
    if (data.length === 0) return { error: "No se encontró la categoría." };
  } else {
    const { error } = await supabase
      .from("categoria")
      .insert({ despacho_id: yo.despacho_id, nombre, deducible_default: deducible, ...extra });
    if (error) return { error: mensajeGuardado(error.code, "No se pudo crear la categoría.") };
  }

  await anotarAccion(supabase, "cambio_categoria", { nombre, cambio: id ? "editada" : "creada" });
  revalidatePath("/categorias");
  return {};
}

// ---------- T16 (RF-29): editar cualquier categoría (del despacho o de un cliente) y borrarla ----------

async function sesionDeDecisor() {
  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "La sesión venció. Es necesario iniciar sesión de nuevo." } as const;
  const { data: yo } = await supabase.from("usuario").select("rol").eq("id", user.id).maybeSingle();
  if (!yo || !["administrador", "contador"].includes(yo.rol)) {
    return { error: "Solo el administrador o el contador pueden cambiar categorías." } as const;
  }
  return { supabase };
}

const MENSAJES_BORRADO: Record<string, string> = {
  CA001: "Solo el administrador o el contador pueden cambiar categorías.",
  CA002: "No se encontró la categoría.",
  CA003: "No se puede borrar: la usan facturas aprobadas o de meses cerrados, y esas no se cambian.",
  CA004: "La categoría está en uso: falta elegir a cuál pasa lo que la usa.",
  CA005: "Esa categoría no sirve como destino.",
};
const mensajeBorrado = (codigo?: string) =>
  MENSAJES_BORRADO[codigo ?? ""] ?? "No se pudo completar. Si es la primera vez que se usa, debe avisarse a quien administra la instalación.";

export async function editarCategoria(id: string, datos: FormData): Promise<{ error?: string }> {
  const sesion = await sesionDeDecisor();
  if ("error" in sesion) return { error: sesion.error };
  const nombre = String(datos.get("nombre") ?? "").trim();
  if (!nombre || nombre.length > 60) return { error: "El nombre es obligatorio (máximo 60 caracteres)." };
  // RLS limita a las categorías del despacho y de clientes asignados; la base rechaza nombres repetidos (CT001).
  const { data, error } = await sesion.supabase
    .from("categoria").update({ nombre, deducible_default: datos.get("deducible") === "on" })
    .eq("id", id).select("id");
  if (error) return { error: error.code === "CT001" ? "Ya existe una categoría con ese nombre." : "No se pudo guardar la categoría." };
  if (data.length === 0) return { error: "No se encontró la categoría." };
  await anotarAccion(sesion.supabase, "cambio_categoria", { nombre, cambio: "editada" });
  revalidatePath("/categorias");
  return {};
}

export type UsoCategoria = { pendientes: number; fijas: number; claves: number; reglas: number };

export async function consultarUsoCategoria(id: string): Promise<{ uso?: UsoCategoria; error?: string }> {
  const sesion = await sesionDeDecisor();
  if ("error" in sesion) return { error: sesion.error };
  const { data, error } = await sesion.supabase.rpc("uso_categoria", { p_id: id });
  return error ? { error: mensajeBorrado(error.code) } : { uso: data as UsoCategoria };
}

export async function eliminarCategoria(id: string, destinoId?: string): Promise<{ error?: string }> {
  const sesion = await sesionDeDecisor();
  if ("error" in sesion) return { error: sesion.error };
  const { data: categoria } = await sesion.supabase.from("categoria").select("nombre, cliente_id").eq("id", id).maybeSingle();
  if (!categoria) return { error: "No se encontró la categoría." };
  const { error } = await sesion.supabase.rpc("eliminar_categoria", { p_id: id, p_destino: destinoId || null });
  if (error) return { error: mensajeBorrado(error.code) };
  await anotarAccion(sesion.supabase, "cambio_categoria", {
    nombre: categoria.nombre, cambio: "borrada", ...(categoria.cliente_id ? { cliente_id: categoria.cliente_id } : {}),
  });
  revalidatePath("/categorias");
  revalidatePath("/bandeja");
  return {};
}
