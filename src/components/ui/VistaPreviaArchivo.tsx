"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  IconoAbrirExterno, IconoDescargar, IconoGirando, IconoMas, IconoMenos, IconoRecargar,
} from "@/components/Iconos";
import { Aviso } from "./Aviso";
import { Boton, clasesBoton } from "./Boton";
import { IconoArchivo } from "./TarjetaArchivo";

// Vista previa del archivo original, tal como se recibió: PDF incrustado, imagen con zoom o XML con formato.
// (Para la "hoja" armada con los datos leídos está VistaFactura.)
//
// Los archivos son privados: se abren con una URL firmada que vence en 60 segundos. Por eso el componente
// recibe `obtenerUrl`, que pide una URL nueva cada vez que hace falta (al cargar, al reintentar, al abrir en
// otra pestaña o al descargar). Desde una página del servidor:
//
//   <VistaPreviaArchivo tipo={archivo.tipo} nombre={nombre} obtenerUrl={urlArchivo.bind(null, archivo.ruta_original)} />
//
// Cabeceras (next.config.ts): X-Frame-Options: DENY y frame-ancestors impiden que otros sitios incrusten esta app,
// no que la app incruste el PDF. La política de contenido (CSP) ya permite el dominio de Supabase en frame-src
// (PDF), img-src (imágenes) y connect-src (lectura del XML); si el almacenamiento cambia de dominio, hay que
// agregarlo ahí o la vista previa queda en blanco.

type RespuestaUrl = { url?: string; error?: string };
type Carga =
  | { estado: "inactivo" }
  | { estado: "cargando" }
  | { estado: "error"; mensaje: string }
  | { estado: "listo"; url: string; xml?: string };

const MAX_XML = 400_000; // caracteres que se muestran de un XML muy grande

