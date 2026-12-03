import type { Metadata } from "next";
import type { ReactNode } from "react";
import {
  IconoAyuda, IconoCandado, IconoCarpeta, IconoDocumento, IconoEscudo, IconoReloj, IconoUsuario,
} from "@/components/Iconos";
import { MarcoPublico } from "@/components/ui/MarcoPublico";
import {
  FECHA_AVISO, RESPONSABLE_POR_OMISION, responsableDe, seccionesAviso, VERSION_AVISO, type SeccionAviso,
} from "@/lib/aviso-privacidad";

export const metadata: Metadata = { title: "Aviso de privacidad" };
// Los datos del responsable pueden cambiarse desde la configuración del servidor.
export const dynamic = "force-dynamic";

const ICONO: Record<SeccionAviso["icono"], ReactNode> = {
  usuario: <IconoUsuario size={18} />,
  documento: <IconoDocumento size={18} />,
  reloj: <IconoReloj size={18} />,
  escudo: <IconoEscudo size={18} />,
  candado: <IconoCandado size={18} />,
  carpeta: <IconoCarpeta size={18} />,
  ayuda: <IconoAyuda size={18} />,
};

// Aviso de privacidad (L4, RNF-12). Página pública: no pide cuenta (excepción en src/proxy.ts), porque también la
// consultan los clientes desde su enlace de envío. El texto está en src/lib/aviso-privacidad.ts.
export default function PrivacidadPage() {
  const env = (clave: string) => process.env[clave]?.trim() || RESPONSABLE_POR_OMISION[clave];
  const responsable = responsableDe({
    AVISO_RESPONSABLE: env("AVISO_RESPONSABLE"), AVISO_DOMICILIO: env("AVISO_DOMICILIO"),
    AVISO_CORREO: env("AVISO_CORREO"), AVISO_TELEFONO: process.env.AVISO_TELEFONO,
  });
  const secciones = seccionesAviso(responsable);
  return (
    <MarcoPublico
      titulo="Aviso de privacidad"
      descripcion={<>{responsable.nombre}</>}
      ancho="documento"
      enlacePrivacidad={false}
    >
      <div className="flex flex-wrap items-center gap-2 text-sm text-text-muted">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 font-semibold text-accent-soft-text">
          <IconoEscudo size={14} /> Versión {VERSION_AVISO}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1">
          <IconoReloj size={14} /> Vigente desde el {FECHA_AVISO}
        </span>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[240px_1fr]">
        <nav aria-label="Contenido del aviso" className="rounded-card border border-border bg-surface px-4 py-4 shadow-card lg:sticky lg:top-4">
          <p className="m-0 mb-2 text-small font-semibold tracking-wide text-text-muted uppercase">En este aviso</p>
          <ol className="m-0 flex list-none flex-col gap-0.5 p-0 text-sm">
            {secciones.map((s, i) => (
              <li key={s.titulo}>
                <a
                  href={`#seccion-${i + 1}`}
                  className="flex min-h-8 items-center gap-2 rounded-control px-2 text-text no-underline transition-colors hover:bg-accent-soft hover:text-accent-soft-text"
                >
                  <span className="w-4 text-right text-small text-text-muted">{i + 1}</span>
                  {s.titulo}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <article className="flex flex-col gap-4">
          {secciones.map((s, i) => (
            <section
              key={s.titulo}
              id={`seccion-${i + 1}`}
              aria-labelledby={`titulo-seccion-${i + 1}`}
              className="flex scroll-mt-4 flex-col gap-2.5 rounded-card border border-border bg-surface px-5 py-4 shadow-card transition-shadow hover:shadow-pop"
            >
              <h2 id={`titulo-seccion-${i + 1}`} className="m-0 flex items-center gap-3 text-subtitle font-semibold">
                <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-accent-soft text-accent">
                  {ICONO[s.icono]}
                </span>
                <span><span className="text-text-muted">{i + 1}. </span>{s.titulo}</span>
              </h2>
              {s.parrafos.map((p, j) => (
                <p key={j} className="m-0 text-sm leading-relaxed">{p}</p>
              ))}
              {s.lista && (
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm leading-relaxed">
                  {s.lista.map((l) => (
                    <li key={l} className="flex gap-2.5">
                      <span aria-hidden="true" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-accent" />
                      {l}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
          <p className="m-0 text-small text-text-muted">
            Proyecto académico del Instituto Tecnológico de Morelia. El aviso es simulado y no tiene efectos legales.
          </p>
        </article>
      </div>
    </MarcoPublico>
  );
}
