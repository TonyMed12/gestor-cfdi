import "server-only"; // falla la compilación si algún componente de cliente lo importa
import { createClient } from "@supabase/supabase-js";

// Cliente con la clave de servicio: salta RLS. Usar solo en acciones de servidor.
export function supabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Falta configurar la conexión con la base de datos. Debe avisarse a quien administra la instalación.");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
