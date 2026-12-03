"use client";

import { useState, type InputHTMLAttributes, type ReactNode } from "react";
import { Boton } from "./Boton";
import { Campo, clasesControl } from "./Campo";

// Campo de contraseña con botón «Mostrar / Ocultar». Mismas props que CampoTexto (sin `type`).
// Para volver a ocultarla después de enviar el formulario, cambia su `key`.
export function CampoContrasena({
  id, etiqueta, ayuda, error, opcional, extra, claseCampo, className, alCambiarVisibilidad, ...resto
}: {
  id: string;
  etiqueta: ReactNode;
  ayuda?: ReactNode;
  error?: string;
  opcional?: boolean;
  extra?: ReactNode;
  claseCampo?: string; // clases de la envoltura (ancho, flex)
  alCambiarVisibilidad?: (visible: boolean) => void; // por ejemplo, para animar algo mientras se ve la contraseña
} & Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <Campo id={id} etiqueta={etiqueta} ayuda={ayuda} error={error} opcional={opcional} extra={extra} className={claseCampo}>
      <div className="flex gap-2">
        <input
          id={id}
          type={visible ? "text" : "password"}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : ayuda ? `${id}-ayuda` : undefined}
          className={clasesControl({ invalido: Boolean(error), className: `min-w-0 flex-1 ${className ?? ""}` })}
          {...resto}
        />
        <Boton
          variante="secundario"
          onClick={() => {
            setVisible(!visible);
            alCambiarVisibilidad?.(!visible);
          }}
          aria-pressed={visible}
          aria-controls={id}
          aria-label={visible ? "Ocultar la contraseña" : "Mostrar la contraseña"}
          className="shrink-0"
        >
          {visible ? "Ocultar" : "Mostrar"}
        </Boton>
      </div>
    </Campo>
  );
}
