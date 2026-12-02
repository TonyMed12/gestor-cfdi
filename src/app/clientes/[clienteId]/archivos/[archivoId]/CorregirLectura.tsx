"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { confirmarLecturaArchivo, corregirCampoLectura } from "./acciones";

export type CampoEnPantalla = {
  campo: string;
  etiqueta: string;
  ayuda: string;
  mono: boolean;
  valor: string;
  // null: no hay confianza guardada para este campo.
  confianza: number | null;
  baja: boolean;
  pendiente: boolean;
  motivo: string | null;
  corregido: { nombre: string; en: string; anterior: string | null } | null;
};

const fecha = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City" });

// E6: campos leídos con su confianza. Los de confianza baja van marcados; quien tiene permiso los corrige aquí,
// con el documento original al lado. Cada corrección queda con autor y fecha.
export function CorregirLectura({
  archivoId, campos, puedeCorregir, periodoCerrado, porConfirmar,
}: {
  archivoId: string;
  campos: CampoEnPantalla[];
  puedeCorregir: boolean;
  // La factura ya está decidida en un periodo cerrado: cada cambio pide motivo (D4).
  periodoCerrado: boolean;
  // Motivo por el que la factura está "por confirmar"; null si no lo está.
  porConfirmar: string | null;
}) {
  const router = useRouter();
  const [editando, setEditando] = useState<string | null>(null);
  const [valor, setValor] = useState("");
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");

  function abrir(c: CampoEnPantalla) {
    setEditando(c.campo);
    setValor(c.valor);
    setError("");
    setAviso("");
  }

  async function guardar(c: CampoEnPantalla) {
    setEnviando(true);
    setError("");
    const r = await corregirCampoLectura(archivoId, c.campo, valor, periodoCerrado ? motivo : undefined);
    setEnviando(false);
    if (r.error) {
      setError(r.error);
      return;
    }
    setEditando(null);
    setAviso(`${c.etiqueta}: corrección guardada.`);
    router.refresh();
  }

  async function confirmar() {
    setEnviando(true);
    setError("");
    const r = await confirmarLecturaArchivo(archivoId);
    setEnviando(false);
    if (r.error) {
      setError(r.error);
      return;
    }
    setAviso("Lectura confirmada: la factura ya se puede revisar y aprobar.");
    router.refresh();
  }

  const bajos = campos.filter((c) => c.baja).length;

  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-[14px] text-text-muted">
        {bajos > 0
          ? `${bajos} ${bajos === 1 ? "campo necesita" : "campos necesitan"} revisión (confianza baja o sin leer). Compáralos con el documento.`
          : "Todos los campos se leyeron con confianza alta."}
      </p>

      {periodoCerrado && puedeCorregir && (
        <label className="flex flex-col gap-1 rounded-xl border border-border bg-warn-soft px-4 py-3 text-[14px] text-warn-soft-text">
          <strong>El periodo de esta factura está cerrado.</strong>
          <span>Para corregir un dato escribe el motivo del cambio (queda en la bitácora):</span>
          <input
            type="text" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300}
            className="h-10 rounded-lg border border-border bg-surface px-3 text-[14px] text-text"
            aria-label="Motivo del cambio en periodo cerrado"
          />
        </label>
      )}

      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {campos.map((c) => (
          <li
            key={c.campo}
            className={`flex flex-col gap-1.5 rounded-xl border px-4 py-3 ${c.baja ? "border-warn-soft-text bg-warn-soft" : "border-border bg-bg"}`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-[13px] font-semibold text-text-muted">{c.etiqueta}</span>
              <span className={`text-[13px] font-semibold ${c.baja ? "text-warn-soft-text" : "text-text-muted"}`}>
                {c.corregido
                  ? "Corregido"
                  : c.pendiente
                    ? "PENDIENTE: no se leyó"
                    : c.confianza === null
                      ? "Sin medida de confianza"
                      : `Confianza ${c.confianza} %${c.baja ? " · baja" : ""}`}
              </span>
            </div>

            {editando === c.campo ? (
              <form
                className="flex flex-col gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void guardar(c);
                }}
              >
                <input
                  type="text" value={valor} onChange={(e) => setValor(e.target.value)} autoFocus
                  aria-label={c.etiqueta} aria-describedby={`ayuda-${c.campo}`}
                  className={`h-10 rounded-lg border border-border bg-surface px-3 text-[14px] ${c.mono ? "font-mono" : ""}`}
                />
                <span id={`ayuda-${c.campo}`} className="text-[13px] text-text-muted">{c.ayuda}</span>
                <div className="flex gap-2">
                  <button
                    type="submit" disabled={enviando}
                    className="h-9 rounded-lg bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-hover disabled:opacity-60"
                  >
                    {enviando ? "Guardando…" : "Guardar corrección"}
                  </button>
                  <button
                    type="button" onClick={() => setEditando(null)} disabled={enviando}
                    className="h-9 rounded-lg border border-border px-4 text-sm font-semibold"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`break-all text-[15px] ${c.mono ? "font-mono text-[14px]" : ""}`}>{c.valor || "—"}</span>
                {puedeCorregir && (
                  <button
                    type="button" onClick={() => abrir(c)}
                    className="text-sm font-semibold text-accent hover:underline"
                    aria-label={`Corregir ${c.etiqueta}`}
                  >
                    Corregir
                  </button>
                )}
              </div>
            )}

            {c.motivo && !c.corregido && <span className="text-[13px] text-warn-soft-text">Motivo: {c.motivo}.</span>}
            {c.corregido && (
              <span className="text-[13px] text-text-muted">
                Corregido por {c.corregido.nombre} el {fecha(c.corregido.en)}
                {c.corregido.anterior !== null ? ` · antes: ${c.corregido.anterior}` : ""}
              </span>
            )}
          </li>
        ))}
      </ul>

      {error && <p role="alert" className="m-0 text-[14px] font-semibold text-warn-soft-text">{error}</p>}
      {aviso && <p role="status" className="m-0 text-[14px]">{aviso}</p>}

      {porConfirmar && (
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-warn-soft px-4 py-3 text-[14px] text-warn-soft-text">
          <strong>Factura por confirmar: todavía no entra a ningún resumen.</strong>
          <span>{porConfirmar}.</span>
          {puedeCorregir ? (
            <div>
              <button
                type="button" onClick={confirmar} disabled={enviando}
                className="h-10 rounded-lg bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-hover disabled:opacity-60"
              >
                Ya revisé los datos: confirmar lectura
              </button>
            </div>
          ) : (
            <span>La confirma el administrador o el contador.</span>
          )}
        </div>
      )}
    </div>
  );
}
