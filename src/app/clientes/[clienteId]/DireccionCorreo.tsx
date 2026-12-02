"use client";

import { useState } from "react";
import { IconoRecargar } from "@/components/Iconos";
import { BandaResultado } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { DialogoConfirmacion } from "@/components/ui/Dialogo";
import { generarDireccionCorreo } from "./acciones-correo";

// J2: dirección de correo del cliente, con copiar y regenerar. Solo la ven administrador y contador.
export function DireccionCorreo({ clienteId, direccionInicial, puedeGenerar }: {
  clienteId: string;
  direccionInicial: string | null;
  puedeGenerar: boolean; // false si falta configurar el dominio
}) {
  const [direccion, setDireccion] = useState(direccionInicial);
  const [confirmando, setConfirmando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");

  async function generar() {
    setConfirmando(false);
    setError("");
    setEnviando(true);
    const resultado = await generarDireccionCorreo(clienteId);
    setEnviando(false);
    if (resultado.error || !resultado.direccion) {
      return setError(resultado.error ?? "No se pudo generar la dirección. Intenta de nuevo.");
    }
    setDireccion(resultado.direccion);
    setCopiado(false);
  }

  async function copiar() {
    if (!direccion) return;
    try {
      await navigator.clipboard.writeText(direccion);
      setError("");
      setCopiado(true);
    } catch {
      setError("No se pudo copiar. Selecciona la dirección y cópiala a mano.");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {direccion ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">Dirección para este cliente</span>
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 rounded-control bg-surface-muted px-3 py-2.5 font-mono text-sm break-all">{direccion}</code>
            <Boton variante="secundario" tamano="sm" onClick={copiar} aria-label="Copiar la dirección de correo">
              {copiado ? "Copiada" : "Copiar dirección"}
            </Boton>
          </div>
          <span className="text-small text-text-muted">
            Dásela al cliente o a sus proveedores: lo que manden adjunto a esta dirección llega aquí.
          </span>
        </div>
      ) : (
        <p className="m-0 text-sm text-text-muted">Aún no se ha generado una dirección para este cliente.</p>
      )}

      {puedeGenerar && (
        <div>
          <Boton
            variante={direccion ? "secundario" : "primario"}
            onClick={() => (direccion ? setConfirmando(true) : generar())}
            cargando={enviando}
            textoCargando="Generando…"
            icono={direccion ? <IconoRecargar size={16} /> : undefined}
          >
            {direccion ? "Generar nueva dirección" : "Generar dirección"}
          </Boton>
        </div>
      )}

      <BandaResultado error={error} />

      <DialogoConfirmacion
        abierto={confirmando}
        titulo="¿Generar una dirección nueva?"
        textoConfirmar="Sí, generar"
        alConfirmar={generar}
        alCancelar={() => setConfirmando(false)}
      >
        <p className="m-0">
          La dirección actual dejará de recibir facturas: lo que se envíe a ella se descartará. Tendrás que dar la nueva a
          quien mande facturas.
        </p>
      </DialogoConfirmacion>
    </div>
  );
}
