"use server";

import { revalidatePath } from "next/cache";
import { generarAliasDeCliente, sesionDeDecisor } from "@/lib/correo-servidor";

// J2: genera (o reemplaza) la dirección de correo del cliente. Solo administrador y contador de su despacho
// (se comprueba en src/lib/correo-servidor.ts). La dirección anterior deja de recibir.
export async function generarDireccionCorreo(clienteId: string): Promise<{ direccion?: string; error?: string }> {
  if (typeof clienteId !== "string" || !/^[0-9a-f-]{36}$/i.test(clienteId)) return { error: "No se encontró el cliente." };
  // G7: el rol se revisa al inicio (administrador o contador, y el cliente es de su despacho).
  if (!(await sesionDeDecisor(clienteId))) return { error: "Solo el administrador o el contador pueden generar la dirección." };
  const resultado = await generarAliasDeCliente(clienteId);
  if (!resultado.error) revalidatePath(`/clientes/${clienteId}`);
  return resultado;
}
