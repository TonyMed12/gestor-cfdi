import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Aviso } from "@/components/ui/Aviso";
import { MarcoPublico } from "@/components/ui/MarcoPublico";
import { buscarAcceso, MENSAJE_CLIENTE_INACTIVO, sesionValida, venció } from "@/lib/enlace";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { DesbloquearForm } from "./DesbloquearForm";
import { EnviarForm } from "./EnviarForm";

export const metadata: Metadata = {
  title: "Enviar facturas",
  robots: { index: false, follow: false },
};

// Página pública (sin cuenta). Sin token válido no se muestra nada; sin contraseña, solo el formulario de acceso.
export default async function EnviarPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{48}$/.test(token)) notFound();

  const acceso = await buscarAcceso(token);
  if (!acceso) notFound();

  const { data: cliente } = await supabaseAdmin()
    .from("clientes").select("razon_social").eq("id", acceso.cliente_id).maybeSingle();
  if (!cliente) notFound();

  // H2: si el cliente está desactivado, el enlace ya no recibe facturas (ni pide la contraseña).
  const recibe = acceso.cliente_activo && !venció(acceso);
  const cuerpo = !acceso.cliente_activo ? (
    <Aviso tono="aviso" titulo="No se pueden enviar facturas por aquí">
      <span>{MENSAJE_CLIENTE_INACTIVO}</span>
    </Aviso>
  ) : venció(acceso) ? (
    <Aviso tono="aviso" titulo="Este enlace venció">
      Por seguridad, los enlaces dejan de funcionar después de un tiempo. Pide uno nuevo a tu contador: te mandará
      otro enlace y otra contraseña.
    </Aviso>
  ) : (await sesionValida(token)) ? (
    <EnviarForm token={token} />
  ) : (
    <DesbloquearForm token={token} />
  );

  return (
    <MarcoPublico
      titulo="Envía tus facturas"
      descripcion={
        <>
          Para <strong className="font-semibold text-text">{cliente.razon_social}</strong>.
          {recibe && " Tu contador te dio este enlace para que le mandes tus facturas sin crear una cuenta."}
        </>
      }
      ancho="amplio"
      // L4: el cliente ve el aviso de privacidad antes de enviar sus archivos.
      notaPie="Tus archivos se usan solo para llevar tu contabilidad. Consulta el"
    >
      {cuerpo}
    </MarcoPublico>
  );
}
