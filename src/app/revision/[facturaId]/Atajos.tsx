"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Boton } from "@/components/ui/Boton";
import { ATAJOS } from "@/lib/atajos-revision";

// La tecla de un atajo, junto a su botón (T9). Es decoración: el lector de pantalla usa aria-keyshortcuts.
export function Tecla({ children }: { children: ReactNode }) {
  return (
    <kbd aria-hidden="true" className="ml-1 rounded border border-current px-1.5 font-mono text-small leading-5 opacity-70">
      {children}
    </kbd>
  );
}

export function AyudaAtajos({ abierta, puedeDecidir, alCerrar }: { abierta: boolean; puedeDecidir: boolean; alCerrar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (abierta && !d.open) d.showModal();
    if (!abierta && d.open) d.close();
  }, [abierta]);

  return (
    <dialog
      ref={dialogo}
      aria-labelledby="titulo-atajos"
      onCancel={(e) => { e.preventDefault(); alCerrar(); }}
      onClick={(e) => { if (e.target === dialogo.current) alCerrar(); }}
      className="m-auto w-[min(92vw,420px)] rounded-card border border-border bg-surface p-0 text-text shadow-modal"
    >
      <div className="flex flex-col gap-3 p-5">
        <h2 id="titulo-atajos" className="m-0 text-subtitle font-semibold">Atajos de teclado</h2>
        <dl className="m-0 flex flex-col gap-2 text-sm">
          {ATAJOS.filter((a) => puedeDecidir || !a.soloQuienDecide).map((a) => (
            <div key={a.accion} className="flex gap-3">
              <dt className="w-16 shrink-0 font-mono font-semibold">{a.teclas}</dt>
              <dd className="m-0 text-text-muted">{a.texto}</dd>
            </div>
          ))}
        </dl>
        <p className="m-0 text-small text-text-muted">No actúan mientras escribes en un campo o tienes abierta una lista.</p>
        <div className="flex justify-end">
          <Boton variante="secundario" onClick={alCerrar} autoFocus>Cerrar</Boton>
        </div>
      </div>
    </dialog>
  );
}
