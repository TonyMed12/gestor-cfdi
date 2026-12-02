"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ESTADOS_ARCO, TIPOS_ARCO } from "@/lib/arco";
import { actualizarSolicitudArco, registrarSolicitudArco } from "./acciones";

const campo = "rounded-lg border border-[#8A96A3] bg-surface px-3.5 text-[15px]";

// Alta de una solicitud ARCO (L4).
export function NuevaSolicitudArco({ clientes, hoy }: { clientes: { id: string; nombre: string }[]; hoy: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setError("");
    setEnviando(true);
    const r = await registrarSolicitudArco(new FormData(form));
    setEnviando(false);
    if (r.error) {
      setError(r.error);
      return;
    }
    form.reset();
    router.refresh();
  }

  return (
    <form onSubmit={enviar} className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface p-5">
      <div className="flex min-w-[220px] flex-1 flex-col gap-2">
        <label htmlFor="arco-titular" className="text-sm font-semibold">Titular (quién la presenta)</label>
        <input id="arco-titular" name="titular" required maxLength={200} className={`${campo} h-[46px]`} />
      </div>
      <div className="flex min-w-[200px] flex-1 flex-col gap-2">
        <label htmlFor="arco-contacto" className="text-sm font-semibold">Medio para responderle</label>
        <input id="arco-contacto" name="contacto" maxLength={200} placeholder="Correo o teléfono" className={`${campo} h-[46px]`} />
      </div>
      <div className="flex min-w-[170px] flex-col gap-2">
        <label htmlFor="arco-tipo" className="text-sm font-semibold">Derecho</label>
        <select id="arco-tipo" name="tipo" required defaultValue="" className={`${campo} h-[46px]`}>
          <option value="" disabled>Elige uno</option>
          {Object.entries(TIPOS_ARCO).map(([clave, nombre]) => <option key={clave} value={clave}>{nombre}</option>)}
        </select>
      </div>
      <div className="flex min-w-[170px] flex-col gap-2">
        <label htmlFor="arco-recibida" className="text-sm font-semibold">Recibida el</label>
        <input id="arco-recibida" name="recibida_el" type="date" required defaultValue={hoy} max={hoy} className={`${campo} h-[46px]`} />
      </div>
      <div className="flex min-w-[220px] flex-col gap-2">
        <label htmlFor="arco-cliente" className="text-sm font-semibold">Cliente relacionado (opcional)</label>
        <select id="arco-cliente" name="cliente_id" defaultValue="" className={`${campo} h-[46px]`}>
          <option value="">Ninguno</option>
          {clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
      </div>
      <div className="flex basis-full flex-col gap-2">
        <label htmlFor="arco-descripcion" className="text-sm font-semibold">Qué pide</label>
        <textarea id="arco-descripcion" name="descripcion" required maxLength={2000} rows={3} className={`${campo} py-2.5`} />
      </div>
      <button
        type="submit"
        disabled={enviando}
        className="h-[46px] rounded-lg bg-accent px-5 text-sm font-semibold text-white enabled:hover:bg-accent-hover disabled:opacity-60"
      >
        {enviando ? "Registrando…" : "Registrar solicitud"}
      </button>
      <p className="m-0 basis-full text-sm text-text-muted">
        La fecha límite de respuesta se calcula sola: 20 días hábiles después de la recepción.
      </p>
      {error && <p role="alert" className="m-0 basis-full text-sm font-semibold text-warn-soft-text">{error}</p>}
    </form>
  );
}

// Cambio de estado y resolución de una solicitud abierta.
export function ActualizarSolicitudArco({ id, estado, resolucion, hoy }: { id: string; estado: string; resolucion: string | null; hoy: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setEnviando(true);
    const r = await actualizarSolicitudArco(id, new FormData(e.currentTarget));
    setEnviando(false);
    if (r.error) setError(r.error);
    else router.refresh();
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-[13px] font-semibold">
          Estado
          <select name="estado" defaultValue={estado} className={`${campo} h-10 font-normal`}>
            {Object.entries(ESTADOS_ARCO).map(([clave, nombre]) => <option key={clave} value={clave}>{nombre}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[13px] font-semibold">
          Respondida el
          <input name="respondida_el" type="date" defaultValue={hoy} max={hoy} className={`${campo} h-10 font-normal`} />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-[13px] font-semibold">
        Resolución (obligatoria para resolver)
        <textarea name="resolucion" defaultValue={resolucion ?? ""} maxLength={2000} rows={2} className={`${campo} py-2 font-normal`} />
      </label>
      <button
        type="submit"
        disabled={enviando}
        className="h-9 w-fit rounded-lg border border-[#8A96A3] bg-surface px-3 text-sm font-semibold disabled:opacity-60"
      >
        {enviando ? "Guardando…" : "Guardar"}
      </button>
      {error && <span role="alert" className="text-sm font-semibold text-warn-soft-text">{error}</span>}
    </form>
  );
}
