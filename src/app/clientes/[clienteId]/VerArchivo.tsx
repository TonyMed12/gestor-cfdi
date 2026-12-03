"use client";

import { useState } from "react";
import { IconoAbrirExterno } from "@/components/Iconos";
import { Boton } from "@/components/ui/Boton";
import { ErrorCampo } from "@/components/ui/Campo";
import { urlArchivo } from "./acciones";

// Abre el archivo original en otra pestaña (enlace suelto en una fila o en un encabezado).
export function VerArchivo({ ruta, nombre, etiqueta = "Ver" }: { ruta: string; nombre?: string; etiqueta?: string }) {
  const [error, setError] = useState("");
  const [abriendo, setAbriendo] = useState(false);

  async function ver() {
    // La ventana se abre al instante (dentro del clic) para que el navegador no la bloquee.
    const ventana = window.open("about:blank", "_blank");
    if (ventana) ventana.opener = null;
    setError("");
    setAbriendo(true);
    const resultado = await urlArchivo(ruta);
    setAbriendo(false);
    if (!resultado.url) {
      ventana?.close();
      setError(resultado.error ?? "No se pudo abrir el archivo. Es necesario volver a intentarlo.");
      return;
    }
    if (ventana) ventana.location.href = resultado.url;
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Boton
        variante="sutil"
        tamano="sm"
        onClick={ver}
        disabled={abriendo}
        icono={<IconoAbrirExterno size={16} />}
        aria-label={nombre ? `${etiqueta} ${nombre} (se abre en otra pestaña)` : undefined}
      >
        {etiqueta}
      </Boton>
      {error && <ErrorCampo>{error}</ErrorCampo>}
    </div>
  );
}
