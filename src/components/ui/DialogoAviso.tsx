"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Boton, BotonEnlace } from "./Boton";
import { CLASES_TONO, IconoTono } from "./Insignia";

// Ventana de aviso urgente: para decir por qué no se puede continuar y cómo resolverlo. Se abre sola al intentar
// una acción bloqueada; el aviso en la página (<Aviso>) se conserva como recordatorio. Para pedir una decisión
// usa <DialogoConfirmacion>; para el resultado de algo que salió bien, un aviso breve (avisar).
// Usa <dialog> nativo: atrapa el foco, se cierra con Esc y devuelve el foco a donde estaba.
// No se cierra con un clic fuera de la caja, para que el aviso no se descarte sin leerlo.

export type TonoAviso = "aviso" | "error" | "info";

// El botón que resuelve lo que dice el aviso: lleva a otra pantalla (href) o ejecuta algo (onClick).
export type AccionAviso = { etiqueta: string } & ({ href: string; onClick?: never } | { onClick: () => void; href?: never });

export function DialogoAviso({
  abierto,
  titulo,
  tono,
  accion,
  alCerrar,
  children,
}: {
  abierto: boolean;
  titulo: string;
  tono: TonoAviso;
  accion?: AccionAviso;
  alCerrar: () => void;
  children?: ReactNode; // el mensaje, en una o dos frases
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  const idTexto = useId();
  const c = CLASES_TONO[tono];

  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);

  return (
    <dialog
      ref={dialogo}
      // Un aviso que interrumpe se anuncia como alerta; uno informativo, como diálogo común.
      role={tono === "info" ? "dialog" : "alertdialog"}
      aria-labelledby={idTitulo}
      aria-describedby={children ? idTexto : undefined}
      // Esc cierra el <dialog> por sí mismo: se avisa para que el estado quede igual.
      onClose={() => {
        if (abierto) alCerrar();
      }}
      className="m-auto w-[min(92vw,460px)] rounded-card border border-border bg-surface p-0 text-text shadow-modal"
    >
      <div className="flex items-start gap-3.5 p-5">
        <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${c.suave} ${c.texto}`} aria-hidden="true">
          <IconoTono tono={tono} size={20} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <h2 id={idTitulo} className="m-0 text-subtitle font-semibold">
            {titulo}
          </h2>
          {children && (
            <div id={idTexto} className="flex flex-col gap-2 text-sm text-text-muted">
              {children}
            </div>
          )}
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-border bg-surface-muted px-5 py-3.5">
        {/* Cerrar va primero: es donde cae el foco al abrir, así Enter no ejecuta nada por accidente. */}
        <Boton variante={accion ? "secundario" : "primario"} onClick={alCerrar}>
          {accion ? "Cerrar" : "Entendido"}
        </Boton>
        {accion &&
          (accion.href !== undefined ? (
            <BotonEnlace href={accion.href} onClick={alCerrar}>
              {accion.etiqueta}
            </BotonEnlace>
          ) : (
            <Boton
              onClick={() => {
                accion.onClick();
                alCerrar();
              }}
            >
              {accion.etiqueta}
            </Boton>
          ))}
      </div>
    </dialog>
  );
}
