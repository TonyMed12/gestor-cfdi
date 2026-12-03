"use client";

import { useState } from "react";
import { Boton } from "@/components/ui/Boton";
import { CampoArea, CampoSeleccion } from "@/components/ui/Campo";
import { DialogoConfirmacion } from "@/components/ui/Dialogo";
import { avisar } from "@/components/ui/Toast";
import { asignarArchivo, descartarArchivo, urlArchivoEntrada } from "./acciones";

// T4: botones de un archivo sin cliente. "Descargar" sirve para consultarlo; asignar y descartar, solo si decide.
export function AccionesSinCliente({
  id, nombre, clientes, decide, descartado = false,
}: {
  id: string; nombre: string; clientes: { id: string; razonSocial: string }[]; decide: boolean; descartado?: boolean;
}) {
  const [abierto, setAbierto] = useState<"" | "asignar" | "descartar">("");
  const [cliente, setCliente] = useState("");
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  const cerrar = () => { setAbierto(""); setError(""); setCliente(""); setMotivo(""); };

  async function descargar() {
    const r = await urlArchivoEntrada(id);
    if (!r.url) return avisar(r.error ?? "No se pudo abrir el archivo.", "error");
    window.location.assign(r.url);
  }

  async function asignar() {
    setError("");
    setEnviando(true);
    try {
      const r = await asignarArchivo(id, cliente);
      if (!r.ok) return setError(r.texto);
      avisar(r.texto);
      cerrar();
    } catch {
      setError("No se pudo asignar; es necesario volver a intentarlo.");
    } finally {
      setEnviando(false);
    }
  }

  async function descartar() {
    setError("");
    setEnviando(true);
    const r = await descartarArchivo(id, motivo);
    setEnviando(false);
    if (r.error) return setError(r.error);
    avisar(`Se descartó ${nombre}.`);
    cerrar();
  }

  return (
    <>
      <Boton variante="sutil" tamano="sm" onClick={() => void descargar()} aria-label={`Descargar ${nombre}`}>
        Descargar
      </Boton>
      {decide && !descartado && (
        <>
          <Boton variante="secundario" tamano="sm" onClick={() => setAbierto("asignar")} aria-label={`Asignar ${nombre} a un cliente`}>
            Asignar a un cliente
          </Boton>
          <Boton variante="peligro-sutil" tamano="sm" onClick={() => setAbierto("descartar")} aria-label={`Descartar ${nombre}`}>
            Descartar
          </Boton>

          <DialogoConfirmacion
            abierto={abierto === "asignar"}
            titulo={`Asignar "${nombre}" a un cliente`}
            textoConfirmar="Asignar y leer"
            cargando={enviando}
            error={abierto === "asignar" ? error || undefined : undefined}
            alConfirmar={() => (cliente ? void asignar() : setError("Debe elegirse un cliente."))}
            alCancelar={cerrar}
          >
            <p className="m-0">El archivo pasa al repositorio del cliente y se vuelve a leer. Su RFC debe corresponder.</p>
            <CampoSeleccion id={`asignar-${id}`} etiqueta="Cliente" value={cliente} onChange={(e) => setCliente(e.target.value)}>
              <option value="">Elegir un cliente</option>
              {clientes.map((c) => <option key={c.id} value={c.id}>{c.razonSocial}</option>)}
            </CampoSeleccion>
          </DialogoConfirmacion>

          <DialogoConfirmacion
            abierto={abierto === "descartar"}
            titulo={`¿Descartar "${nombre}"?`}
            textoConfirmar="Sí, descartar"
            peligro
            cargando={enviando}
            error={abierto === "descartar" ? error || undefined : undefined}
            alConfirmar={() => void descartar()}
            alCancelar={cerrar}
          >
            <p className="m-0">Saldrá de &quot;Sin cliente&quot;. El archivo no se borra: se puede consultar en &quot;Descartados&quot;.</p>
            <CampoArea id={`motivo-${id}`} etiqueta="Motivo" value={motivo} maxLength={300} onChange={(e) => setMotivo(e.target.value)} />
          </DialogoConfirmacion>
        </>
      )}
    </>
  );
}
