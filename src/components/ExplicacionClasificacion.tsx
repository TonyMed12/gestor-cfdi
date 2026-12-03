// A-17: por qué se propone la categoría de un concepto (docs/clasificacion-por-reglas.md, secciones 4 y 6.1):
// nivel de confianza, motivo, alertas y, si es dudosa, la otra categoría que también aplica.
import { Boton } from "@/components/ui/Boton";
import { Insignia, type Tono } from "@/components/ui/Insignia";
import { NOMBRE_DE_NIVEL, nivelDeConfianza, type Nivel } from "@/lib/clasificacion/confianza";
import type { Concepto } from "@/lib/types";

export const TONO_DE_NIVEL: Record<Nivel, Tono> = { alta: "exito", media: "info", baja: "aviso" };

const nivel = (confianza: number): { texto: string; tono: Tono } => {
  const n = nivelDeConfianza(confianza);
  return { texto: NOMBRE_DE_NIVEL[n], tono: TONO_DE_NIVEL[n] };
};

export function ExplicacionClasificacion({
  concepto, alUsarAlternativa,
}: {
  concepto: Concepto;
  alUsarAlternativa?: () => void; // sin ella no se ofrece el botón (solo consulta o ya elegida)
}) {
  const { categoria, confianza, motivo, dudoso, alternativas, alertas } = concepto;
  if (!motivo) return null; // factura aprobada: la categoría quedó fija, sin propuesta que explicar
  const alternativa = dudoso ? alternativas?.[0] : undefined;
  const nivelActual = categoria && confianza !== undefined ? nivel(confianza) : null;
  return (
    <div className="mt-1.5 flex flex-col items-start gap-1 text-small text-text-muted">
      <span className="flex flex-wrap items-center gap-1.5">
        {nivelActual && <Insignia tono={nivelActual.tono} icono={false}>{nivelActual.texto} · {confianza} %</Insignia>}
        {dudoso && <Insignia tono="aviso">Clasificación dudosa</Insignia>}
      </span>
      <span className="break-words">{motivo}</span>
      {alertas?.map((a) => <span key={a} className="break-words text-warn-text">{a}</span>)}
      {alternativa && (
        <>
          <span className="break-words">
            Alternativa: <span className="font-semibold text-text">{alternativa.categoria}</span>. {alternativa.motivo}.
          </span>
          {alUsarAlternativa && (
            <Boton variante="secundario" tamano="sm" ajustar onClick={alUsarAlternativa}>
              Usar la alternativa
            </Boton>
          )}
        </>
      )}
    </div>
  );
}
