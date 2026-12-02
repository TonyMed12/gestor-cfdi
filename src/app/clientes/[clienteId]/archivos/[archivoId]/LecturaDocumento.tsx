import { esBaja } from "@/lib/confianza";
import { CAMPOS_CORREGIBLES, valorParaEditar, type CampoCorregible } from "@/lib/correccion-lectura";
import { lecturaParaMostrar } from "@/lib/detalle-pdf";
import { getCorreccionesArchivo, getFacturaParaCorregir } from "@/lib/lectura-guardada";
import { supabaseServidor } from "@/lib/supabase-servidor";
import { CorregirLectura, type CampoEnPantalla } from "./CorregirLectura";

const fecha = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City" });

// E6 (RF-15, RF-18): el documento original a un lado y, al otro, cada campo leído con su confianza y su corrección.
// También muestra por qué un escaneo no se pudo leer (E7) y la medida de calidad de la imagen.
export async function LecturaDocumento({
  archivoId, ruta, tipo, rol,
}: {
  archivoId: string;
  ruta: string;
  tipo: "pdf" | "imagen";
  rol: string | undefined;
}) {
  const [{ lectura }, factura, correcciones] = await Promise.all([
    lecturaParaMostrar(archivoId, ruta, tipo),
    getFacturaParaCorregir(archivoId),
    getCorreccionesArchivo(archivoId),
  ]);
  if (!lectura && !factura) return null;
  // El XML manda (RN-04): si la factura ya viene de un XML, no hay nada que corregir aquí.
  if (factura && factura.fuente !== "pdf") return null;

  // Enlace temporal para ver el original en la misma pantalla (10 minutos, con los permisos de la persona).
  const supabase = await supabaseServidor();
  const { data: firmada } = await supabase.storage.from("facturas").createSignedUrl(ruta, 600);
  const puedeCorregir = rol === "administrador" || rol === "contador";

  const campos: CampoEnPantalla[] = factura
    ? (Object.keys(CAMPOS_CORREGIBLES) as CampoCorregible[]).map((campo) => {
        const regla = CAMPOS_CORREGIBLES[campo];
        const c = lectura?.campos[campo];
        return {
          campo, etiqueta: regla.etiqueta, ayuda: regla.ayuda, mono: regla.mono ?? false,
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
    ? lectura?.porConfirmar ?? "Revisa los datos contra el documento antes de aprobarla"
    : null;

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-6" aria-labelledby="titulo-lectura">
      <div className="flex flex-col gap-1">
        <h2 id="titulo-lectura" className="m-0 text-lg font-semibold">Lectura del documento</h2>
        <p className="m-0 text-[14px] text-text-muted">
          {lectura?.origen === "ocr"
            ? "Leído por OCR (escaneo o foto). El OCR se equivoca más que la lectura de un XML: revisa los datos marcados."
            : "Leído del texto del PDF."}
          {lectura?.confirmadaEn ? ` Confirmada${lectura.confirmadaPor ? ` por ${lectura.confirmadaPor}` : ""} el ${fecha(lectura.confirmadaEn)}.` : ""}
        </p>
      </div>

      {lectura?.aviso && (
        <div role="alert" className="rounded-xl border border-border bg-warn-soft px-4 py-3 text-[14px] text-warn-soft-text">
          <strong>No se pudo leer como factura:</strong> {lectura.aviso}
          {calidad && !calidad.suficiente && " Vuelve a escanear o fotografiar el documento con mejor luz, enfoque y resolución, o sube el XML."}
        </div>
      )}

      {calidad && (
        <p className="m-0 text-[13px] text-text-muted">
          Imagen: {calidad.ancho} × {calidad.alto} puntos · calidad {calidad.suficiente ? "suficiente" : `insuficiente (${calidad.motivos.join(", ")})`}
          {Math.abs(calidad.inclinacion) >= 0.5 ? ` · se enderezó ${Math.abs(calidad.inclinacion).toLocaleString("es-MX")}°` : ""}
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-2">
          <h3 className="m-0 text-[11px] font-semibold tracking-[0.08em] text-text-muted uppercase">Documento original</h3>
          {!firmada ? (
            <p className="m-0 text-[14px]">No se pudo abrir el documento original.</p>
          ) : tipo === "pdf" ? (
            <iframe src={firmada.signedUrl} title="PDF original" className="h-[70vh] w-full rounded-xl border border-border bg-bg" />
          ) : (
            // Imagen del almacenamiento privado, con enlace firmado: no pasa por el optimizador de imágenes.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={firmada.signedUrl} alt="Imagen original del documento" className="max-h-[70vh] w-full rounded-xl border border-border bg-bg object-contain" />
          )}
          <span className="text-[13px] text-text-muted">El enlace del documento dura 10 minutos; si deja de verse, recarga la página.</span>
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="m-0 text-[11px] font-semibold tracking-[0.08em] text-text-muted uppercase">Campos leídos</h3>
          {factura ? (
            <CorregirLectura
              archivoId={archivoId}
              campos={campos}
              puedeCorregir={puedeCorregir}
              periodoCerrado={factura.periodoCerrado && (factura.estadoRevision === "clasificado" || factura.estadoRevision === "excluido")}
              porConfirmar={porConfirmar}
            />
          ) : (
            <p className="m-0 text-[14px]">Este documento no tiene una factura leída: no hay campos que corregir.</p>
          )}
        </div>
      </div>

      {correcciones.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <h3 className="m-0 text-[11px] font-semibold tracking-[0.08em] text-text-muted uppercase">Correcciones</h3>
          <ol className="m-0 flex list-none flex-col gap-1 p-0 text-[14px]">
            {correcciones.map((c, i) => (
              <li key={i} className="flex flex-wrap justify-between gap-2">
                <span>
                  <strong>{CAMPOS_CORREGIBLES[c.campo as CampoCorregible]?.etiqueta ?? c.campo}</strong>: {c.anterior ?? "—"} → {c.nuevo ?? "—"}
                </span>
                <span className="text-text-muted">{c.por} · {fecha(c.en)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
