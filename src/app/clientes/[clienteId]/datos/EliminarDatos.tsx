"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MOTIVO_MAXIMO, MOTIVO_MINIMO, revisarConfirmacion } from "@/lib/eliminacion";
import { eliminarDatosCliente } from "./acciones";

const campo = "rounded-lg border border-[#8A96A3] bg-surface px-3.5 text-[15px]";

// Confirmación fuerte para eliminar los datos de un cliente (D5): escribir su RFC y, si hay facturas en retención
// (L5), declarar que el cliente lo pidió y por qué. El servidor y la base vuelven a revisarlo todo.
export function EliminarDatos({
  clienteId,
  razonSocial,
  rfc,
  facturasEnRetencion,
  puedeEliminar,
}: {
  clienteId: string;
  razonSocial: string;
  rfc: string;
  facturasEnRetencion: number;
  puedeEliminar: boolean; // hay una exportación completa y vigente
}) {
  const router = useRouter();
  const [rfcEscrito, setRfcEscrito] = useState("");
  const [aSolicitud, setASolicitud] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function eliminar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    const revision = revisarConfirmacion({
      rfcEscrito, rfcCliente: rfc, aSolicitudDelCliente: aSolicitud, motivo, facturasEnRetencion,
    });
    if (!revision.ok) {
      setError(revision.error);
      return;
    }
    if (!window.confirm(`Se van a eliminar todos los datos de ${razonSocial}. Esto no se puede deshacer. ¿Continuar?`)) return;
    setEnviando(true);
    const r = await eliminarDatosCliente(clienteId, rfcEscrito, aSolicitud, motivo);
    setEnviando(false);
    if (r.error) {
      setError(r.error);
      return;
    }
    router.push("/clientes/eliminados");
    router.refresh();
  }

  return (
    <form onSubmit={eliminar} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <label htmlFor="rfc-confirmar" className="text-sm font-semibold">
          Para confirmar, escribe el RFC del cliente ({rfc})
        </label>
        <input
          id="rfc-confirmar"
          value={rfcEscrito}
          onChange={(e) => setRfcEscrito(e.target.value)}
          autoComplete="off"
          required
          className={`${campo} h-[46px] max-w-[280px] font-mono uppercase`}
        />
      </div>

      <label className="flex items-start gap-2.5 text-[15px]">
        <input
          type="checkbox"
          checked={aSolicitud}
          onChange={(e) => setASolicitud(e.target.checked)}
          className="mt-1 size-4"
        />
        <span>
          Declaro que el cliente pidió el borrado de sus datos al terminar la relación con el despacho.
          {facturasEnRetencion > 0 && (
            <span className="block text-sm text-text-muted">
              Obligatorio: hay {facturasEnRetencion.toLocaleString("es-MX")} factura(s) en retención de cinco años.
            </span>
          )}
        </span>
      </label>

      <div className="flex flex-col gap-2">
        <label htmlFor="motivo-eliminar" className="text-sm font-semibold">
          Motivo{facturasEnRetencion > 0 ? ` (mínimo ${MOTIVO_MINIMO} caracteres)` : " (opcional)"}
        </label>
        <textarea
          id="motivo-eliminar"
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          maxLength={MOTIVO_MAXIMO}
          rows={3}
          placeholder="Por ejemplo: el cliente terminó el contrato y pidió por escrito el borrado el 3 de diciembre."
          className={`${campo} max-w-[640px] py-2.5`}
        />
        <span className="text-sm text-text-muted">Queda en la bitácora junto con tu nombre y la fecha.</span>
      </div>

      {error && (
        <p role="alert" className="m-0 text-sm font-semibold text-warn-soft-text">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={enviando || !puedeEliminar}
        className="h-[46px] w-fit rounded-lg border border-[#B42318] bg-surface px-5 text-sm font-semibold text-[#B42318] disabled:opacity-60"
      >
        {enviando ? "Eliminando…" : "Eliminar los datos del cliente"}
      </button>
      {!puedeEliminar && (
        <p className="m-0 text-sm text-text-muted">
          Primero descarga la exportación completa (arriba) y vuelve a cargar esta página.
        </p>
      )}
    </form>
  );
}
