"use client";

import { useEffect, useState } from "react";
import { IconoCalendario } from "@/components/Iconos";
import { fechaHoraDeMexico } from "@/lib/fecha-hora";

// O-03: "Hoy es miércoles 2 de diciembre · 8:30 p. m.". Parte de la hora del servidor (así no hay diferencia al
// cargar) y después se actualiza sola en el navegador, también al pasar la medianoche.
export function FechaHora({ inicial }: { inicial: string }) {
  const [ahora, setAhora] = useState(inicial);
  useEffect(() => {
    const actualizar = () => setAhora(new Date().toISOString());
    const alEntrar = setTimeout(actualizar, 0);
    const cadaRato = setInterval(actualizar, 10_000);
    return () => {
      clearTimeout(alEntrar);
      clearInterval(cadaRato);
    };
  }, []);
  const { fecha, hora } = fechaHoraDeMexico(new Date(ahora));
  return (
    <time dateTime={ahora} className="inline-flex items-center gap-2.5 rounded-card bg-accent-soft px-4 py-2.5 text-body font-semibold text-accent-soft-text">
      <IconoCalendario size={20} />
      <span>
        Hoy es {fecha} · {hora}
      </span>
    </time>
  );
}
