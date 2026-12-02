import type { Metadata } from "next";
import { Aviso } from "@/components/ui/Aviso";
import { MarcoPublico } from "@/components/ui/MarcoPublico";
import { AVISO_ES_BORRADOR, responsableDe, seccionesAviso, VERSION_AVISO } from "@/lib/aviso-privacidad";

export const metadata: Metadata = { title: "Aviso de privacidad" };
// Los datos del despacho salen de la configuración del servidor al momento de pedir la página.
export const dynamic = "force-dynamic";

// Aviso de privacidad (L4, RNF-12). Página pública: no pide cuenta (excepción en src/proxy.ts), porque también la
// consultan los clientes desde su enlace de envío. El texto está en src/lib/aviso-privacidad.ts.
export default function PrivacidadPage() {
  const responsable = responsableDe(process.env);
  const secciones = seccionesAviso(responsable);
  return (
    <MarcoPublico
      titulo="Aviso de privacidad"
      descripcion={<>{responsable.nombre} · Versión {VERSION_AVISO}</>}
      ancho="lectura"
      enlacePrivacidad={false}
    >
      {(AVISO_ES_BORRADOR || !responsable.completo) && (
        <Aviso tono="aviso" titulo="Borrador pendiente de revisión legal">
          Este texto todavía no ha sido revisado ni aprobado por el despacho con su asesor legal; no debe tomarse como
          el aviso definitivo.
          {!responsable.completo && " Faltan datos del despacho en la configuración (aparecen como «[PENDIENTE: …]»)."}
        </Aviso>
      )}

      {secciones.length > 3 && (
        <nav aria-label="Contenido del aviso" className="rounded-card border border-border bg-surface px-5 py-4">
          <p className="m-0 mb-1.5 text-small font-semibold text-text-muted">En este aviso</p>
          <ol className="m-0 flex list-decimal flex-col gap-0.5 pl-5 text-sm">
            {secciones.map((s, i) => (
              <li key={s.titulo}>
                <a href={`#seccion-${i + 1}`} className="inline-flex min-h-8 items-center">{s.titulo}</a>
              </li>
            ))}
          </ol>
        </nav>
      )}

      <article className="flex max-w-[72ch] flex-col gap-7 rounded-card border border-border bg-surface px-5 py-6 shadow-card sm:px-8 sm:py-8">
        {secciones.map((s, i) => (
          <section key={s.titulo} id={`seccion-${i + 1}`} aria-labelledby={`titulo-seccion-${i + 1}`} className="flex scroll-mt-4 flex-col gap-2.5">
            <h2 id={`titulo-seccion-${i + 1}`} className="m-0 text-title font-semibold">{s.titulo}</h2>
            {s.parrafos.map((p, j) => (
              <p key={j} className="m-0 text-body leading-relaxed">{p}</p>
            ))}
            {s.lista && (
              <ul className="m-0 flex list-disc flex-col gap-1.5 pl-6 text-body leading-relaxed">
                {s.lista.map((l) => <li key={l}>{l}</li>)}
              </ul>
            )}
          </section>
        ))}
      </article>
    </MarcoPublico>
  );
}
