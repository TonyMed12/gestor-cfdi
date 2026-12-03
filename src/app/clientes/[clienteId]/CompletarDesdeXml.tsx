"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { IconoRecargar } from "@/components/Iconos";
import { Aviso, BandaResultado } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { completarDatosDesdeXml } from "./acciones-relleno";

// L7 y C9: completa el tipo de cambio y los complementos de pago de las facturas ya guardadas, desde sus XML.
export function CompletarDesdeXml({ clienteId }: { clienteId: string }) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);

  async function completar() {
    setEnviando(true);
    setResultado(null);
    try {
      setResultado(await completarDatosDesdeXml(clienteId));
      router.refresh();
    } catch {
      setResultado({ ok: false, texto: "No se pudo completar; es necesario volver a intentarlo." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Aviso
        tono="info"
        titulo="Tipo de cambio y complementos de pago de facturas antiguas"
        accion={
          <Boton
            variante="secundario"
            tamano="sm"
            onClick={completar}
            cargando={enviando}
            textoCargando="Leyendo los XML…"
            icono={<IconoRecargar size={16} />}
          >
            Completar datos desde los XML
          </Boton>
        }
      >
        Las facturas guardadas antes de esta función no tienen su tipo de cambio ni las facturas que paga cada complemento
        de pago. Este botón los lee de los XML guardados. Se puede repetir sin problema.
      </Aviso>
      <BandaResultado ok={resultado?.ok ? resultado.texto : undefined} error={resultado && !resultado.ok ? resultado.texto : undefined} />
    </div>
  );
}
