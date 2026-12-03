"use client";

import { useState } from "react";
import { BandaResultado } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { CampoTexto, Casilla } from "@/components/ui/Campo";
import { guardarAprobacionAutomatica } from "./acciones";

// O-17: interruptor de aprobación automática y su tope. Solo lo ve y lo cambia el administrador.
export function FormAprobacionAuto({ activa, tope }: { activa: boolean; tope: number }) {
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    setResultado(null);
    setEnviando(true);
    setResultado(await guardarAprobacionAutomatica(datos));
    setEnviando(false);
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <Casilla
        name="activa"
        defaultChecked={activa}
        etiqueta="Aprobar solas las facturas de bajo riesgo"
        ayuda="Al encenderlo, quien administra el despacho autoriza esta regla: las facturas que cumplan todas las condiciones quedan aprobadas sin revisión individual."
      />
      <div className="flex flex-wrap items-start gap-3">
        <CampoTexto
          id="tope"
          name="tope"
          etiqueta="Tope por factura (pesos)"
          ayuda="Las facturas con un total mayor se revisan siempre."
          required
          inputMode="decimal"
          defaultValue={String(tope)}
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
