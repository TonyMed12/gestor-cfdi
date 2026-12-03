"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconoCheck, IconoFlechaDerecha, IconoLapiz } from "@/components/Iconos";
import { Aviso, BandaResultado } from "@/components/ui/Aviso";
import { AyudaTermino } from "@/components/ui/Ayuda";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import { CampoArea, CampoTexto } from "@/components/ui/Campo";
import { Insignia } from "@/components/ui/Insignia";
import { IndicadorPasos } from "@/components/ui/Pasos";
import { avisar } from "@/components/ui/Toast";
import { MOTIVO_MAXIMO, MOTIVO_MINIMO } from "@/lib/cierre";
import { fechaHoraMx } from "@/lib/formato";
import { confirmarLecturaArchivo, corregirCampoLectura } from "./acciones";

export type CampoEnPantalla = {
  campo: string;
  etiqueta: string;
  ayuda: string;
  mono: boolean;
  // El campo puede quedar vacío si el documento no lo trae.
  opcional: boolean;
  valor: string;
  // null: no hay confianza guardada para este campo.
  confianza: number | null;
  baja: boolean;
  pendiente: boolean;
  motivo: string | null;
  corregido: { nombre: string; en: string; anterior: string | null } | null;
};

// Los campos se muestran en grupos, en el orden en que se buscan en un documento impreso.
const GRUPOS: { titulo: string; campos: string[] }[] = [
  { titulo: "Identificación de la factura", campos: ["uuid_fiscal", "tipo_comprobante", "emitido_en", "timbrado_en"] },
  { titulo: "Quién factura y a quién", campos: ["rfc_emisor", "nombre_emisor", "rfc_receptor", "nombre_receptor", "uso_cfdi"] },
  { titulo: "Importes y pago", campos: ["subtotal", "total", "moneda", "forma_pago", "metodo_pago"] },
];

const PASOS = [
  { id: "comparar", titulo: "Comparar con el original" },
  { id: "confirmar", titulo: "Confirmar la lectura" },
  { id: "revisar", titulo: "Revisar la factura" },
];

// "12 o 13 caracteres" → "12 o 13 caracteres." (sin duplicar el punto de las que terminan en "...").
const frase = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1) + (/[.…]$/.test(texto) ? "" : ".");

// Qué tan segura quedó la lectura de un campo. Solo resaltan los que piden atención.
function InsigniaConfianza({ c }: { c: CampoEnPantalla }) {
  if (c.corregido) return <Insignia tono="exito">{c.corregido.anterior === c.valor ? "Confirmado a mano" : "Corregido a mano"}</Insignia>;
  if (c.pendiente) return <Insignia tono="error">Sin leer</Insignia>;
  if (c.confianza === null) return <Insignia tono="neutro" icono={false}>Sin medida de confianza</Insignia>;
  if (c.baja) return <Insignia tono="aviso">Confianza baja: {c.confianza} %</Insignia>;
  return <Insignia tono="neutro" icono={false}>Confianza {c.confianza} %</Insignia>;
}

