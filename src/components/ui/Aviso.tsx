import type { ReactNode } from "react";
import { CLASES_TONO, IconoTono, type Tono } from "./Insignia";

// Aviso (callout): un mensaje dentro de la página con ícono, título opcional, texto y, si aplica, la acción
// para resolverlo. "error" interrumpe al lector de pantalla (role="alert"); los demás se anuncian sin interrumpir.
// Para el resultado de una acción (guardado, error al guardar) usa `resultado`: se anuncia aunque el tono sea éxito.
export function Aviso({
  tono = "info",
  titulo,
  accion,
  resultado = false,
  compacto = false,
  className = "",
  children,
}: {
  tono?: Tono;
  titulo?: ReactNode;
  accion?: ReactNode; // botón o enlace que resuelve lo que dice el aviso
  resultado?: boolean; // true: es la respuesta a algo que la persona acaba de hacer
  compacto?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const c = CLASES_TONO[tono];
  const fondo = tono === "aviso" ? "bg-warn-tint" : c.suave;
  return (
    <div
      role={tono === "error" ? "alert" : resultado ? "status" : "note"}
      className={`flex items-start gap-3 rounded-card border ${c.borde} ${fondo} ${compacto ? "px-3.5 py-2.5" : "px-4 py-3.5"} ${className}`}
    >
      <span className={`mt-0.5 ${c.texto}`}>
        <IconoTono tono={tono} size={18} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-text">
        {titulo && <p className={`m-0 font-semibold ${c.texto}`}>{titulo}</p>}
        {children && <div className="flex flex-col gap-1.5">{children}</div>}
        {accion && <div className="mt-1.5 flex flex-wrap gap-2">{accion}</div>}
      </div>
    </div>
  );
}

// Región siempre montada para anunciar resultados. Deja el <div> en el DOM aunque no haya mensaje:
// los lectores de pantalla anuncian mejor una región que ya existía.
export function BandaResultado({
  ok,
  error,
  className = "",
}: {
  ok?: ReactNode; // mensaje de éxito
  error?: ReactNode; // mensaje de error (gana si llegan los dos)
  className?: string;
}) {
  return (
    <div aria-live="polite" className={`empty:hidden ${className}`}>
      {error ? (
        <Aviso tono="error" compacto>
          {error}
        </Aviso>
      ) : ok ? (
        <Aviso tono="exito" compacto resultado>
          {ok}
        </Aviso>
      ) : null}
    </div>
  );
}
