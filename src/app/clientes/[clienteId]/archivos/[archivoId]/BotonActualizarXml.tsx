"use client";

import { useState } from "react";
import { IconoRecargar } from "@/components/Iconos";
import { BandaResultado } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { actualizarImpuestosDelXml } from "../../acciones";

// Vuelve a leer los impuestos locales del XML guardado (p. ej. la cedular) para que el resumen de la factura cuadre.
export function BotonActualizarXml({ archivoId }: { archivoId: string }) {
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);
  const [leyendo, setLeyendo] = useState(false);

  async function actualizar() {
    setResultado(null);
    setLeyendo(true);
    try {
      setResultado(await actualizarImpuestosDelXml(archivoId));
    } catch {
      setResultado({ ok: false, texto: "No se pudo actualizar. Es necesario volver a intentarlo." });
    } finally {
      setLeyendo(false);
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <Boton variante="secundario" tamano="sm" icono={<IconoRecargar size={16} />} onClick={actualizar} cargando={leyendo} textoCargando="Leyendo el XML…">
        Volver a leer los impuestos del XML
      </Boton>
      <p className="m-0 text-small text-text-muted">Sirve cuando el total de la factura no cuadra por un impuesto local, como la retención cedular.</p>
      <BandaResultado ok={resultado?.ok ? resultado.texto : undefined} error={resultado && !resultado.ok ? resultado.texto : undefined} />
    </div>
  );
}
