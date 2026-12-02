"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Aviso } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { CampoTexto } from "@/components/ui/Campo";
import { CampoContrasena } from "@/components/ui/CampoContrasena";
import { supabase } from "@/lib/supabase";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  async function entrar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setCargando(true);
    const datos = new FormData(e.currentTarget);
    const { error } = await supabase.auth.signInWithPassword({
      email: String(datos.get("correo")),
      password: String(datos.get("contrasena")),
    });
    setCargando(false);
    if (error) {
      setError("Correo o contraseña incorrectos.");
      return;
    }
    // G2: si la cuenta ya tiene su app de códigos, sigue el segundo paso. Si se le exige y aún no la tiene, el proxy
    // la manda a darla de alta; el rol cliente va a su portal. En todos los casos decide src/proxy.ts.
    const { data: nivel } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    const faltaCodigo = nivel?.nextLevel === "aal2" && nivel.currentLevel !== "aal2";
    router.push(faltaCodigo ? "/verificacion" : "/dashboard");
    router.refresh();
  }

  return (
    <form onSubmit={entrar} className="flex flex-col gap-4">
      <CampoTexto
        id="correo"
        name="correo"
        type="email"
        etiqueta="Correo"
        required
        autoComplete="email"
        placeholder="correo@despacho.mx"
      />
      <CampoContrasena
        id="contrasena"
        name="contrasena"
        etiqueta="Contraseña"
        required
        autoComplete="current-password"
      />
      {error && (
        <Aviso tono="error" compacto titulo={error}>
          Revisa que estén bien escritos y vuelve a intentarlo.
        </Aviso>
      )}
      <Boton type="submit" tamano="lg" completo cargando={cargando} textoCargando="Entrando…">
        Entrar
      </Boton>
      <p className="m-0 text-small text-text-muted">
        Si tu cuenta usa verificación en dos pasos, en la siguiente pantalla se te pedirá el código de tu app.
      </p>
    </form>
  );
}
