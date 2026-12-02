"use client";

import { useState } from "react";
import { Boton } from "@/components/ui/Boton";
import { ErrorCampo } from "@/components/ui/Campo";
import { DialogoConfirmacion } from "@/components/ui/Dialogo";
import { avisar } from "@/components/ui/Toast";
import { cambiarEstadoUsuario } from "./acciones";

export function BotonEstadoUsuario({ id, activo, nombre }: { id: string; activo: boolean; nombre: string }) {
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  async function cambiar() {
    setError("");
    setEnviando(true);
    const resultado = await cambiarEstadoUsuario(id, !activo);
    setEnviando(false);
    if (resultado.error) return setError(resultado.error); // al desactivar, el diálogo sigue abierto y lo muestra
    setConfirmando(false);
    avisar(activo ? `Se desactivó a ${nombre}: ya no puede iniciar sesión.` : `Se reactivó a ${nombre}: ya puede iniciar sesión.`);
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Boton
        variante={activo ? "peligro-sutil" : "sutil"}
        tamano="sm"
        // Desactivar quita el acceso: se pregunta antes. Reactivar no.
        onClick={() => {
          setError("");
          if (activo) setConfirmando(true);
          else void cambiar();
        }}
        cargando={enviando && !confirmando}
        aria-label={`${activo ? "Desactivar" : "Reactivar"} a ${nombre}`}
      >
        {activo ? "Desactivar" : "Reactivar"}
      </Boton>
      {error && !confirmando && <ErrorCampo>{error}</ErrorCampo>}

      <DialogoConfirmacion
        abierto={confirmando}
        titulo={`¿Desactivar a ${nombre}?`}
        textoConfirmar="Sí, desactivar"
        peligro
        cargando={enviando}
        error={error || undefined}
        alConfirmar={() => void cambiar()}
        alCancelar={() => { setConfirmando(false); setError(""); }}
      >
        <p className="m-0">Ya no podrá iniciar sesión. Lo que hizo se conserva y puedes reactivarla cuando quieras.</p>
      </DialogoConfirmacion>
    </div>
  );
}
