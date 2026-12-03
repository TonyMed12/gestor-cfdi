"use client";

import { useState, useSyncExternalStore } from "react";
import { IconoRecargar } from "@/components/Iconos";
import { Aviso, BandaResultado } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { DialogoConfirmacion } from "@/components/ui/Dialogo";
import { Insignia } from "@/components/ui/Insignia";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { generarEnlaceEnvio } from "./acciones";

// window solo existe en el navegador. En el servidor el origen queda vacío y React lo completa
// al hidratar, sin desajuste entre lo que dibuja el servidor y el navegador.
const sinSuscripcion = () => () => {};
const origenNavegador = () => window.location.origin;
const origenServidor = () => "";

type Enlace = { token: string; venceEn: string };

const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });

export function EnlaceEnvio({ clienteId, enlaceInicial }: {
  clienteId: string;
  enlaceInicial: Enlace | null;
}) {
  const [enlace, setEnlace] = useState<Enlace | null>(enlaceInicial);
  // Solo existe en esta pantalla, justo después de generarla.
  const [contrasenaNueva, setContrasenaNueva] = useState<string | null>(null);
  const [mostrarContrasena, setMostrarContrasena] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [copiado, setCopiado] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  const origen = useSyncExternalStore(sinSuscripcion, origenNavegador, origenServidor);
  const url = enlace ? `${origen}/enviar/${enlace.token}` : "";

  async function generar() {
    setConfirmando(false);
    setError("");
    setEnviando(true);
    const resultado = await generarEnlaceEnvio(clienteId);
    setEnviando(false);
    if (resultado.error || !resultado.token || !resultado.contrasena || !resultado.venceEn) {
      return setError(resultado.error ?? "No se pudo generar el enlace. Es necesario intentarlo de nuevo.");
    }
    setEnlace({ token: resultado.token, venceEn: resultado.venceEn });
    setContrasenaNueva(resultado.contrasena);
    setMostrarContrasena(false);
    setCopiado("");
  }

  async function copiar(texto: string, cual: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setError("");
      setCopiado(cual);
    } catch {
      setError("No se pudo copiar. El texto puede seleccionarse y copiarse a mano.");
    }
  }

  return (
    <Tarjeta
      titulo="Enlace de envío"
      descripcion="Página para que el cliente cargue sus facturas XML sin crear cuenta, con el enlace y una contraseña temporal."
      acciones={enlace ? <Insignia tono="exito">Vigente hasta el {fecha(enlace.venceEn)}</Insignia> : <Insignia tono="neutro">Sin enlace</Insignia>}
    >
      {enlace ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">1. Enviar este enlace al cliente</span>
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 rounded-control bg-surface-muted px-3 py-2.5 font-mono text-sm break-all">{url}</code>
            <Boton variante="secundario" tamano="sm" onClick={() => copiar(url, "enlace")} aria-label="Copiar el enlace de envío">
              {copiado === "enlace" ? "Copiado" : "Copiar enlace"}
            </Boton>
          </div>
        </div>
      ) : (
        <p className="m-0 text-sm text-text-muted">
          Aún no se ha generado un enlace para este cliente. Al generarlo se mostrarán el enlace y su contraseña temporal.
        </p>
      )}

      {contrasenaNueva ? (
        <Aviso tono="aviso" titulo="2. Compartir la contraseña temporal por un medio distinto al enlace">
          <div className="flex flex-wrap items-center gap-2">
            <code className="rounded-control border border-border bg-surface px-3 py-2 font-mono text-subtitle tracking-widest">
              {mostrarContrasena ? contrasenaNueva : "•".repeat(contrasenaNueva.length)}
            </code>
            <Boton variante="secundario" tamano="sm" onClick={() => setMostrarContrasena((v) => !v)} aria-pressed={mostrarContrasena}>
              {mostrarContrasena ? "Ocultar" : "Mostrar"}
            </Boton>
            <Boton variante="secundario" tamano="sm" onClick={() => copiar(contrasenaNueva, "contrasena")} aria-label="Copiar la contraseña temporal">
              {copiado === "contrasena" ? "Copiada" : "Copiar contraseña"}
            </Boton>
          </div>
          <span>Se muestra una sola vez: si se sale de esta página sin copiarla, será necesario generar un enlace nuevo.</span>
        </Aviso>
      ) : (
        enlace && (
          <p className="m-0 text-sm text-text-muted">
            2. La contraseña temporal solo se mostró al generar el enlace. Si el cliente la perdió, debe generarse un enlace nuevo.
          </p>
        )
      )}

      <div>
        <Boton
          variante={enlace ? "secundario" : "primario"}
          onClick={() => (enlace ? setConfirmando(true) : generar())}
          cargando={enviando}
          textoCargando="Generando…"
          icono={enlace ? <IconoRecargar size={16} /> : undefined}
        >
          {enlace ? "Generar nuevo enlace" : "Generar enlace"}
        </Boton>
      </div>

      <BandaResultado error={error} />

      <DialogoConfirmacion
        abierto={confirmando}
        titulo="¿Generar un enlace y una contraseña nuevos?"
        textoConfirmar="Sí, generar"
        alConfirmar={generar}
        alCancelar={() => setConfirmando(false)}
      >
        <p className="m-0">
          El enlace y la contraseña actuales dejarán de funcionar. Los nuevos deberán enviarse al cliente.
        </p>
      </DialogoConfirmacion>
    </Tarjeta>
  );
}
