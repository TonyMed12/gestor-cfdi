"use client";

import { Boton, BotonEnlace } from "@/components/ui/Boton";
import { MarcoPublico } from "@/components/ui/MarcoPublico";

// Cualquier fallo inesperado al mostrar una pantalla. El detalle técnico no se enseña: solo queda en el registro del servidor.
export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <MarcoPublico titulo="Algo salió mal" descripcion="No fue posible mostrar esta pantalla. El trabajo anterior no se perdió." centrado>
      <div className="flex flex-wrap gap-2">
        <Boton onClick={reset}>Intentar de nuevo</Boton>
        <BotonEnlace href="/dashboard" variante="secundario">
          Ir al tablero
        </BotonEnlace>
      </div>
      <p className="m-0 text-small text-text-muted">Si vuelve a ocurrir, debe avisarse a quien administra el sistema.</p>
    </MarcoPublico>
  );
}
