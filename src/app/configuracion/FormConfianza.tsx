"use client";

import { useState } from "react";
import { BandaResultado } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { CampoTexto, Casilla } from "@/components/ui/Campo";
import { guardarConfianza } from "./acciones";

// T5: interruptor de confirmación automática y su umbral. Solo lo ve y lo cambia el administrador.
export function FormConfianza({ auto, umbral }: { auto: boolean; umbral: number }) {
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setResultado(null);
    setEnviando(true);
    setResultado(await guardarConfianza(new FormData(e.currentTarget)));
    setEnviando(false);
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <Casilla name="auto" defaultChecked={auto} etiqueta="Confirmar automáticamente las lecturas con buena confianza" />
      <div className="flex flex-wrap items-start gap-3">
        <CampoTexto
          id="umbral"
          name="umbral"
          etiqueta="Confianza mínima (%)"
          ayuda="De 50 a 100. Se compara con UUID, RFC del emisor y del receptor, fecha y total."
          required
          inputMode="numeric"
          defaultValue={String(umbral)}
          claseCampo="w-full sm:w-[320px]"
        />
        <Boton type="submit" cargando={enviando} textoCargando="Guardando…" className="sm:mt-[26px]">
          Guardar
        </Boton>
      </div>
      <BandaResultado
        ok={resultado?.ok ? resultado.texto : undefined}
        error={resultado && !resultado.ok ? resultado.texto : undefined}
      />
    </form>
  );
}
