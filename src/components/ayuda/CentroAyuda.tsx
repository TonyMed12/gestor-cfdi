"use client";

import Link from "next/link";
import { useMemo, useState, type ComponentType } from "react";
import {
  IconoAyuda, IconoBandejaEntrada, IconoBuscar, IconoCandado, IconoCheckCirculo, IconoDocumento, IconoFlechaDerecha, IconoInfo,
  IconoRecargar, IconoResumen, IconoRevisar, IconoTablero, type PropsIcono,
} from "@/components/Iconos";
import { menuPara } from "@/components/menu";
import { abrirBienvenida } from "@/components/guia-primera-vez";
import { Boton } from "@/components/ui/Boton";
import { CampoTexto } from "@/components/ui/Campo";
import { EstadoVacio } from "@/components/ui/Pagina";
import { ETAPAS, GENERALES, seccionesDeAyuda } from "@/lib/guia";
import { DiagramaClasificacion } from "./DiagramaClasificacion";
import { Ilustracion } from "./Ilustraciones";

// Un ícono por etapa del flujo, en el mismo orden que ETAPAS (src/lib/guia.ts).
const ICONOS_ETAPA: ComponentType<PropsIcono>[] = [IconoBandejaEntrada, IconoDocumento, IconoRevisar, IconoResumen, IconoCandado];

const normal = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
// La búsqueda es por palabras (todas deben aparecer) y compara el inicio de las largas, para que «cerrar» encuentre «cerrar» y «cerrado».
const coincide = (texto: string, consulta: string) => {
  if (!consulta) return true;
  const t = normal(texto);
  return consulta.split(/\s+/).every((palabra) => t.includes(palabra.length > 5 ? palabra.slice(0, 5) : palabra));
};
const idDe = (href: string) => `ayuda${href.replace(/\//g, "-")}`;

