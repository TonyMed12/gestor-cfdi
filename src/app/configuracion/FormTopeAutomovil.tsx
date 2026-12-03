"use client";

import { useState } from "react";
import { BandaResultado } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { CampoTexto } from "@/components/ui/Campo";
import { guardarTopeAutomovil } from "./acciones";

// Tope de deducción de automóviles. Solo lo ve y lo cambia el administrador.
export function FormTopeAutomovil({ monto, renta, desde }: { monto: number | null; renta: number | null; desde: string | null }) {
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    setResultado(null);
    setEnviando(true);
    setResultado(await guardarTopeAutomovil(datos));
    setEnviando(false);
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-3">
        <CampoTexto id="tope-auto-monto" name="monto" etiqueta="Tope por vehículo (pesos)" opcional
          ayuda="Vacío: sin tope." inputMode="decimal" defaultValue={monto?.toFixed(2) ?? ""}
          className="font-mono tabular-nums" claseCampo="w-full sm:w-[280px]" />
        <CampoTexto id="tope-auto-renta" name="renta" etiqueta="Tope de arrendamiento por día" opcional
          ayuda="Vacío: sin tope." inputMode="decimal" defaultValue={renta?.toFixed(2) ?? ""}
          className="font-mono tabular-nums" claseCampo="w-full sm:w-[280px]" />
        <CampoTexto id="tope-auto-desde" name="desde" etiqueta="Vigente desde" type="date" opcional
          ayuda="Para facturas emitidas desde ese día." defaultValue={desde ?? ""} claseCampo="w-full sm:w-[280px]" />
        <Boton type="submit" cargando={enviando} textoCargando="Guardando…" className="sm:mt-[26px]">
          Guardar topes
        </Boton>
      </div>
      <BandaResultado
        ok={resultado?.ok ? resultado.texto : undefined}
        error={resultado && !resultado.ok ? resultado.texto : undefined}
      />
    </form>
  );
}
