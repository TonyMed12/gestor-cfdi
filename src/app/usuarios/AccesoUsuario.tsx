"use client";

import { useState } from "react";
import { Boton } from "@/components/ui/Boton";
import { Casilla, ErrorCampo } from "@/components/ui/Campo";
import { DialogoConfirmacion } from "@/components/ui/Dialogo";
import { avisar } from "@/components/ui/Toast";
import { exigirDosPasos, restablecerDosPasos } from "./acciones";

// G2: casilla para exigir la verificación en dos pasos a una persona y botón para restablecerla (teléfono perdido).
export function AccesoUsuario({ id, nombre, exigir, soyYo }: { id: string; nombre: string; exigir: boolean; soyYo: boolean }) {
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [confirmando, setConfirmando] = useState<"" | "exigirme" | "restablecer">("");

  async function cambiar(nuevo: boolean) {
    setError("");
    setEnviando(true);
    const r = await exigirDosPasos(id, nuevo);
    setEnviando(false);
    setConfirmando("");
    if (r.error) setError(r.error);
  }

  async function restablecer() {
    setError("");
    setEnviando(true);
    const r = await restablecerDosPasos(id);
    setEnviando(false);
    if (r.error) return setError(r.error); // el diálogo sigue abierto y lo muestra
    setConfirmando("");
    avisar(`Se restableció la verificación en dos pasos de ${nombre}.`);
  }

  return (
    <div className="flex flex-col items-start gap-0.5">
      <Casilla
        checked={exigir}
        disabled={enviando}
        // Exigírsela a uno mismo cambia la siguiente pantalla: se pregunta antes.
        onChange={(e) => {
          if (soyYo && e.target.checked) setConfirmando("exigirme");
          else void cambiar(e.target.checked);
        }}
        aria-label={`Exigir verificación en dos pasos a ${nombre}`}
        etiqueta={exigir ? "Exigida" : "No exigida"}
      />
      {!soyYo && (
        <Boton
          variante="sutil"
          tamano="sm"
          onClick={() => { setError(""); setConfirmando("restablecer"); }}
          disabled={enviando}
          aria-label={`Restablecer la verificación en dos pasos de ${nombre}`}
          className="-ml-3.5"
        >
          Restablecer
        </Boton>
      )}
      {error && !confirmando && <ErrorCampo>{error}</ErrorCampo>}

      <DialogoConfirmacion
        abierto={confirmando === "exigirme"}
        titulo="¿Exigir la verificación en dos pasos a tu propia cuenta?"
        textoConfirmar="Sí, exigírmela"
        cargando={enviando}
        alConfirmar={() => void cambiar(true)}
        alCancelar={() => setConfirmando("")}
      >
        <p className="m-0">En la siguiente pantalla se te pedirá activarla con una app de códigos en tu teléfono.</p>
      </DialogoConfirmacion>

      <DialogoConfirmacion
        abierto={confirmando === "restablecer"}
        titulo={`¿Quitar la app de códigos de ${nombre}?`}
        textoConfirmar="Sí, restablecer"
        peligro
        cargando={enviando}
        error={confirmando === "restablecer" ? error || undefined : undefined}
        alConfirmar={() => void restablecer()}
        alCancelar={() => { setConfirmando(""); setError(""); }}
      >
        <p className="m-0">
          Úsalo si perdió o cambió su teléfono. Tendrá que dar de alta una app nueva al entrar. Su contraseña no cambia.
        </p>
      </DialogoConfirmacion>
    </div>
  );
}
