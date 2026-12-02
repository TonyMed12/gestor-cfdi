"use client";

import { useState } from "react";
import { BandaResultado } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { CampoTexto } from "@/components/ui/Campo";
import { guardarLimiteEfectivo } from "./acciones";

// I3: límite de efectivo del despacho. Solo lo ve y lo cambia el administrador.
export function FormLimiteEfectivo({ limite }: { limite: number }) {
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setResultado(null);
    setEnviando(true);
    setResultado(await guardarLimiteEfectivo(new FormData(e.currentTarget)));
    setEnviando(false);
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-3">
        <CampoTexto
          id="limite"
          name="limite"
          etiqueta="Nuevo límite, en pesos"
          ayuda="Por ejemplo 2000.00. Las facturas en efectivo por más de esta cantidad llevarán la alerta."
          required
          inputMode="decimal"
          defaultValue={limite.toFixed(2)}
          className="font-mono tabular-nums"
          claseCampo="w-full sm:w-[320px]"
        />
        {/* El margen superior alinea el botón con el campo (la etiqueta mide una línea). */}
        <Boton type="submit" cargando={enviando} textoCargando="Guardando…" className="sm:mt-[26px]">
          Guardar límite
        </Boton>
      </div>
      <BandaResultado
        ok={resultado?.ok ? resultado.texto : undefined}
        error={resultado && !resultado.ok ? resultado.texto : undefined}
      />
    </form>
  );
}
