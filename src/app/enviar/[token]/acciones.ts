"use server";

import { headers } from "next/headers";
import {
  abrirSesion, bloqueoDeIp, buscarAcceso, huellaIp, registrarFalloDeIp, reiniciarIntentos, reservarIntento,
} from "@/lib/enlace";
import { desbloquear } from "@/lib/enlace-reglas";
import { ipDeLaPeticion } from "@/lib/limite-ip";

// El cliente escribe la contraseña temporal. Si acierta, recibe una sesión de unas horas.
// Las reglas (5 intentos por enlace, 15 minutos de bloqueo, límite por conexión de G6) están en
// src/lib/enlace-reglas.ts (desbloquear) y se prueban en pruebas/enlace-cliente.test.mjs (J1).
// Aquí solo se conectan con la base, las cookies y la dirección de quien pide.
export async function desbloquearEnlace(token: string, contrasena: string): Promise<{ error?: string }> {
  const ip = huellaIp(ipDeLaPeticion(await headers()));
  return desbloquear(
    {
      ahora: () => Date.now(),
      bloqueoIp: () => bloqueoDeIp(ip),
      registrarFalloIp: () => registrarFalloDeIp(ip),
      buscar: buscarAcceso,
      reservar: reservarIntento,
      reiniciar: reiniciarIntentos,
      abrirSesion,
    },
    String(token ?? ""),
    String(contrasena ?? ""),
  );
}
