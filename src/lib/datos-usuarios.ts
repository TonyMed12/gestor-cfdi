// Lecturas de la pantalla Usuarios y del portal (G2, G3, G8, H1). Todo con la sesión de la persona: RLS decide.
import { supabaseServidor } from "@/lib/supabase-servidor";
import { estadoPortal, type ArchivoPortal } from "@/lib/portal";

export type UsuarioAcceso = {
  id: string;
  nombre: string;
  correo: string;
  rol: string;
  activo: boolean;
  exigirDosPasos: boolean; // G2
  clientePortal: string | null; // G8: razón social del cliente al que pertenece (rol cliente)
  clientesAsignados: number; // H1 (contador y auxiliar)
};

export type ClienteOpcion = { id: string; razonSocial: string; rfc: string; activo: boolean };

// Clientes del despacho, para asignar. Solo el administrador los ve todos (H1).
export async function getClientesParaAsignar(): Promise<ClienteOpcion[]> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("clientes").select("id, razon_social, rfc, activo").order("razon_social");
  if (error) throw new Error(`No se pudieron leer los clientes: ${error.message}`);
  return data.map((c) => ({ id: c.id, razonSocial: c.razon_social, rfc: c.rfc, activo: c.activo }));
}

// Usuarios del despacho con lo que el administrador decide de su acceso.
// Si la base aún no tiene los scripts 33 a 35, se muestran sin esos datos en lugar de fallar.
export async function getUsuariosAcceso(): Promise<UsuarioAcceso[]> {
  const supabase = await supabaseServidor();
  const completa = await supabase
    .from("usuario").select("id, nombre, correo, rol, activo, exigir_dos_pasos, cliente_id").order("nombre");
  let filas = completa.data as
    | { id: string; nombre: string; correo: string; rol: string; activo: boolean; exigir_dos_pasos?: boolean; cliente_id?: string | null }[]
    | null;
  if (completa.error) {
    const basica = await supabase.from("usuario").select("id, nombre, correo, rol, activo").order("nombre");
    if (basica.error) throw new Error(`No se pudieron leer los usuarios: ${basica.error.message}`);
    filas = basica.data;
  }
  const [{ data: asignaciones }, { data: clientes }] = await Promise.all([
    supabase.from("usuario_cliente").select("usuario_id"),
    supabase.from("clientes").select("id, razon_social"),
  ]);
  const cuenta = new Map<string, number>();
  for (const a of asignaciones ?? []) cuenta.set(a.usuario_id, (cuenta.get(a.usuario_id) ?? 0) + 1);
  const razon = new Map((clientes ?? []).map((c) => [c.id as string, c.razon_social as string]));
  return (filas ?? []).map((u) => ({
    id: u.id, nombre: u.nombre, correo: u.correo, rol: u.rol, activo: u.activo,
    exigirDosPasos: u.exigir_dos_pasos === true,
    clientePortal: u.cliente_id ? razon.get(u.cliente_id) ?? "Cliente eliminado" : null,
    clientesAsignados: cuenta.get(u.id) ?? 0,
  }));
}

// Clientes que atiende una persona (H1). RLS: el administrador lee las de su despacho.
export async function getClientesDeUsuario(usuarioId: string): Promise<string[]> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.from("usuario_cliente").select("cliente_id").eq("usuario_id", usuarioId);
  if (error) throw new Error(`No se pudieron leer las asignaciones: ${error.message}`);
  return data.map((a) => a.cliente_id);
}

export type ArchivoRechazado = {
  id: string; fecha: string; origen: string; nombre: string; tamano: number; motivo: string; cliente: string | null; persona: string | null;
};

// Archivos rechazados por la revisión de seguridad (G3). RLS: solo el administrador, los de su despacho.
export async function getArchivosRechazados(limite = 200): Promise<ArchivoRechazado[]> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("archivo_rechazado")
    .select("id, creado_en, origen, nombre, tamano, motivo, clientes(razon_social), usuario(nombre)")
    .order("creado_en", { ascending: false }).limit(limite);
  if (error) throw new Error(`No se pudieron leer los archivos rechazados: ${error.message}`);
  return data.map((f) => ({
    id: f.id, fecha: f.creado_en, origen: f.origen, nombre: f.nombre, tamano: Number(f.tamano), motivo: f.motivo,
    cliente: (f.clientes as unknown as { razon_social: string } | null)?.razon_social ?? null,
    persona: (f.usuario as unknown as { nombre: string } | null)?.nombre ?? null,
  }));
}

// ---------- Portal del cliente (G8) ----------
export type ClientePortal = { id: string; razonSocial: string; rfc: string; activo: boolean };

// Cliente de la persona en sesión, si tiene rol cliente. Lo responde la base (portal_cliente, script 35).
export async function getClientePortal(): Promise<ClientePortal | null> {
  const supabase = await supabaseServidor();
  const { data } = await supabase.rpc("portal_cliente");
  const c = (data as { id: string; razon_social: string; rfc: string; activo: boolean }[] | null)?.[0];
  return c ? { id: c.id, razonSocial: c.razon_social, rfc: c.rfc, activo: c.activo } : null;
}

// Sus archivos, solo con lo que el portal muestra (portal_archivos, script 35).
export async function getArchivosPortal(): Promise<ArchivoPortal[]> {
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.rpc("portal_archivos");
  if (error) throw new Error(`No se pudieron leer tus archivos: ${error.message}`);
  return (data as { id: string; nombre: string; tipo: string; estado: string; motivo: string | null; recibido_en: string }[]).map((a) => ({
    id: a.id, nombre: a.nombre, tipo: a.tipo, estado: estadoPortal(a.estado), motivo: a.motivo, recibido: a.recibido_en,
  }));
}

// ¿A la persona en sesión se le exige la verificación en dos pasos? (G2)
export async function getExigeDosPasos(): Promise<boolean> {
  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return false;
  const { data } = await supabase.from("usuario").select("exigir_dos_pasos").eq("id", user.id).maybeSingle();
  return data?.exigir_dos_pasos === true;
}
