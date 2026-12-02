import { redirect } from "next/navigation";
import { Logo } from "@/components/Logo";
import { NOMBRE_APP } from "@/lib/config";
import { getExigeDosPasos } from "@/lib/datos-usuarios";
import { supabaseServidor } from "@/lib/supabase-servidor";
import { VerificacionForm } from "./VerificacionForm";

export const metadata = { title: `Verificación en dos pasos · ${NOMBRE_APP}` };

// Verificación en dos pasos (G2, RNF-09). Aquí llega quien inició sesión y le falta el segundo paso (lo manda
// src/proxy.ts), y cualquiera que quiera activar o revisar el suyo. Sin sesión no hay nada que verificar.
export default async function VerificacionPage() {
  const supabase = await supabaseServidor();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const obligatorio = await getExigeDosPasos();

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-5 py-12">
      <div className="flex w-full max-w-[520px] flex-col gap-6 rounded-2xl border border-border bg-surface p-8 md:p-10">
        <div className="flex items-center gap-3">
          <Logo size={32} />
          <span className="text-lg font-bold tracking-tight">{NOMBRE_APP}</span>
        </div>
        <VerificacionForm obligatorio={obligatorio} correo={user.email ?? ""} />
      </div>
    </div>
  );
}
