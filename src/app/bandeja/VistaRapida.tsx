"use client";

import { useEffect, useId, useRef, useState } from "react";
import { IconoCerrar, IconoDocumento, IconoFlechaDerecha } from "@/components/Iconos";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import { VistaFactura, type DatosVistaFactura } from "@/components/ui/VistaFactura";

// Vista rápida de una factura desde su fila de la bandeja: abre la «hoja» armada con los datos leídos
// (VistaFactura) en un diálogo, sin salir de la lista. Desde ahí se puede ir a revisarla.
// Usa <dialog> nativo: atrapa el foco, se cierra con Esc y devuelve el foco al botón que lo abrió.
export function VistaRapida({
  factura,
  nombre,
  href,
}: {
  factura: DatosVistaFactura;
  nombre: string; // con quién es la factura, para el nombre accesible del botón
  href: string; // pantalla de revisión de esta factura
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
        aria-label={`Vista rápida de la factura de ${nombre}`}
        aria-haspopup="dialog"
        onClick={() => setAbierta(true)}
      >
        Vista rápida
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
        className="m-auto max-h-[92vh] w-[min(94vw,820px)] rounded-card border border-border bg-surface p-0 text-left text-text shadow-modal"
      >
        {/* El contenido solo se dibuja abierto: la tabla no carga diez hojas de más. */}
        {abierta && (
          <div className="flex max-h-[92vh] flex-col">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
              <h2 id={idTitulo} className="m-0 text-subtitle font-semibold">
                Vista rápida de la factura
              </h2>
              <Boton variante="sutil" tamano="sm" icono={<IconoCerrar size={16} />} onClick={() => setAbierta(false)} autoFocus>
                Cerrar
              </Boton>
            </div>
            <div className="flex justify-center overflow-y-auto bg-surface-muted p-4 sm:p-6">
              <VistaFactura factura={factura} maxConceptos={8} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3.5">
              <span className="text-small text-text-muted">Para ver el archivo original, abre la revisión.</span>
              <BotonEnlace href={href} iconoFinal={<IconoFlechaDerecha size={16} />}>
                Revisar esta factura
              </BotonEnlace>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
