"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BandaResultado } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { procesarDocumentoArchivo } from "../../acciones";

// Vuelve a leer un PDF o una imagen que se quedó sin leer (por ejemplo, subido antes de que existiera la lectura).
export function ReprocesarPdf({ archivoId }: { archivoId: string }) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);

  async function leer() {
    setEnviando(true);
    setResultado(null);
    try {
      setResultado(await procesarDocumentoArchivo(archivoId));
      router.refresh();
    } catch {
      setResultado({ ok: false, texto: "No se pudo leer el documento. Es necesario volver a intentarlo." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex flex-col items-center gap-2.5">
      <Boton onClick={leer} cargando={enviando} textoCargando="Leyendo el documento…">
        Leer el documento
      </Boton>
      <BandaResultado
        className="text-left"
        ok={resultado?.ok ? resultado.texto : undefined}
        error={resultado && !resultado.ok ? resultado.texto : undefined}
      />
    </div>
  );
}