// Página de ayuda: el flujo general, una tarjeta por pantalla del menú (con su ilustración animada, sus pasos y sus
// preguntas frecuentes) y las preguntas generales. La búsqueda filtra todo y abre lo que coincide.
export function CentroAyuda({ rol }: { rol: string }) {
  const [consulta, setConsulta] = useState("");
  const enlaces = useMemo(
    () => menuPara(rol || "auxiliar").flatMap((g) => g.enlaces.map((e) => ({ href: e.href, etiqueta: e.etiqueta, icono: e.icono }))),
    [rol],
  );
  const secciones = useMemo(() => seccionesDeAyuda(enlaces), [enlaces]);
  const iconos = useMemo(() => new Map(enlaces.map((e) => [e.href, e.icono])), [enlaces]);
  const q = normal(consulta.trim()); // texto normalizado de la búsqueda

  const visibles = secciones.filter((s) =>
    coincide([s.etiqueta, s.paraQue, ...s.pasos, ...s.preguntas.flatMap((p) => [p.pregunta, p.respuesta])].join(" "), q),
  );
  const generales = GENERALES.filter((p) => coincide(`${p.pregunta} ${p.respuesta}`, q));
  const esCliente = rol === "cliente";

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end gap-3">
        <CampoTexto
          id="buscar-ayuda"
          type="search"
          etiqueta="Buscar en la ayuda"
          placeholder="Por ejemplo: aprobar, cerrar periodo, SAT"
          value={consulta}
          onChange={(e) => setConsulta(e.target.value)}
          claseCampo="min-w-[240px] flex-1 sm:max-w-[440px]"
        />
        <Boton variante="secundario" onClick={abrirBienvenida}>
          Ver la presentación de bienvenida
        </Boton>
      </div>

      {!q && !esCliente && (
        <section aria-labelledby="ayuda-flujo" className="flex flex-col gap-4">
          <div className="flex flex-col gap-0.5">
            <h2 id="ayuda-flujo" className="m-0 flex items-center gap-2 text-title font-bold">
              <IconoRecargar size={22} className="text-accent" />
              Cómo funciona, en cinco pasos
            </h2>
            <p className="m-0 text-body text-text-muted">El trabajo sigue siempre este recorrido. Cada pantalla indica en qué paso se encuentra.</p>
          </div>
          <ol className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2 lg:grid-cols-5">
            {ETAPAS.map((e, i) => (
              <li key={e.titulo} className="flex flex-col gap-2 rounded-card border border-border bg-surface p-4 shadow-card">
                <span className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="ayuda-anim ayuda-etapa flex h-8 w-8 items-center justify-center rounded-full border text-small font-bold"
                    style={{ "--retraso": `${i * 2}s` } as React.CSSProperties}
                  >
                    {i + 1}
                  </span>
                  {(() => {
                    const IconoEtapa = ICONOS_ETAPA[i];
                    return IconoEtapa ? <IconoEtapa size={22} className="text-accent-soft-text" /> : null;
                  })()}
                </span>
                <span className="text-subtitle font-semibold">{e.titulo}</span>
                <span className="text-sm text-text-muted">{e.texto}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section aria-labelledby="ayuda-pantallas" className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 id="ayuda-pantallas" className="m-0 flex items-center gap-2 text-title font-bold">
            <IconoTablero size={22} className="text-accent" />
            {esCliente ? "La página" : "Cada pantalla"}
          </h2>
          <p className="m-0 text-body text-text-muted">Se abre una pantalla para ver cómo se usa, con su ilustración y sus preguntas frecuentes.</p>
        </div>
        {visibles.length === 0 && generales.length === 0 ? (
          <EstadoVacio
            icono={<IconoBuscar size={22} />}
            titulo="Ninguna ayuda coincide con la búsqueda"
            descripcion="Conviene probar con otra palabra o borrar la búsqueda."
            accion={<Boton variante="secundario" onClick={() => setConsulta("")}>Borrar la búsqueda</Boton>}
          />
        ) : (
          <div className="flex flex-col gap-2.5">
            {visibles.map((s) => {
              const Icono = iconos.get(s.href);
              return (
                <details
                  key={`${s.href}-${q}`}
                  id={idDe(s.href)}
                  open={Boolean(q)}
                  className="group rounded-card border border-border bg-surface shadow-card transition-shadow open:shadow-pop"
                >
                  <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-card px-4 py-3 transition-colors hover:bg-surface-hover">
                    {Icono && (
                      <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-accent-soft text-accent-soft-text">
                        <Icono size={20} />
                      </span>
                    )}
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-subtitle font-semibold">{s.etiqueta}</span>
                      <span className="text-sm text-text-muted">{s.paraQue}</span>
                    </span>
                    <span aria-hidden="true" className="text-text-muted transition-transform duration-200 group-open:rotate-180">▾</span>
                  </summary>
                  <div className="grid gap-5 border-t border-border p-4 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
                    <Ilustracion tipo={s.ilustracion} />
                    <div className="flex flex-col gap-3">
                      <span className="flex items-center gap-1.5 text-micro font-semibold tracking-wider text-text-muted uppercase">
                        <IconoCheckCirculo size={16} className="text-accent" />
                        Cómo se usa
                      </span>
                      <ol className="m-0 flex list-none flex-col gap-2 p-0">
                        {s.pasos.map((t, i) => (
                          <li key={t} className="flex gap-2.5 text-body">
                            <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-small font-bold text-accent-soft-text">
                              {i + 1}
                            </span>
                            <span>{t}</span>
                          </li>
                        ))}
                      </ol>
                      <Link href={s.href} className="mt-1 inline-flex min-h-10 w-fit items-center font-semibold">
                        Ir a esta pantalla
                        <IconoFlechaDerecha size={16} className="ml-1.5" />
                      </Link>
                    </div>
                    <div className="flex flex-col gap-2 md:col-span-2">
                      <span className="flex items-center gap-1.5 text-micro font-semibold tracking-wider text-text-muted uppercase">
                        <IconoAyuda size={16} className="text-accent" />
                        Preguntas frecuentes
                      </span>
                      <dl className="m-0 flex flex-col gap-2.5">
                        {s.preguntas.map((p) => (
                          <div key={p.pregunta} className="rounded-control bg-surface-muted px-3.5 py-2.5">
                            <dt className="text-body font-semibold">{p.pregunta}</dt>
                            <dd className="m-0 mt-0.5 text-sm text-text-muted">{p.respuesta}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  </div>
                </details>
              );
            })}
          </div>
        )}
      </section>

      {generales.length > 0 && (
        <section aria-labelledby="ayuda-generales" className="flex flex-col gap-3">
          <h2 id="ayuda-generales" className="m-0 flex items-center gap-2 text-title font-bold">
            <IconoInfo size={22} className="text-accent" />
            Preguntas generales
          </h2>
          <div className="flex flex-col gap-2">
            {generales.map((p) => (
              <details key={`${p.pregunta}-${q}`} open={Boolean(q)} className="group rounded-card border border-border bg-surface shadow-card">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-card px-4 py-3 text-body font-semibold transition-colors hover:bg-surface-hover">
                  <span className="flex items-center gap-2.5">
                    <IconoAyuda size={20} className="shrink-0 text-accent" />
                    {p.pregunta}
                  </span>
                  <span aria-hidden="true" className="text-text-muted transition-transform duration-200 group-open:rotate-180">▾</span>
                </summary>
                <div className="flex flex-col gap-3 border-t border-border px-4 py-3">
                  <p className="m-0 text-body text-text-muted">{p.respuesta}</p>
                  {p.diagrama === "clasificacion" && <DiagramaClasificacion />}
                </div>
              </details>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
