"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Boton } from "@/components/ui/Boton";
import { CampoSeleccion, ErrorCampo } from "@/components/ui/Campo";
import { DialogoConfirmacion } from "@/components/ui/Dialogo";
import { avisar } from "@/components/ui/Toast";
import { consultarUsoCategoria, eliminarCategoria, type UsoCategoria } from "./acciones";

// T16: antes de borrar se dice quién la usa; si está en uso hay que elegir a dónde pasa.
export function BorrarCategoria({ id, nombre, destinos }: { id: string; nombre: string; destinos: { id: string; nombre: string }[] }) {
  const router = useRouter();
  const [uso, setUso] = useState<UsoCategoria | null>(null);
  const [destino, setDestino] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function preguntar() {
    setError("");
    setDestino("");
    setEnviando(true);
    const r = await consultarUsoCategoria(id);
    setEnviando(false);
    if (!r.uso) return setError(r.error ?? "No se pudo revisar el uso de la categoría.");
    if (r.uso.fijas > 0) {
      return setError(`No se puede borrar: la usan ${r.uso.fijas} factura(s) aprobadas o de meses cerrados, y esas no se cambian.`);
    }
    setUso(r.uso);
  }

  const enUso = uso ? uso.pendientes + uso.claves + uso.reglas > 0 : false;

  async function borrar() {
    if (enUso && !destino) return setError("Debe elegirse a qué categoría pasa lo que la utiliza.");
    setEnviando(true);
    const r = await eliminarCategoria(id, destino || undefined);
    setEnviando(false);
    if (r.error) return setError(r.error);
    setUso(null);
    avisar(`Se borró la categoría "${nombre}".`);
    router.refresh();
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      <Boton variante="peligro-sutil" tamano="sm" cargando={enviando && !uso} onClick={preguntar}>
        Borrar categoría
      </Boton>
      {error && !uso && <ErrorCampo>{error}</ErrorCampo>}
      <DialogoConfirmacion
        abierto={uso !== null}
        titulo={`¿Borrar la categoría "${nombre}"?`}
        textoConfirmar="Sí, borrar la categoría"
        peligro
        cargando={enviando}
        error={error || undefined}
        alConfirmar={borrar}
        alCancelar={() => { setUso(null); setError(""); }}
      >
        {uso && enUso ? (
          <>
            <p className="m-0">
              La usan {uso.pendientes} factura(s) sin aprobar, {uso.claves} clave(s) del SAT y {uso.reglas} regla(s).
            </p>
            <CampoSeleccion id={`destino-${id}`} etiqueta="Pasarlo todo a" value={destino} onChange={(e) => setDestino(e.target.value)}>
              <option value="">Elegir una categoría</option>
              {destinos.filter((d) => d.id !== id).map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
            </CampoSeleccion>
          </>
        ) : (
          <p className="m-0">Ningún registro la utiliza. No se puede deshacer.</p>
        )}
      </DialogoConfirmacion>
    </div>
  );
}
