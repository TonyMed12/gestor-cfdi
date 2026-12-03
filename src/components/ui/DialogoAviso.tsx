"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Boton, BotonEnlace } from "./Boton";
import { CLASES_TONO, IconoTono, type Tono } from "./Insignia";

// O-15: ventana de aviso para lo que impide continuar. Usa <dialog> nativo, como DialogoConfirmacion: atrapa el
// foco, se cierra con Esc y devuelve el foco. Los avisos solo informativos siguen en la página.
export function DialogoAviso({
  abierto, titulo, tono = "aviso", children, accion, alCerrar,
}: {
  abierto: boolean;
  titulo: string;
  tono?: Tono;
  children: ReactNode; // una o dos frases
  accion?: { texto: string; href: string }; // lleva a resolverlo
  alCerrar: () => void;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  const idTexto = useId();
  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);
  const clases = CLASES_TONO[tono];
  return (
    <dialog
      ref={dialogo}
      role="alertdialog"
      aria-labelledby={idTitulo}
      aria-describedby={idTexto}
      onCancel={(e) => {
        e.preventDefault();
        alCerrar();
      }}
      className="m-auto w-[min(92vw,460px)] rounded-card border border-border bg-surface p-0 text-text shadow-modal"
    >
      <div className="flex flex-col items-center gap-3 p-6 text-center">
        <span className={`flex h-14 w-14 items-center justify-center rounded-full ${clases.suave} ${clases.texto}`}>
          <IconoTono tono={tono} size={28} />
        </span>
        <h2 id={idTitulo} className="m-0 text-title font-semibold">{titulo}</h2>
        <div id={idTexto} className="flex flex-col gap-2 text-body text-text-muted">{children}</div>
      </div>
      <div className="flex flex-wrap justify-center gap-2 border-t border-border bg-surface-muted px-5 py-3.5">
        {accion && <BotonEnlace href={accion.href} onClick={alCerrar}>{accion.texto}</BotonEnlace>}
        <Boton variante="secundario" onClick={alCerrar} autoFocus>Cerrar</Boton>
      </div>
    </dialog>
  );
}

// Aviso que se abre solo al llegar a un paso que no se puede cumplir.
export function AvisoAlEntrar(props: Omit<Parameters<typeof DialogoAviso>[0], "abierto" | "alCerrar">) {
  const [abierto, setAbierto] = useState(true);
  return <DialogoAviso {...props} abierto={abierto} alCerrar={() => setAbierto(false)} />;
}

// Botón de una acción que está bloqueada: al pulsarlo explica por qué y a dónde ir.
export function BotonBloqueado({
  texto, ...aviso
}: { texto: string } & Omit<Parameters<typeof DialogoAviso>[0], "abierto" | "alCerrar">) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <Boton onClick={() => setAbierto(true)} aria-haspopup="dialog">{texto}</Boton>
      <DialogoAviso {...aviso} abierto={abierto} alCerrar={() => setAbierto(false)} />
    </>
  );
}
