// L1 / L3. Endpoint de salud: GET /api/salud. Es público (sin sesión) para que un monitor externo lo consulte.
// Responde 200 si la aplicación y la base contestan, 503 si no. No expone datos: solo "ok" o "falla" y tiempos.
//
// La base se comprueba con la clave pública (la misma del navegador) leyendo, sin traer filas, un catálogo del SAT.
// Sin sesión, RLS no deja ver ninguna fila; lo que importa es que la base conteste sin error.
// No usa la clave de servicio a propósito: este endpoint no necesita saltarse RLS.
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic"; // nunca en caché: cada consulta comprueba el estado real
export const runtime = "nodejs";

const LIMITE_MS = 5000;
const SIN_CACHE = { "Cache-Control": "no-store, max-age=0" };

type Salud = { estado: "ok" | "falla"; base: "ok" | "falla"; ms: number; hora: string };

async function baseResponde(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !clave) return false;
  try {
    const supabase = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await supabase
      .from("cat_uso_cfdi")
      .select("clave", { head: true })
      .limit(1)
      .abortSignal(AbortSignal.timeout(LIMITE_MS));
    if (error) console.error("salud: la base no respondió:", error.message.slice(0, 200));
    return !error;
  } catch (error) {
    console.error("salud: la base no respondió:", error instanceof Error ? error.message.slice(0, 200) : error);
    return false;
  }
}

export async function GET() {
  const inicio = Date.now();
  const base = await baseResponde();
  const cuerpo: Salud = {
    estado: base ? "ok" : "falla",
    base: base ? "ok" : "falla",
    ms: Date.now() - inicio,
    hora: new Date().toISOString(),
  };
  return Response.json(cuerpo, { status: base ? 200 : 503, headers: SIN_CACHE });
}

// Los monitores suelen usar HEAD: mismo resultado, sin cuerpo.
export async function HEAD() {
  const base = await baseResponde();
  return new Response(null, { status: base ? 200 : 503, headers: SIN_CACHE });
}
