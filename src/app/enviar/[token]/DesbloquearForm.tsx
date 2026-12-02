"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconoFlechaDerecha } from "@/components/Iconos";
import { Aviso } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { CampoContrasena } from "@/components/ui/CampoContrasena";
import { IndicadorPasos } from "@/components/ui/Pasos";
import { desbloquearEnlace } from "./acciones";
import { PASOS_ENVIO } from "./pasos";

export function DesbloquearForm({ token }: { token: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const contrasena = String(new FormData(e.currentTarget).get("contrasena") ?? "");
    setError("");
    setEnviando(true);
    const resultado = await desbloquearEnlace(token, contrasena);
    setEnviando(false);
    if (resultado.error) return setError(resultado.error);
    router.refresh();
  }

  return (
    <section aria-label="Escribir la contraseña" className="flex flex-col rounded-card border border-border bg-surface shadow-card">
      <div className="border-b border-border px-5 py-4">
        <IndicadorPasos pasos={PASOS_ENVIO} actual={0} etiqueta="Pasos para enviar tus facturas" />
      </div>
      <form onSubmit={enviar} className="flex flex-col gap-4 p-5">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-subtitle font-semibold">Paso 1 de {PASOS_ENVIO.length}: escribe la contraseña</h2>
          <p className="m-0 text-sm text-text-muted">
            Es la contraseña que te dio tu contador junto con este enlace. Después podrás elegir tus archivos.
          </p>
        </div>
        <CampoContrasena
          id="contrasena"
          name="contrasena"
          etiqueta="Contraseña"
          ayuda="Escríbela tal como te la dieron. No importa si usas mayúsculas o minúsculas."
          required
          maxLength={20}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          className="font-mono text-subtitle tracking-widest uppercase"
        />
        {error && (
          <Aviso tono="error" compacto>
            {error}
          </Aviso>
        )}
        <Boton type="submit" tamano="lg" completo cargando={enviando} textoCargando="Verificando…" iconoFinal={<IconoFlechaDerecha size={16} />}>
          Continuar
        </Boton>
        <p className="m-0 text-small text-text-muted">
          ¿No tienes la contraseña o no funciona? Pídesela de nuevo a tu contador.
        </p>
      </form>
    </section>
  );
}