// E6: campos leídos con su confianza. Los de confianza baja van marcados; quien tiene permiso los corrige aquí,
// con el documento original al lado. Cada corrección queda con autor y fecha.
export function CorregirLectura({
  archivoId, campos, puedeCorregir, periodoCerrado, porConfirmar, facturaId,
}: {
  archivoId: string;
  campos: CampoEnPantalla[];
  puedeCorregir: boolean;
  // La factura ya está decidida en un periodo cerrado: cada cambio pide motivo (D4).
  periodoCerrado: boolean;
  // Motivo por el que la factura está "por confirmar"; null si no lo está.
  porConfirmar: string | null;
  // Para llevar a la revisión de la factura después de confirmar.
  facturaId: string;
}) {
  const router = useRouter();
  const [editando, setEditando] = useState<string | null>(null);
  const [valor, setValor] = useState("");
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  // Error de la corrección abierta, y si es del motivo (periodo cerrado) o del valor.
  const [errorCampo, setErrorCampo] = useState<{ texto: string; enMotivo: boolean } | null>(null);
  const [errorConfirmar, setErrorConfirmar] = useState("");
  const [confirmada, setConfirmada] = useState(false);

  function abrir(c: CampoEnPantalla) {
    setEditando(c.campo);
    setValor(c.valor);
    setErrorCampo(null);
    setErrorConfirmar("");
  }

  function cerrar(campo: string) {
    setEditando(null);
    setErrorCampo(null);
    // El foco vuelve al botón "Corregir" de ese campo (se vuelve a dibujar al cerrar el formulario).
    requestAnimationFrame(() => document.getElementById(`boton-corregir-${campo}`)?.focus());
  }

  async function guardar(c: CampoEnPantalla) {
    setEnviando(true);
    setErrorCampo(null);
    const r = await corregirCampoLectura(archivoId, c.campo, valor, periodoCerrado ? motivo : undefined);
    setEnviando(false);
    if (r.error) {
      setErrorCampo({ texto: r.error, enMotivo: Boolean(r.requiereMotivo) && periodoCerrado });
      return;
    }
    cerrar(c.campo);
    avisar(`Se corrigió "${c.etiqueta}". El cambio quedó registrado en la bitácora.`);
    router.refresh();
  }

  // "Está bien": la persona comprobó el dato contra el original y lo deja como está. Usa la misma vía que corregir
  // (queda en la bitácora con autor y fecha, y la confianza del campo pasa a 100).
  async function confirmarCampo(c: CampoEnPantalla) {
    setEnviando(true);
    setErrorConfirmar("");
    const r = await corregirCampoLectura(archivoId, c.campo, c.valor);
    setEnviando(false);
    if (r.error) {
      setErrorConfirmar(r.requiereMotivo ? `"${c.etiqueta}": en un periodo cerrado el cambio pide motivo; usar Corregir.` : r.error);
      return;
    }
    avisar(`Se confirmó "${c.etiqueta}". Quedó registrado en la bitácora.`);
    router.refresh();
  }

  async function confirmar() {
    setEnviando(true);
    setErrorConfirmar("");
    const r = await confirmarLecturaArchivo(archivoId);
    setEnviando(false);
    if (r.error) {
      setErrorConfirmar(r.error);
      return;
    }
    setConfirmada(true);
    avisar("Se confirmó la lectura. La factura ya se puede revisar y aprobar.");
    router.refresh();
  }

  const bajos = campos.filter((c) => c.baja).length;
  const sinMedida = campos.length > 0 && campos.every((c) => c.confianza === null && !c.corregido);
  const agrupados = new Set(GRUPOS.flatMap((g) => g.campos));
  const grupos = [
    ...GRUPOS.map((g) => ({ titulo: g.titulo, campos: campos.filter((c) => g.campos.includes(c.campo)) })),
    { titulo: "Otros datos", campos: campos.filter((c) => !agrupados.has(c.campo)) },
  ].filter((g) => g.campos.length > 0);

  return (
    <div className="flex flex-col gap-4">
      {porConfirmar && (
        <IndicadorPasos etiqueta="Pasos para confirmar la lectura" pasos={PASOS} actual={bajos > 0 ? 0 : 1} />
      )}

      <div className="flex flex-wrap items-center gap-2">
        {bajos > 0 ? (
          <>
            <Insignia tono="aviso">{bajos === 1 ? "1 campo por revisar" : `${bajos} campos por revisar`}</Insignia>
            <span className="text-sm text-text-muted">
              {bajos === 1 ? "Se leyó con poca seguridad o no se pudo leer." : "Se leyeron con poca seguridad o no se pudieron leer."}{" "}
              {bajos === 1 ? "Compáralo" : "Compáralos"} con el documento original.
            </span>
          </>
        ) : sinMedida ? (
          <span className="text-sm text-text-muted">
            No hay medida de confianza guardada para esta lectura: los datos deben compararse con el documento original.
          </span>
        ) : (
          <>
            <Insignia tono="exito">Ningún campo marcado</Insignia>
            <span className="text-sm text-text-muted">Todos los campos se leyeron con confianza alta.</span>
          </>
        )}
      </div>

      {!puedeCorregir && (
        <Aviso tono="info" titulo="Solo consulta" compacto>
          <p className="m-0">Corregir un dato o confirmar la lectura lo hacen el administrador o el contador.</p>
        </Aviso>
      )}

      {periodoCerrado && puedeCorregir && (
        <Aviso
          tono="aviso"
          compacto
          titulo={
            <span className="inline-flex flex-wrap items-center gap-x-1">
              El periodo de esta factura está cerrado
              <AyudaTermino termino="periodoCerrado" />
            </span>
          }
        >
          <p className="m-0">
            La corrección de un dato requiere el motivo del cambio, que queda registrado en la bitácora.
          </p>
        </Aviso>
      )}

      {grupos.map((g) => (
        <section key={g.titulo} className="flex flex-col gap-2" aria-label={g.titulo}>
          <h3 className="m-0 text-micro font-semibold tracking-wider text-text-muted uppercase">{g.titulo}</h3>
          <ul className="m-0 flex list-none flex-col rounded-card border border-border p-0">
            {g.campos.map((c) => (
              <li
                key={c.campo}
                className={`flex flex-col gap-2 border-t border-border-row px-4 py-3 first:rounded-t-card first:border-t-0 last:rounded-b-card ${
                  c.baja ? "bg-warn-tint" : ""
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-small text-text-muted">{c.etiqueta}</span>
                    <span className={`break-all ${c.mono ? "font-mono text-sm" : "text-body"}`}>
                      {c.valor || <span className="font-sans text-text-muted">Sin dato</span>}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <InsigniaConfianza c={c} />
                    {puedeCorregir && editando !== c.campo && c.baja && !c.pendiente && c.valor && (
                      <Boton
                        variante="sutil"
                        tamano="sm"
                        icono={<IconoCheck size={16} />}
                        onClick={() => void confirmarCampo(c)}
                        disabled={enviando}
                        aria-label={`Está bien ${c.etiqueta}`}
                      >
                        Está bien
                      </Boton>
                    )}
                    {puedeCorregir && editando !== c.campo && (
                      <Boton
                        id={`boton-corregir-${c.campo}`}
                        variante="sutil"
                        tamano="sm"
                        icono={<IconoLapiz size={16} />}
                        onClick={() => abrir(c)}
                        disabled={enviando}
                        aria-label={`Corregir ${c.etiqueta}`}
                      >
                        Corregir
                      </Boton>
                    )}
                  </div>
                </div>

                {c.pendiente && (
                  <span className="text-small text-text-muted">
                    No se pudo leer del documento: el valor que aparece es provisional.
                  </span>
                )}
                {c.motivo && !c.corregido && (
                  <span className="text-small font-medium text-warn-text">Por qué está marcado: {c.motivo}.</span>
                )}
                {c.corregido && (
                  <span className="text-small text-text-muted">
                    Lo corrigió {c.corregido.nombre} el {fechaHoraMx(c.corregido.en)}
                    {c.corregido.anterior !== null ? ` · antes decía: ${c.corregido.anterior}` : ""}
                  </span>
                )}

                {editando === c.campo && (
                  <form
                    className="flex flex-col gap-3 rounded-control border border-border-strong bg-surface p-3.5"
                    aria-label={`Corregir ${c.etiqueta}`}
                    onSubmit={(e) => {
                      e.preventDefault();
                      void guardar(c);
                    }}
                  >
                    <p className="m-0 text-sm text-text-muted">
                      Debe localizarse &quot;{c.etiqueta}&quot; en el documento original y capturarse el valor tal como aparece.
                    </p>
                    <div className="flex flex-col gap-0.5">
                      <span className="text-small text-text-muted">{c.corregido ? "Valor actual (ya corregido)" : "Valor leído"}</span>
                      <span className={`break-all ${c.mono ? "font-mono text-sm" : "text-body"}`}>
                        {c.valor || <span className="font-sans text-text-muted">Sin dato</span>}
                      </span>
                    </div>
                    <CampoTexto
                      id={`corregir-${c.campo}`}
                      etiqueta="Valor correcto"
                      opcional={c.opcional}
                      value={valor}
                      onChange={(e) => setValor(e.target.value)}
                      autoFocus
                      autoComplete="off"
                      spellCheck={false}
                      className={c.mono ? "font-mono" : ""}
                      ayuda={`${frase(c.ayuda)}${c.opcional ? " Puede quedar vacío si el documento no lo trae." : ""}`}
                      error={errorCampo && !errorCampo.enMotivo ? errorCampo.texto : undefined}
                    />
                    {periodoCerrado && (
                      <CampoArea
                        id={`motivo-${c.campo}`}
                        etiqueta="Motivo del cambio"
                        value={motivo}
                        onChange={(e) => setMotivo(e.target.value)}
                        maxLength={MOTIVO_MAXIMO}
                        rows={2}
                        placeholder="Por ejemplo: el total se leyó mal del escaneo"
                        ayuda={`El periodo está cerrado: se requiere el motivo del cambio (al menos ${MOTIVO_MINIMO} letras), que queda en la bitácora.`}
                        error={errorCampo?.enMotivo ? errorCampo.texto : undefined}
                      />
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <Boton type="submit" tamano="sm" cargando={enviando} textoCargando="Guardando…">
                        Guardar la corrección
                      </Boton>
                      <Boton variante="secundario" tamano="sm" onClick={() => cerrar(c.campo)} disabled={enviando}>
                        Cancelar
                      </Boton>
                      {/* En pantallas angostas el original queda arriba: un atajo para volver a verlo. */}
                      <a href="#documento" className="inline-flex min-h-10 items-center px-1.5 text-sm font-semibold xl:hidden">
                        Ver el documento original
                      </a>
                    </div>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}

      {porConfirmar && (
        <Aviso
          tono="aviso"
          titulo={
            <span className="inline-flex flex-wrap items-center gap-x-1">
              Por confirmar: todavía no entra a ningún resumen
              <AyudaTermino termino="porConfirmar" />
            </span>
          }
        >
          <p className="m-0">{porConfirmar}.</p>
          {puedeCorregir ? (
            <>
              {bajos > 0 && (
                <p className="m-0">
                  {bajos === 1 ? "Queda 1 campo marcado" : `Quedan ${bajos} campos marcados`}: deben compararse con el documento antes de confirmar.
                </p>
              )}
              <p className="m-0">Una vez comparados los datos con el documento original, puede confirmarse:</p>
              <div className="mt-1 flex flex-col gap-2">
                <Boton
                  icono={<IconoCheck size={16} />}
                  onClick={confirmar}
                  disabled={enviando || editando !== null}
                  aria-describedby={editando !== null ? "motivo-no-confirmar" : undefined}
                >
                  Confirmar la lectura
                </Boton>
                {editando !== null && (
                  <span id="motivo-no-confirmar" className="text-small text-text-muted">
                    Para confirmar, primero debe guardarse o cancelarse la corrección abierta.
                  </span>
                )}
              </div>
            </>
          ) : (
            <p className="m-0">La confirmación corresponde al administrador o al contador.</p>
          )}
        </Aviso>
      )}

      <BandaResultado error={errorConfirmar ? `${errorConfirmar} La lectura sigue sin confirmar.` : undefined} />

      {confirmada && !porConfirmar && (
        <Aviso
          tono="exito"
          resultado
          titulo="Lectura confirmada"
          accion={
            <BotonEnlace href={`/revision/${facturaId}`} tamano="sm" iconoFinal={<IconoFlechaDerecha size={16} />}>
              Revisar la factura
            </BotonEnlace>
          }
        >
          <p className="m-0">La factura pasó a &quot;Por revisar&quot;: ya se puede revisar y aprobar.</p>
        </Aviso>
      )}
    </div>
  );
}
