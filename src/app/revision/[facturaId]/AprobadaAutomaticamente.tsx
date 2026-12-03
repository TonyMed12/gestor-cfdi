"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Aviso } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { CampoArea } from "@/components/ui/Campo";
import { avisar } from "@/components/ui/Toast";
import { MOTIVO_MAXIMO, MOTIVO_MINIMO } from "@/lib/cierre";
import { fechaHoraMx } from "@/lib/formato";
import { devolverARevision } from "./acciones";

// O-17: aviso de que la factura se aprobó sola y, con el periodo abierto, la opción de devolverla a revisión.
export function AprobadaAutomaticamente({ facturaId, en, puedeDevolver }: { facturaId: string; en: string; puedeDevolver: boolean }) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function devolver() {
    setError("");
    setEnviando(true);
    const r = await devolverARevision(facturaId, motivo);
    setEnviando(false);
    if (r.error) return setError(r.error);
    avisar("La factura regresó a revisión. Quedó en la bitácora.");
    router.refresh();
  }

  return (
    <Aviso tono="info" titulo="Aprobada automáticamente">
      <p className="m-0">El sistema la aprobó el {fechaHoraMx(en)} porque cumplía todas las condiciones de bajo riesgo.</p>
      {puedeDevolver && !abierto && (
        <div>
          <Boton variante="secundario" tamano="sm" onClick={() => setAbierto(true)}>Devolver a revisión</Boton>
        </div>
      )}
      {puedeDevolver && abierto && (
        <div className="flex flex-col gap-3">
          <CampoArea
            id="motivo-devolver" etiqueta="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)}
            maxLength={MOTIVO_MAXIMO} rows={2} ayuda={`Al menos ${MOTIVO_MINIMO} letras.`} error={error || undefined}
          />
          <div className="flex flex-wrap gap-2">
            <Boton tamano="sm" onClick={devolver} cargando={enviando} textoCargando="Devolviendo…" disabled={motivo.trim().length < MOTIVO_MINIMO}>
              Devolver a revisión
            </Boton>
            <Boton tamano="sm" variante="sutil" onClick={() => setAbierto(false)} disabled={enviando}>Cancelar</Boton>
          </div>
        </div>
      )}
    </Aviso>
  );
}
