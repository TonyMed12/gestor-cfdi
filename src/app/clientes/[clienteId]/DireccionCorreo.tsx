"use client";

import { useState } from "react";
import { generarDireccionCorreo } from "./acciones-correo";

// J2: dirección de correo del cliente, con copiar y regenerar. Solo la ven administrador y contador.
export function DireccionCorreo({ clienteId, direccionInicial, puedeGenerar }: {
  clienteId: string;
  direccionInicial: string | null;
  puedeGenerar: boolean; // false si falta configurar el dominio
}) {
  const [direccion, setDireccion] = useState(direccionInicial);
  const [confirmando, setConfirmando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");

  async function generar() {
    setConfirmando(false);
    setError("");
    setEnviando(true);
    const resultado = await generarDireccionCorreo(clienteId);
    setEnviando(false);
    if (resultado.error || !resultado.direccion) {
      return setError(resultado.error ?? "No se pudo generar la dirección. Intenta de nuevo.");
    }
    setDireccion(resultado.direccion);
    setCopiado(false);
  }

  async function copiar() {
    if (!direccion) return;
    await navigator.clipboard.writeText(direccion);
    setCopiado(true);
  }

  return (
    <div className="flex flex-col gap-4">
      {direccion ? (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">Dirección</span>
          <div className="flex flex-wrap items-center gap-3">
            <code className="min-w-0 flex-1 break-all rounded-lg bg-bg px-3 py-2.5 text-sm">{direccion}</code>
            <button
              type="button"
              onClick={copiar}
              className="h-10 rounded-lg border border-[#8A96A3] bg-surface px-4 text-sm font-semibold"
            >
              {copiado ? "Copiada" : "Copiar"}
            </button>
          </div>
        </div>
      ) : (
        <p className="m-0 text-sm text-text-muted">Aún no se ha generado una dirección para este cliente.</p>
      )}

      {confirmando ? (
        <div className="flex flex-col gap-3 rounded-lg border border-[#E7C873] bg-[#FFF8E6] p-4">
          <p className="m-0 text-sm">
            La dirección actual dejará de recibir facturas: lo que se envíe a ella se descartará. ¿Quieres generar otra?
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={generar}
              disabled={enviando}
              className="h-10 rounded-lg bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-hover disabled:opacity-60"
            >
              {enviando ? "Generando…" : "Sí, generar"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmando(false)}
              className="h-10 rounded-lg border border-[#8A96A3] bg-surface px-4 text-sm font-semibold"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        puedeGenerar && (
          <div>
            <button
              type="button"
              onClick={() => (direccion ? setConfirmando(true) : generar())}
              disabled={enviando}
              className="h-10 rounded-lg bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-hover disabled:opacity-60"
            >
              {enviando ? "Generando…" : direccion ? "Generar nueva dirección" : "Generar dirección"}
            </button>
          </div>
        )
      )}

      {error && (
        <p role="alert" className="m-0 rounded-lg border border-[#F3C2BD] bg-[#FDF0EE] px-3.5 py-2.5 text-sm text-[#B42318]">
          {error}
        </p>
      )}
    </div>
  );
}
