// Aviso al cliente (I2): junta los faltantes (I1) y los archivos ilegibles de un cliente y redacta el aviso.
// La redacción está en src/lib/avisos.ts (sin dependencias, probada). Se lee con la sesión de la persona (RLS).
import { ilegibleParaCliente, redactarAviso, type Aviso, type FilaArchivoAviso, type Ilegible } from "./avisos";
import type { Faltante } from "./faltantes";
import { getFaltantes } from "./faltantes-datos";
import { supabaseServidor } from "./supabase-servidor";

export type DatosAviso = {
  cliente: { id: string; razonSocial: string; correo: string | null; telefono: string | null };
  despacho: string;
  faltantes: Faltante[];
  fallos: string[]; // detectores de faltantes que no se pudieron consultar
  ilegibles: Ilegible[];
  aviso: Aviso | null; // null: no hay nada que pedirle al cliente
};

// undefined si el cliente no existe o no es del despacho de quien pregunta.
export async function getDatosAviso(clienteId: string): Promise<DatosAviso | undefined> {
  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return undefined;
  const [{ data: cliente }, { data: yo }] = await Promise.all([
    supabase.from("clientes").select("id, razon_social").eq("id", clienteId).maybeSingle(),
    supabase.from("usuario").select("despacho(nombre)").eq("id", user.id).maybeSingle(),
  ]);
  if (!cliente) return undefined;
  const despacho = (yo?.despacho as unknown as { nombre: string } | null)?.nombre ?? "";

  const [{ faltantes, fallos }, { data: archivos, error }] = await Promise.all([
    getFaltantes(clienteId),
    supabase
      .from("archivo").select("id, tipo, estado, motivo_error, ruta_original, recibido_en, factura(id)")
      .eq("cliente_id", clienteId).in("estado", ["error", "por_revisar"]).order("recibido_en").limit(1000),
  ]);
  if (error) throw new Error(`No se pudieron leer los archivos del cliente: ${error.message}`);
  const ilegibles = ((archivos ?? []) as unknown as (Omit<FilaArchivoAviso, "tieneFactura"> & { factura: unknown })[]).flatMap((a) => {
    const tieneFactura = Array.isArray(a.factura) ? a.factura.length > 0 : Boolean(a.factura);
    const ilegible = ilegibleParaCliente({ ...a, tieneFactura });
    return ilegible ? [ilegible] : [];
  });

  // T8: aparte, para que una base sin el script 47 siga armando el aviso.
  const { data: contacto } = await supabase.from("clientes").select("correo, telefono").eq("id", clienteId).maybeSingle();

  return {
    cliente: { id: cliente.id, razonSocial: cliente.razon_social, correo: contacto?.correo ?? null, telefono: contacto?.telefono ?? null },
    despacho,
    faltantes,
    fallos,
    ilegibles,
    aviso: redactarAviso({ despacho, cliente: cliente.razon_social, faltantes, ilegibles }),
  };
}
