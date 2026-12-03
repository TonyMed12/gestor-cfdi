"use server";

import { enviarAviso, MEDIOS_AVISO, type MedioAviso } from "@/lib/avisos";
import { getDatosAviso } from "@/lib/avisos-datos";
import { registrarAccion } from "@/lib/bitacora";
import { supabaseServidor } from "@/lib/supabase-servidor";

// I2: deja en la bitácora que se generó el aviso para el cliente y por qué medio se sacó (copiar, correo, WhatsApp).
// El aviso se vuelve a armar aquí, en el servidor: lo que se registra no depende de lo que mande el navegador.
// Hoy no hay proveedor de correo: enviarAviso devuelve los enlaces para mandarlo a mano y `enviado` queda en false.
// Para conectar un proveedor después, pásalo como tercer argumento de enviarAviso (src/lib/avisos.ts).
export async function registrarAviso(clienteId: string, medio: MedioAviso): Promise<{ ok: boolean; texto: string }> {
  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, texto: "La sesión venció. Es necesario iniciar sesión de nuevo." };
  const { data: yo } = await supabase.from("usuario").select("rol, activo").eq("id", user.id).maybeSingle();
  if (!yo?.activo || !["administrador", "contador"].includes(yo.rol)) {
    return { ok: false, texto: "Solo el administrador o el contador pueden avisar al cliente." };
  }
  if (!MEDIOS_AVISO.includes(medio) || !/^[0-9a-f-]{36}$/i.test(clienteId)) return { ok: false, texto: "Aviso no válido." };

  // RLS: solo si el cliente es de su despacho.
  const datos = await getDatosAviso(clienteId);
  if (!datos) return { ok: false, texto: "No se encontró el cliente." };
  if (!datos.aviso) return { ok: false, texto: "Este cliente no tiene faltantes ni archivos ilegibles: no hay nada que avisar." };

  const envio = await enviarAviso(datos.aviso, datos.cliente); // sin proveedor: envío manual, con el destinatario
  try {
    await registrarAccion(supabase, "aviso_cliente", {
      cliente_id: clienteId,
      medio: envio.enviado ? "proveedor" : medio,
      enviado_por_el_sistema: envio.enviado,
      faltantes: datos.aviso.faltantes,
      ilegibles: datos.aviso.ilegibles,
    });
  } catch (e) {
    console.error("registrarAviso:", e instanceof Error ? e.message : e);
    return { ok: false, texto: "El aviso está listo, pero no se pudo registrar en la bitácora. Debe avisarse a quien administra la instalación: falta actualizar la base de datos." };
  }
  return { ok: true, texto: "Quedó registrado en la bitácora que se generó el aviso." };
}
