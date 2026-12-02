"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { IconoRecargar } from "@/components/Iconos";
import { BandaResultado } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { reintentarBorradoArchivos } from "../[clienteId]/datos/acciones";

// Reintenta borrar del almacenamiento los archivos de un cliente ya eliminado (D5).
export function ReintentarArchivos({ eliminacionId, cliente }: { eliminacionId: string; cliente?: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function reintentar() {
    setError("");
    setEnviando(true);
    const r = await reintentarBorradoArchivos(eliminacionId);
    setEnviando(false);
    if (r.error) setError(r.error);
    else router.refresh();
  }

  return (
    <span className="flex flex-col gap-2">
      <Boton
        variante="secundario"
        tamano="sm"
        onClick={reintentar}
        cargando={enviando}
        textoCargando="Borrando…"
        icono={<IconoRecargar size={16} />}
        aria-label={cliente ? `Borrar los archivos pendientes de ${cliente}` : undefined}
      >
        Borrar los archivos pendientes
      </Boton>
      <BandaResultado error={error} />
    </span>
  );
}
