import { createBrowserClient } from "@supabase/ssr";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error("Falta configurar la conexión con la base de datos. Debe avisarse a quien administra la instalación.");
}

// La sesión se guarda en cookies para que el servidor también pueda leerla.
export const supabase = createBrowserClient(url, anonKey);
