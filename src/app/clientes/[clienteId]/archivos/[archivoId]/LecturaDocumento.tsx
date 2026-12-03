import { Ayuda } from "@/components/ui/Ayuda";
import { Insignia } from "@/components/ui/Insignia";
import { EstadoVacio } from "@/components/ui/Pagina";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { CONFIANZA_MINIMA, confianzaMinima, esBaja, textoConfianza } from "@/lib/confianza";
import { CAMPOS_CORREGIBLES, valorParaEditar, type CampoCorregible } from "@/lib/correccion-lectura";
import { fechaHoraMx } from "@/lib/formato";
import type { FacturaParaCorregir, LecturaGuardada } from "@/lib/lectura-guardada";
import { CorregirLectura, type CampoEnPantalla } from "./CorregirLectura";

// E6 (RF-15, RF-18): cada campo leído de un PDF o de una imagen, con su confianza y su corrección. Va en la columna
// de la derecha de la página, junto al documento original (que queda fijo a la izquierda en pantallas anchas).
// También dice cómo se leyó (texto u OCR), la calidad de la imagen (E7) y quién confirmó la lectura (M3).
// La página decide si se muestra: solo facturas leídas de PDF o imagen (el XML manda, RN-04).
export function LecturaDocumento({
  archivoId, tipo, lectura, factura, puedeCorregir,
}: {
  archivoId: string;
  tipo: "pdf" | "imagen";
  lectura: LecturaGuardada | null;
  factura: FacturaParaCorregir | null;
  // Solo administrador y contador corrigen o confirman; el auxiliar consulta.
  puedeCorregir: boolean;
}) {
  const campos: CampoEnPantalla[] = factura
    ? (Object.keys(CAMPOS_CORREGIBLES) as CampoCorregible[]).map((campo) => {
        const regla = CAMPOS_CORREGIBLES[campo];
        const c = lectura?.campos[campo];
        return {
          campo, etiqueta: regla.etiqueta, ayuda: regla.ayuda, mono: regla.mono ?? false, opcional: regla.opcional ?? false,
          valor: valorParaEditar(campo, factura.valores[campo] ?? null),
          confianza: c ? c.confianza : null,
          baja: esBaja(c),
          pendiente: !!c?.pendiente && !c.corregido,
          motivo: c?.motivo ?? null,
          corregido: c?.corregido ? { nombre: c.corregido.nombre ?? "—", en: c.corregido.en, anterior: c.corregido.anterior } : null,
        };
      })
    : [];
  const calidad = lectura?.calidad;
  const porConfirmar = factura?.estadoRevision === "por_confirmar"
    ? lectura?.porConfirmar ?? "Los datos deben revisarse contra el documento antes de aprobar"
    : null;
  const porOcr = lectura?.origen === "ocr";
  const minima = lectura ? confianzaMinima(lectura.campos) : null;
  const sola = Boolean(lectura?.confirmadaAuto) && !lectura?.confirmadaPor;

  return (
    <Tarjeta
      id="lectura"
      className="scroll-mt-6"
      titulo="Lectura del documento"
      descripcion={
        porOcr
          ? "Se leyó con reconocimiento de texto (OCR) sobre un escaneo o una foto: se equivoca más que la lectura de un XML."
          : tipo === "imagen"
            ? "Lo que se leyó de la imagen, campo por campo."
            : "Lo que se leyó del texto del PDF, campo por campo."
      }
      acciones={
        <Ayuda titulo="Confianza de la lectura" etiqueta="¿Qué es la confianza?" alinear="derecha">
          Qué tan seguro quedó el sistema de haber leído bien cada dato, de 0 a 100. Los campos con menos de{" "}
          {CONFIANZA_MINIMA} % y los que no se pudieron leer se marcan para que los compares con el documento original.
        </Ayuda>
      }
    >
      {(lectura?.confirmadaEn || calidad || minima !== null) && (
        <div className="flex flex-col gap-2 text-sm">
          {minima !== null && !sola && <span className="text-text-muted">{textoConfianza(minima, false)}</span>}
          {sola && <div><Insignia tono="exito">{textoConfianza(minima, true)}</Insignia></div>}
          {lectura?.confirmadaEn && !sola && (
            <div className="flex flex-wrap items-center gap-2">
              <Insignia tono="exito">Lectura confirmada</Insignia>
              <span className="text-text-muted">
                {lectura.confirmadaPor ? `La confirmó ${lectura.confirmadaPor} el ` : "Se confirmó el "}
                {fechaHoraMx(lectura.confirmadaEn)}.
              </span>
            </div>
          )}
          {calidad && (
            <div className="flex flex-wrap items-center gap-2">
              {calidad.suficiente ? (
                <Insignia tono="exito">Calidad de imagen suficiente</Insignia>
              ) : (
                <Insignia tono="aviso">Calidad de imagen insuficiente</Insignia>
              )}
              <span className="text-text-muted">
                {calidad.ancho} × {calidad.alto} puntos
                {!calidad.suficiente && calidad.motivos.length > 0 ? ` · ${calidad.motivos.join(", ")}` : ""}
                {Math.abs(calidad.inclinacion) >= 0.5
                  ? ` · se enderezó ${Math.abs(calidad.inclinacion).toLocaleString("es-MX")}°`
                  : ""}
              </span>
            </div>
          )}
        </div>
      )}

      {factura ? (
        <CorregirLectura
          archivoId={archivoId}
          facturaId={factura.id}
          campos={campos}
          puedeCorregir={puedeCorregir}
          periodoCerrado={factura.periodoCerrado && (factura.estadoRevision === "clasificado" || factura.estadoRevision === "excluido")}
          porConfirmar={porConfirmar}
        />
      ) : (
        <EstadoVacio
          compacto
          titulo="Este documento no tiene una factura leída"
          descripcion="No hay campos que corregir. Se recomienda volver a cargarlo con mejor luz, enfoque y resolución, o cargar el XML de la factura."
        />
      )}
    </Tarjeta>
  );
}
