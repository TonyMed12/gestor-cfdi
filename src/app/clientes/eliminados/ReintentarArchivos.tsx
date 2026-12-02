"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { reintentarBorradoArchivos } from "../[clienteId]/datos/acciones";

// Reintenta borrar del almacenamiento los archivos de un cliente ya eliminado (D5).
export function ReintentarArchivos({ eliminacionId }: { eliminacionId: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function reintentar() {
    setError("");
    setEnviando(true);
    const r = await reintentarBorradoArchivos(eliminacionId);
    setEnviando(false);
    if (r.error) setError(r.error);
    else router.refresh();
  }

  return (
    <span className="flex flex-col gap-1">
      <button
        type="button"
        onClick={reintentar}
        disabled={enviando}
        className="h-9 w-fit rounded-lg border border-[#8A96A3] bg-surface px-3 text-sm font-semibold disabled:opacity-60"
      >
        {enviando ? "Borrando…" : "Borrar los archivos pendientes"}
      </button>
      {error && <span role="alert" className="text-sm font-semibold text-warn-soft-text">{error}</span>}
    </span>
  );
}
