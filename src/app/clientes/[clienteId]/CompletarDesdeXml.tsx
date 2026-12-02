"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { completarDatosDesdeXml } from "./acciones-relleno";

// L7 y C9: completa el tipo de cambio y los complementos de pago de las facturas ya guardadas, desde sus XML.
export function CompletarDesdeXml({ clienteId }: { clienteId: string }) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);

  async function completar() {
    setEnviando(true);
    setResultado(null);
    try {
      setResultado(await completarDatosDesdeXml(clienteId));
      router.refresh();
    } catch {
      setResultado({ ok: false, texto: "No se pudo completar; vuelve a intentarlo." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-5">
      <h2 className="m-0 text-lg font-semibold">Tipo de cambio y complementos de pago</h2>
      <p className="m-0 text-sm text-text-muted">
        Las facturas guardadas antes de esta función no tienen su tipo de cambio ni las facturas que paga cada
        complemento de pago. Este botón los lee de los XML guardados. Se puede repetir sin problema.
      </p>
      <div>
        <button
          type="button"
          onClick={completar}
          disabled={enviando}
          className="h-10 rounded-lg border border-[#8A96A3] bg-surface px-4 text-sm font-semibold hover:bg-bg disabled:opacity-60"
        >
          {enviando ? "Leyendo los XML…" : "Completar datos desde los XML"}
        </button>
      </div>
      {resultado && (
        <p role="status" className={`m-0 text-sm ${resultado.ok ? "text-text-muted" : "font-semibold text-[#B42318]"}`}>
          {resultado.texto}
        </p>
      )}
    </section>
  );
}
