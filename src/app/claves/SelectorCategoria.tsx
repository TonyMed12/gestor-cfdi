"use client";

import { useState } from "react";
import { guardarClaveCategoria } from "./acciones";
import { IconoAlerta, IconoCheck } from "@/components/Iconos";
import { Boton } from "@/components/ui/Boton";
import { clasesControl, ErrorCampo } from "@/components/ui/Campo";

type Opcion = { id: string; nombre: string };

// Al cambiar la opción se guarda sola. Vacío = sin categoría.
// Si la categoría es una sugerencia automática, "Confirmar" la guarda tal cual como asignada a mano.
export function SelectorCategoria({
  clave,
  categoriaId,
  opciones,
  sugerida = false,
  aviso,
}: {
  clave: string;
  categoriaId: string | null;
  opciones: Opcion[];
  sugerida?: boolean;
  aviso?: string;
}) {
  const [valor, setValor] = useState(categoriaId ?? "");
  const [porConfirmar, setPorConfirmar] = useState(sugerida);
  const [guardando, setGuardando] = useState(false);
  const [guardada, setGuardada] = useState(false);
  const [error, setError] = useState("");

  async function guardar(nuevo: string) {
    const anterior = valor;
    const anteriorPorConfirmar = porConfirmar;
    setValor(nuevo);
    setPorConfirmar(false);
    setError("");
    setGuardada(false);
    setGuardando(true);
    const resultado = await guardarClaveCategoria(clave, nuevo);
    setGuardando(false);
    if (resultado.error) {
      setValor(anterior);
      setPorConfirmar(anteriorPorConfirmar);
      setError(resultado.error);
      return;
    }
    setGuardada(true);
  }

  const nombreSugerida = opciones.find((o) => o.id === valor)?.nombre;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label={`Categoría de la clave ${clave}`}
          value={valor}
          disabled={guardando}
          onChange={(e) => guardar(e.target.value)}
          className={clasesControl({ compacto: true, invalido: Boolean(error), className: "w-auto min-w-[240px] px-2.5" })}
        >
          <option value="">Sin categoría</option>
          {opciones.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nombre}
            </option>
          ))}
        </select>
        {porConfirmar && valor !== "" && (
          <Boton
            tamano="sm"
            cargando={guardando}
            textoCargando="Guardando…"
            onClick={() => guardar(valor)}
            aria-label={`Confirmar "${nombreSugerida ?? "la sugerencia"}" para la clave ${clave}`}
            icono={<IconoCheck size={16} />}
          >
            Confirmar
          </Boton>
        )}
      </div>
      {/* Siempre montada: anuncia "Guardando" y "Guardada" sin mover el foco. */}
      <span aria-live="polite" className="text-small text-text-muted empty:hidden">
        {guardando ? "Guardando…" : guardada && !error ? (
          <span className="inline-flex items-center gap-1 font-medium text-success-text">
            <IconoCheck size={14} />
            Guardada
          </span>
        ) : null}
      </span>
      {porConfirmar && !error && (
        <span className="text-small text-text-muted">Sugerida automáticamente. Puede confirmarse o cambiarse.</span>
      )}
      {aviso && !error && (
        <span className="flex max-w-[360px] items-start gap-1 text-small font-medium text-warn-text">
          <span className="mt-0.5">
            <IconoAlerta size={14} />
          </span>
          {aviso}
        </span>
      )}
      {error && <ErrorCampo>{error}</ErrorCampo>}
    </div>
  );
}
