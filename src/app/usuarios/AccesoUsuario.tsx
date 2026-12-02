"use client";

import { useState } from "react";
import { exigirDosPasos, restablecerDosPasos } from "./acciones";

// G2: casilla para exigir la verificación en dos pasos a una persona y botón para restablecerla (teléfono perdido).
export function AccesoUsuario({ id, nombre, exigir, soyYo }: { id: string; nombre: string; exigir: boolean; soyYo: boolean }) {
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function cambiar(nuevo: boolean) {
    if (soyYo && nuevo && !confirm("Se te pedirá activar la verificación en dos pasos en la siguiente pantalla. ¿Continuar?")) return;
    setError("");
    setAviso("");
    setEnviando(true);
    const r = await exigirDosPasos(id, nuevo);
    setEnviando(false);
    if (r.error) setError(r.error);
  }

  async function restablecer() {
    if (!confirm(`¿Quitar la app de códigos de ${nombre}? Tendrá que dar de alta una nueva al entrar.`)) return;
    setError("");
    setAviso("");
    setEnviando(true);
    const r = await restablecerDosPasos(id);
    setEnviando(false);
    if (r.error) setError(r.error);
    else setAviso("Restablecida");
  }

  return (
    <div className="flex flex-col gap-1">
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={exigir}
          disabled={enviando}
          onChange={(e) => cambiar(e.target.checked)}
          aria-label={`Exigir verificación en dos pasos a ${nombre}`}
          className="h-5 w-5"
        />
        {exigir ? "Exigida" : "No exigida"}
      </label>
      {!soyYo && (
        <button
          type="button"
          onClick={restablecer}
          disabled={enviando}
          aria-label={`Restablecer la verificación en dos pasos de ${nombre}`}
          className="w-fit text-[13px] font-semibold text-accent enabled:hover:underline disabled:opacity-60"
        >
          Restablecer
        </button>
      )}
      {aviso && <span role="status" className="text-[13px] text-text-muted">{aviso}</span>}
      {error && <span role="alert" className="text-[13px] text-warn-soft-text">{error}</span>}
    </div>
  );
}
