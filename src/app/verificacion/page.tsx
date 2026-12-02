import { redirect } from "next/navigation";
import { MarcoPublico } from "@/components/ui/MarcoPublico";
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
    <MarcoPublico
      titulo="Verificación en dos pasos"
      descripcion={user.email ? <>Cuenta: <span className="break-all text-text">{user.email}</span></> : undefined}
      ancho="medio"
      centrado
    >
      <VerificacionForm obligatorio={obligatorio} />
    </MarcoPublico>
  );
}
