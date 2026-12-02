"use client";

import { useEffect, useId, useRef, useState } from "react";
import { IconoCerrar, IconoDocumento, IconoFlechaDerecha } from "@/components/Iconos";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import { VistaPreviaArchivo } from "@/components/ui/VistaPreviaArchivo";
import { urlArchivo } from "./acciones";

// Vista previa del archivo original desde su fila de la lista: abre el PDF, la imagen o el XML en un diálogo,
// sin salir de la ficha. Usa <dialog> nativo: atrapa el foco, se cierra con Esc y devuelve el foco al botón.
export function VistaPreviaRapida({
  ruta,
  nombre,
  tipo,
  hrefDetalle,
}: {
  ruta: string;
  nombre: string;
  tipo: string; // pdf | imagen | xml
  hrefDetalle?: string; // detalle del archivo (lectura, historial), si lo tiene
}) {
  const [abierta, setAbierta] = useState(false);
  const dialogo = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();

  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (abierta && !d.open) d.showModal();
    if (!abierta && d.open) d.close();
  }, [abierta]);

  return (
    <>
      <Boton
        variante="sutil"
        tamano="sm"
        icono={<IconoDocumento size={16} />}
        aria-label={`Vista previa de ${nombre}`}
        aria-haspopup="dialog"
        onClick={() => setAbierta(true)}
      >
        Vista previa
      </Boton>
      <dialog
        ref={dialogo}
        aria-labelledby={idTitulo}
        onCancel={(e) => {
          e.preventDefault();
          setAbierta(false);
        }}
        // Clic en el fondo oscuro (fuera de la caja) = cerrar.
        onClick={(e) => {
          if (e.target === dialogo.current) setAbierta(false);
        }}
        className="m-auto max-h-[94vh] w-[min(96vw,920px)] rounded-card border border-border bg-surface p-0 text-left text-text shadow-modal"
      >
        {/* El visor solo se monta abierto: la lista no pide diez archivos de más. */}
        {abierta && (
          <div className="flex max-h-[94vh] flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
              <h2 id={idTitulo} className="m-0 min-w-0 text-subtitle font-semibold break-all">
                {nombre}
              </h2>
              <Boton variante="sutil" tamano="sm" icono={<IconoCerrar size={16} />} onClick={() => setAbierta(false)} autoFocus>
                Cerrar
              </Boton>
            </div>
            <div className="overflow-y-auto p-4">
              <VistaPreviaArchivo tipo={tipo} nombre={nombre} obtenerUrl={() => urlArchivo(ruta)} alto={520} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3.5">
              <span className="text-small text-text-muted">Es el archivo original, tal como se recibió.</span>
              {hrefDetalle && (
                <BotonEnlace href={hrefDetalle} iconoFinal={<IconoFlechaDerecha size={16} />}>
                  Ver los datos leídos
                </BotonEnlace>
              )}
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
