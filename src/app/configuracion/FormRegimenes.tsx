"use client";

import { useState } from "react";
import { BandaResultado } from "@/components/ui/Aviso";
import { CampoSeleccion } from "@/components/ui/Campo";
import { REGIMENES } from "@/lib/clasificacion/regimen";
import type { RegimenDeCliente } from "@/lib/regimenes-datos";
import { guardarRegimenCliente } from "./acciones";

export function FormRegimenes({ clientes }: { clientes: RegimenDeCliente[] }) {
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);
  const [valores, setValores] = useState(() => new Map(clientes.map((c) => [c.id, c.regimen])));
  const [enviando, setEnviando] = useState("");

  async function cambiar(id: string, regimen: string) {
    const anterior = valores.get(id) ?? "";
    setValores((v) => new Map(v).set(id, regimen));
    setResultado(null);
    setEnviando(id);
    const r = await guardarRegimenCliente(id, regimen);
    setEnviando("");
    setResultado(r);
    if (!r.ok) setValores((v) => new Map(v).set(id, anterior));
  }

  if (clientes.length === 0) return <p className="m-0 text-sm text-text-muted">Aún no hay clientes.</p>;
  return (
    <div className="flex flex-col gap-4">
      {clientes.map((c) => {
        const elegido = valores.get(c.id) ?? "";
        const ayuda = [
          REGIMENES[elegido]?.efecto,
          c.segunFacturas && c.segunFacturas !== elegido && `Sus facturas recibidas indican el régimen ${c.segunFacturas}.`,
        ].filter(Boolean).join(" ");
        return (
          <CampoSeleccion key={c.id} id={`regimen-${c.id}`} etiqueta={c.nombre} ayuda={ayuda || undefined}
            value={elegido} disabled={enviando === c.id} onChange={(e) => cambiar(c.id, e.target.value)}>
            <option value="">Sin capturar</option>
            {Object.entries(REGIMENES).map(([codigo, r]) => <option key={codigo} value={codigo}>{codigo} · {r.nombre}</option>)}
          </CampoSeleccion>
        );
      })}
      {resultado && <BandaResultado ok={resultado.ok ? resultado.texto : undefined} error={resultado.ok ? undefined : resultado.texto} />}
    </div>
  );
}
