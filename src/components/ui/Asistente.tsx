"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { IconoFlechaDerecha, IconoFlechaIzquierda } from "@/components/Iconos";
import { Aviso } from "./Aviso";
import { Boton } from "./Boton";
import { IndicadorPasos } from "./Pasos";

// Lo que devuelve la acción de un paso: nada o true = avanzar; false = quedarse; texto = quedarse y mostrarlo como error.
type Respuesta = void | boolean | string;

export type PasoAsistente = {
  id: string;
  titulo: string; // corto, para el indicador: "Elegir"
  encabezado?: string; // frase del paso: "Elige los archivos que vas a subir"
  descripcion?: ReactNode; // qué se hace en este paso
  contenido: ReactNode;
  puedeSeguir?: boolean; // false deshabilita "Siguiente" (por defecto true)
  motivoBloqueo?: string; // por qué no se puede seguir; se muestra junto al botón
  textoSiguiente?: string; // por defecto "Siguiente"
  alSiguiente?: () => Respuesta | Promise<Respuesta>; // se ejecuta antes de avanzar (guardar, validar)
  sinAtras?: boolean; // este paso no permite volver (lo anterior ya no se puede deshacer)
};

// Asistente por pasos (wizard) para tareas de varios pasos: subir archivos, cerrar un periodo, dar de alta
// un cliente. Muestra el progreso, el texto de cada paso, Atrás/Siguiente y, al terminar, un resumen final.
//
// Por defecto lleva él mismo la cuenta del paso. Para controlarlo desde fuera pasa `paso` y `alCambiarPaso`.
export function Asistente({
  titulo,
  pasos,
  paso,
  alCambiarPaso,
  textoTerminar = "Terminar",
  alTerminar,
  resumen,
  alCancelar,
  textoCancelar = "Cancelar",
  iconoCancelar,
  peligro = false,
}: {
  titulo: string; // nombre de la tarea: "Cerrar el periodo de octubre 2026"
  pasos: PasoAsistente[];
  paso?: number;
  alCambiarPaso?: (paso: number) => void;
  textoTerminar?: string; // botón del último paso: di la acción ("Cerrar el periodo"), no "Aceptar"
  alTerminar?: () => Respuesta | Promise<Respuesta>;
  resumen?: ReactNode; // se muestra al terminar: qué se hizo y qué sigue
  alCancelar?: () => void;
  textoCancelar?: string;
  iconoCancelar?: ReactNode;
  peligro?: boolean; // true: terminar borra o no se puede deshacer (el botón del último paso va en rojo)
}) {
  const [interno, setInterno] = useState(0);
  const [terminado, setTerminado] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const encabezado = useRef<HTMLHeadingElement>(null);
  const primeraVez = useRef(true);

  const indice = Math.min(paso ?? interno, pasos.length - 1);
  const actual = pasos[indice];
  const ultimo = indice === pasos.length - 1;

  // Al cambiar de paso, el foco va al encabezado del paso nuevo: quien usa teclado o lector sabe dónde quedó.
  useEffect(() => {
    if (primeraVez.current) {
      primeraVez.current = false;
      return;
    }
    encabezado.current?.focus();
  }, [indice, terminado]);

  function ir(a: number) {
    setError("");
    if (paso === undefined) setInterno(a);
    alCambiarPaso?.(a);
  }

  async function seguir() {
    setError("");
    const accion = ultimo ? (alTerminar ?? actual.alSiguiente) : actual.alSiguiente;
    if (accion) {
      setOcupado(true);
      let r: Respuesta;
      try {
        r = await accion();
      } catch {
        r = "Algo salió mal. Es necesario volver a intentarlo.";
      }
      setOcupado(false);
      if (typeof r === "string") return setError(r);
      if (r === false) return;
    }
    if (ultimo) setTerminado(true);
    else ir(indice + 1);
  }

  return (
    <section aria-label={titulo} className="flex flex-col rounded-card border border-border bg-surface shadow-card">
      <div className="flex flex-col gap-3 border-b border-border px-5 py-4">
        <h2 className="m-0 text-subtitle font-semibold">{titulo}</h2>
        <IndicadorPasos pasos={pasos} actual={indice} terminado={terminado} etiqueta={`Pasos de: ${titulo}`} />
      </div>

      {terminado && resumen ? (
        <div className="flex flex-col gap-4 p-5">
          <h3 ref={encabezado} tabIndex={-1} className="m-0 text-title font-semibold outline-none">
            Listo
          </h3>
          {resumen}
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-4 p-5">
            <div className="flex flex-col gap-1">
              <span className="text-small font-semibold text-text-muted">
                Paso {indice + 1} de {pasos.length}
              </span>
              <h3 ref={encabezado} tabIndex={-1} className="m-0 text-title font-semibold outline-none">
                {actual.encabezado ?? actual.titulo}
              </h3>
              {actual.descripcion && <p className="m-0 text-sm text-text-muted">{actual.descripcion}</p>}
            </div>
            {actual.contenido}
            {error && <Aviso tono="error" compacto>{error}</Aviso>}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface-muted px-5 py-3.5 rounded-b-card">
            <div className="flex flex-wrap items-center gap-2">
              {indice > 0 && !actual.sinAtras && (
                <Boton variante="secundario" onClick={() => ir(indice - 1)} disabled={ocupado} icono={<IconoFlechaIzquierda size={16} />}>
                  Atrás
                </Boton>
              )}
              {alCancelar && (
                <Boton variante="sutil" icono={iconoCancelar} onClick={alCancelar} disabled={ocupado}>
                  {textoCancelar}
                </Boton>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {actual.puedeSeguir === false && actual.motivoBloqueo && (
                <span id={`bloqueo-${actual.id}`} className="text-small text-text-muted">
                  {actual.motivoBloqueo}
                </span>
              )}
              <Boton
                variante={ultimo && peligro ? "peligro" : "primario"}
                onClick={seguir}
                disabled={actual.puedeSeguir === false}
                cargando={ocupado}
                aria-describedby={actual.puedeSeguir === false && actual.motivoBloqueo ? `bloqueo-${actual.id}` : undefined}
                iconoFinal={ultimo ? undefined : <IconoFlechaDerecha size={16} />}
              >
                {ultimo ? textoTerminar : (actual.textoSiguiente ?? "Siguiente")}
              </Boton>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
