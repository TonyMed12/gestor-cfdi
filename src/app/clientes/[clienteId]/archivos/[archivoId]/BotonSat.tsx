"use client";

import { useState } from "react";
import { IconoRecargar } from "@/components/Iconos";
import { BandaResultado } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { reconsultarSat } from "../../acciones";

// Vuelve a preguntar al SAT por el estado de la factura. El resultado se dice junto al botón.
export function BotonSat({ archivoId }: { archivoId: string }) {
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);
  const [consultando, setConsultando] = useState(false);

  async function consultar() {
    setResultado(null);
    setConsultando(true);
    try {
      setResultado(await reconsultarSat(archivoId));
    } catch {
      setResultado({ ok: false, texto: "No se pudo consultar al SAT. Es necesario volver a intentarlo en unos minutos." });
    } finally {
      setConsultando(false);
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <Boton
        variante="secundario"
        tamano="sm"
        icono={<IconoRecargar size={16} />}
        onClick={consultar}
        cargando={consultando}
        textoCargando="Consultando al SAT…"
      >
        Consultar de nuevo al SAT
      </Boton>
      <BandaResultado ok={resultado?.ok ? resultado.texto : undefined} error={resultado && !resultado.ok ? resultado.texto : undefined} />
    </div>
  );
}
