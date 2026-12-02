"use client";

import { useState } from "react";
import { guardarLimiteEfectivo } from "./acciones";

const campo = "h-[46px] rounded-lg border border-[#8A96A3] bg-surface px-3.5 text-[15px]";

// I3: límite de efectivo del despacho. Solo lo ve y lo cambia el administrador.
export function FormLimiteEfectivo({ limite }: { limite: number }) {
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setResultado(null);
    setEnviando(true);
    setResultado(await guardarLimiteEfectivo(new FormData(e.currentTarget)));
    setEnviando(false);
  }

  return (
    <form onSubmit={enviar} className="flex flex-wrap items-end gap-3">
      <div className="flex min-w-[220px] flex-col gap-2">
        <label htmlFor="limite" className="text-sm font-semibold">Límite de pagos en efectivo (pesos)</label>
        <input
          id="limite"
          name="limite"
          required
          inputMode="decimal"
          defaultValue={limite.toFixed(2)}
          aria-describedby="ayuda-limite"
          className={campo}
        />
      </div>
      <button
        type="submit"
        disabled={enviando}
        className="h-[46px] rounded-lg bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-hover disabled:opacity-60"
      >
        {enviando ? "Guardando…" : "Guardar límite"}
      </button>
      <p id="ayuda-limite" className="m-0 w-full text-[13px] text-text-muted">
        Una factura recibida pagada en efectivo (forma de pago 01) por más de esta cantidad aparece con una alerta en la
        bandeja y en la revisión. La alerta no bloquea ni aprueba nada.
      </p>
      {resultado && (
        <p role={resultado.ok ? "status" : "alert"} className={`m-0 w-full text-sm ${resultado.ok ? "text-accent-soft-text" : "text-[#B42318]"}`}>
          {resultado.texto}
        </p>
      )}
    </form>
  );
}
