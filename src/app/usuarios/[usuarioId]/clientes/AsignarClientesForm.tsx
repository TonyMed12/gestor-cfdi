"use client";

import { useState } from "react";
import { guardarClientesDeUsuario } from "../../acciones";

type Cliente = { id: string; razonSocial: string; rfc: string; activo: boolean };

export function AsignarClientesForm({ usuarioId, clientes, asignados }: { usuarioId: string; clientes: Cliente[]; asignados: string[] }) {
  const [marcados, setMarcados] = useState(() => new Set(asignados));
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<{ texto: string; bien: boolean } | null>(null);

  function alternar(id: string, marcado: boolean) {
    setMensaje(null);
    setMarcados((previos) => {
      const nuevos = new Set(previos);
      if (marcado) nuevos.add(id);
      else nuevos.delete(id);
      return nuevos;
    });
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setMensaje(null);
    const r = await guardarClientesDeUsuario(usuarioId, [...marcados]);
    setGuardando(false);
    setMensaje(r.error ? { texto: r.error, bien: false } : { texto: "Asignación guardada.", bien: true });
  }

  if (clientes.length === 0) {
    return <p className="m-0 rounded-xl border border-border bg-surface p-6 text-[15px] text-text-muted">El despacho aún no tiene clientes.</p>;
  }

  return (
    <form onSubmit={guardar} className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="font-semibold">{marcados.size} de {clientes.length} asignados</span>
        <button type="button" onClick={() => { setMensaje(null); setMarcados(new Set(clientes.map((c) => c.id))); }} className="font-semibold text-accent hover:underline">
          Marcar todos
        </button>
        <button type="button" onClick={() => { setMensaje(null); setMarcados(new Set()); }} className="font-semibold text-accent hover:underline">
          Quitar todos
        </button>
      </div>
      <ul className="m-0 flex list-none flex-col p-0">
        {clientes.map((c) => (
          <li key={c.id} className="border-t border-[#EEF1F4] first:border-t-0">
            <label className="flex min-h-11 cursor-pointer items-center gap-3 py-2 text-[15px]">
              <input
                type="checkbox"
                checked={marcados.has(c.id)}
                onChange={(e) => alternar(c.id, e.target.checked)}
                className="h-5 w-5"
              />
              <span className="font-semibold">{c.razonSocial}</span>
              <span className="font-mono text-sm text-text-muted">{c.rfc}</span>
              {!c.activo && <span className="text-sm text-text-muted">(desactivado)</span>}
            </label>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={guardando}
          className="h-[46px] rounded-lg bg-accent px-5 text-sm font-semibold text-white enabled:hover:bg-accent-hover disabled:opacity-60"
        >
          {guardando ? "Guardando…" : "Guardar asignación"}
        </button>
        {mensaje && (
          <span role={mensaje.bien ? "status" : "alert"} className={`text-sm font-semibold ${mensaje.bien ? "text-accent-soft-text" : "text-warn-soft-text"}`}>
            {mensaje.texto}
          </span>
        )}
      </div>
    </form>
  );
}