// Sangra el XML: una etiqueta por renglón y, si trae varios atributos, uno por renglón.
export function formatearXml(xml: string): string {
  const renglones = xml.trim().replace(/>\s+</g, "><").replace(/></g, ">\n<").split("\n");
  let nivel = 0;
  const salida: string[] = [];
  for (const r of renglones) {
    if (/^<\//.test(r)) nivel = Math.max(nivel - 1, 0);
    const sangria = "  ".repeat(nivel);
    const atributos = r.match(/\s[\w:.-]+="/g)?.length ?? 0;
    salida.push(
      sangria + (atributos > 2 && /^<[^!?/]/.test(r) ? r.replace(/\s+([\w:.-]+=")/g, `\n${sangria}    $1`) : r),
    );
    if (/^<[^!?/]([^>]*[^/])?>$/.test(r) && !/<\/[^>]+>$/.test(r)) nivel++;
  }
  return salida.join("\n");
}

// Colorea etiquetas y nombres de atributo. El contenido se pinta como texto: nunca se interpreta como HTML.
function XmlColoreado({ texto }: { texto: string }) {
  const piezas: ReactNode[] = [];
  const patron = /(<\/?[\w:.-]+|\/?>|[\w:.-]+(?==")|<\?[^>]*\?>)/g;
  let ultimo = 0;
  let n = 0;
  for (const m of texto.matchAll(patron)) {
    const i = m.index ?? 0;
    if (i > ultimo) piezas.push(texto.slice(ultimo, i));
    const t = m[0];
    const clase = t.startsWith("<?") ? "text-text-muted" : t.startsWith("<") || t.endsWith(">") ? "font-medium text-accent-soft-text" : "text-info-text";
    piezas.push(<span key={n++} className={clase}>{t}</span>);
    ultimo = i + t.length;
  }
  if (ultimo < texto.length) piezas.push(texto.slice(ultimo));
  return <>{piezas}</>;
}

const conDescarga = (url: string, nombre: string) =>
  `${url}${url.includes("?") ? "&" : "?"}download=${encodeURIComponent(nombre)}`;

export function VistaPreviaArchivo({
  tipo,
  nombre,
  url,
  obtenerUrl,
  alto = 560,
  cargarAlAbrir = true,
}: {
  tipo: string; // "pdf" | "imagen" | "xml"; otro tipo (zip) solo ofrece abrir o descargar
  nombre: string; // nombre del archivo, para los textos y la descarga
  url?: string; // URL ya lista (ejemplos, archivos públicos). Para archivos privados usa obtenerUrl
  obtenerUrl?: () => Promise<RespuestaUrl>; // acción del servidor que firma una URL nueva
  alto?: number; // alto del visor en px
  cargarAlAbrir?: boolean; // false: muestra un botón "Mostrar vista previa" y no pide la URL hasta entonces
}) {
  const [carga, setCarga] = useState<Carga>(cargarAlAbrir ? { estado: "cargando" } : { estado: "inactivo" });
  const [zoom, setZoom] = useState(1);
  const [errorAccion, setErrorAccion] = useState("");
  const conVista = tipo === "pdf" || tipo === "imagen" || tipo === "xml";

  async function pedir(): Promise<Carga> {
    try {
      const r = url ? { url } : obtenerUrl ? await obtenerUrl() : { error: "No hay archivo para mostrar." };
      if (!r.url) return { estado: "error", mensaje: r.error ?? "No se pudo abrir el archivo." };
      if (tipo !== "xml") return { estado: "listo", url: r.url };
      const respuesta = await fetch(r.url);
      if (!respuesta.ok) return { estado: "error", mensaje: "No se pudo leer el XML guardado." };
      return { estado: "listo", url: r.url, xml: formatearXml((await respuesta.text()).slice(0, MAX_XML)) };
    } catch {
      return { estado: "error", mensaje: "No se pudo cargar la vista previa. Conviene revisar la conexión y volver a intentarlo." };
    }
  }

  useEffect(() => {
    if (!cargarAlAbrir || !conVista) return;
    let vigente = true;
    pedir().then((c) => {
      if (vigente) setCarga(c);
    });
    return () => {
      vigente = false;
    };
    // Solo al montar: `obtenerUrl` cambia de identidad en cada render del servidor y no debe volver a firmar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function cargar() {
    setCarga({ estado: "cargando" });
    setCarga(await pedir());
  }

  // Abrir o descargar piden una URL nueva: la de la vista previa pudo vencer. La ventana se abre dentro
  // del clic para que el navegador no la bloquee.
  async function abrir(descargar: boolean) {
    setErrorAccion("");
    const ventana = descargar ? null : window.open("about:blank", "_blank");
    if (ventana) ventana.opener = null;
    const r: RespuestaUrl = url ? { url } : obtenerUrl ? await obtenerUrl().catch(() => ({})) : {};
    if (!r.url) {
      ventana?.close();
      return setErrorAccion(r.error ?? "No se pudo abrir el archivo.");
    }
    if (ventana) {
      ventana.location.href = r.url;
      return;
    }
    // Descarga (o ventana bloqueada): un enlace con `download`. Supabase Storage responde como archivo adjunto
    // cuando la URL firmada lleva ?download=nombre, así que la página actual no se abandona.
    const enlace = document.createElement("a");
    enlace.href = descargar ? conDescarga(r.url, nombre) : r.url;
    if (descargar) enlace.download = nombre;
    else enlace.target = "_blank";
    enlace.rel = "noopener noreferrer";
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
  }

  return (
    <figure className="m-0 flex flex-col overflow-hidden rounded-card border border-border bg-surface shadow-card">
      <figcaption className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border px-4 py-2.5">
        <span className="flex min-w-0 items-center gap-2.5">
          <IconoArchivo tipo={tipo} />
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold">{nombre}</span>
            <span className="text-micro text-text-muted">Archivo original, sin modificar</span>
          </span>
        </span>
        <span className="flex flex-wrap items-center gap-1">
          {tipo === "imagen" && carga.estado === "listo" && (
            <span role="group" aria-label="Zoom" className="mr-1 flex items-center gap-1">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(1, z - 0.5))}
                disabled={zoom <= 1}
                aria-label="Alejar"
                className={clasesBoton({ variante: "secundario", tamano: "sm", className: "w-10 px-0" })}
              >
                <IconoMenos size={16} />
              </button>
              <span aria-live="polite" className="w-12 text-center font-mono text-small tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(4, z + 0.5))}
                disabled={zoom >= 4}
                aria-label="Acercar"
                className={clasesBoton({ variante: "secundario", tamano: "sm", className: "w-10 px-0" })}
              >
                <IconoMas size={16} />
              </button>
            </span>
          )}
          <Boton variante="sutil" tamano="sm" onClick={() => abrir(false)} icono={<IconoAbrirExterno size={16} />}>
            Abrir en otra pestaña
          </Boton>
          <Boton variante="sutil" tamano="sm" onClick={() => abrir(true)} icono={<IconoDescargar size={16} />}>
            Descargar
          </Boton>
        </span>
      </figcaption>

      {errorAccion && (
        <div className="px-4 pt-3">
          <Aviso tono="error" compacto>{errorAccion}</Aviso>
        </div>
      )}

      <div className="relative bg-surface-muted" style={{ height: conVista ? alto : undefined }} aria-busy={carga.estado === "cargando"}>
        {!conVista ? (
          <p className="m-0 px-5 py-8 text-center text-sm text-text-muted">
            Este tipo de archivo no tiene vista previa. Puede abrirse en otra pestaña o descargarse.
          </p>
        ) : carga.estado === "inactivo" ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-5 text-center">
            <p className="m-0 text-sm text-text-muted">La vista previa se carga al solicitarla.</p>
            <Boton variante="secundario" onClick={cargar}>Mostrar vista previa</Boton>
          </div>
        ) : carga.estado === "cargando" ? (
          <div role="status" className="flex h-full flex-col items-center justify-center gap-2 text-sm text-text-muted">
            <IconoGirando size={22} />
            Cargando la vista previa…
          </div>
        ) : carga.estado === "error" ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-5">
            <Aviso tono="error" titulo="No se pudo mostrar el archivo">
              {carga.mensaje}
            </Aviso>
            <Boton variante="secundario" onClick={cargar} icono={<IconoRecargar size={16} />}>
              Volver a intentar
            </Boton>
          </div>
        ) : tipo === "pdf" ? (
          <iframe src={carga.url} title={`Vista previa de ${nombre}`} className="h-full w-full border-0 bg-surface" />
        ) : tipo === "imagen" ? (
          <div className="h-full overflow-auto p-3" tabIndex={0} role="region" aria-label={`Imagen ${nombre}`}>
            {/* next/image no aplica: la URL es firmada, temporal y de otro dominio. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={carga.url}
              alt={`Imagen del documento ${nombre}`}
              style={{ width: `${zoom * 100}%`, maxWidth: "none" }}
              className={`mx-auto block rounded-paper shadow-paper ${zoom === 1 ? "max-h-full object-contain" : ""}`}
            />
          </div>
        ) : (
          <pre
            tabIndex={0}
            aria-label={`Contenido de ${nombre}`}
            className="m-0 h-full overflow-auto p-4 font-mono text-small leading-5 break-all whitespace-pre-wrap text-text"
          >
            <XmlColoreado texto={carga.xml ?? ""} />
          </pre>
        )}
      </div>

      {tipo === "pdf" && carga.estado === "listo" && (
        <p className="m-0 border-t border-border px-4 py-2 text-micro text-text-muted">
          Si el documento no aparece (ocurre en algunos teléfonos), puede usarse &quot;Abrir en otra pestaña&quot;.
        </p>
      )}
    </figure>
  );
}
