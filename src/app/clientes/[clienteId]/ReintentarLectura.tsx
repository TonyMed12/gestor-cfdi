"use client";

import { useState } from "react";
import { IconoRecargar } from "@/components/Iconos";
import { Boton } from "@/components/ui/Boton";
import { reintentarLectura } from "./acciones";

export function ReintentarLectura({ archivoId, nombre }: { archivoId: string; nombre: string }) {
  const [mensaje, setMensaje] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function reintentar() {
    setMensaje("");
    setEnviando(true);
    try {
      const resultado = await reintentarLectura(archivoId);
      setMensaje(resultado.texto);
    } catch {
      setMensaje("No se pudo reintentar; es necesario volver a intentarlo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Boton
        variante="secundario"
        tamano="sm"
        onClick={reintentar}
        cargando={enviando}
        textoCargando="Leyendo…"
        icono={<IconoRecargar size={16} />}
        aria-label={`Volver a leer ${nombre}`}
      >
        Reintentar
      </Boton>
      {/* Siempre montada: los lectores de pantalla anuncian mejor una región que ya existía. */}
      <span role="status" className="max-w-[260px] text-right text-small text-text-muted empty:hidden">
        {mensaje}
      </span>
    </div>
  );
}
