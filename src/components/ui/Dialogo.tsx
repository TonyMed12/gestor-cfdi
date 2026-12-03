"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Aviso } from "./Aviso";
import { Boton } from "./Boton";

// Diálogo de confirmación. Sustituye a window.confirm: dice qué va a pasar con las palabras de la acción
// ("Sí, borrar la regla"), no con "Aceptar". Usa <dialog> nativo: atrapa el foco, se cierra con Esc y
// devuelve el foco al botón que lo abrió.
export function DialogoConfirmacion({
  abierto,
  titulo,
  children,
  textoConfirmar,
  textoCancelar = "Cancelar",
  peligro = false,
  cargando = false,
  error,
  alConfirmar,
  alCancelar,
}: {
  abierto: boolean;
  titulo: string; // la pregunta: "¿Borrar la regla de AAA010101AAA?"
  children?: ReactNode; // consecuencias, en una o dos frases o una lista corta
  textoConfirmar: string; // la acción: "Sí, borrar la regla"
  textoCancelar?: string;
  peligro?: boolean; // true: la acción borra o no se puede deshacer (botón rojo)
  cargando?: boolean;
  error?: string; // si la acción falla, el diálogo sigue abierto y lo muestra
  alConfirmar: () => void;
  alCancelar: () => void;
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

  return (
    <dialog
      ref={dialogo}
      aria-labelledby={idTitulo}
      aria-describedby={children ? idTexto : undefined}
      // Esc: el navegador cierra el diálogo; se avisa para que el estado quede igual.
      onCancel={(e) => {
        e.preventDefault();
        if (!cargando) alCancelar();
      }}
      // Clic en el fondo oscuro (fuera de la caja) = cancelar.
      onClick={(e) => {
        if (e.target === dialogo.current && !cargando) alCancelar();
      }}
      className="m-auto w-[min(92vw,460px)] rounded-card border border-border bg-surface p-0 text-text shadow-modal"
    >
      <div className="flex flex-col gap-3 p-5">
        <h2 id={idTitulo} className="m-0 text-subtitle font-semibold">
          {titulo}
        </h2>
        {children && (
          <div id={idTexto} className="flex flex-col gap-2 text-sm text-text-muted">
            {children}
          </div>
        )}
        {error && <Aviso tono="error" compacto>{error}</Aviso>}
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-border bg-surface-muted px-5 py-3.5">
        {/* Cancelar va primero: es donde cae el foco al abrir, la opción segura. */}
        <Boton variante="secundario" onClick={alCancelar} disabled={cargando} autoFocus>
          {textoCancelar}
        </Boton>
        <Boton variante={peligro ? "peligro" : "primario"} onClick={alConfirmar} cargando={cargando}>
          {textoConfirmar}
        </Boton>
      </div>
    </dialog>
  );
}
