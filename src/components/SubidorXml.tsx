"use client";

import { useId, useRef, useState } from "react";
import type { ResultadoEnvio } from "@/app/clientes/[clienteId]/acciones";
import { IconoAlerta, IconoCerrar, IconoCheckCirculo, IconoErrorCirculo, IconoMas, IconoSubir } from "@/components/Iconos";
import { Aviso } from "@/components/ui/Aviso";
import { Boton, clasesBoton } from "@/components/ui/Boton";
import { quedoExcluida, seRecibio } from "@/components/resultado-subida";
import { IndicadorPasos } from "@/components/ui/Pasos";
import { IconoArchivo } from "@/components/ui/TarjetaArchivo";

type Respuesta = { resultados: ResultadoEnvio[]; error?: string };

const PASOS = [
  { id: "elegir", titulo: "Elegir archivos" },
  { id: "revisar", titulo: "Revisar la lista" },
  { id: "resultado", titulo: "Resultado" },
];

const tamano = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

const cuantos = (n: number) => (n === 1 ? "1 archivo" : `${n} archivos`);

// Subida de facturas en tres pasos: elegir → revisar la lista → resultado.
// Lo usan la bandeja de entrada y el enlace del cliente. `enviar` recibe un FormData con los archivos en "archivos".
export function SubidorXml({
  enviar,
  etiqueta = "Elegir archivos XML",
  aceptar = ".xml,application/xml,text/xml",
  pista = "Hasta 20 archivos.",
  pasosPrevios = [],
}: {
  enviar: (datos: FormData) => Promise<Respuesta>;
  etiqueta?: string; // texto del botón que abre el selector de archivos
  aceptar?: string; // atributo accept del selector; sus extensiones también filtran lo que se arrastra
  pista?: string; // límite o consejo, bajo el botón
  // Pasos que la persona ya hizo antes de llegar aquí (por ejemplo, escribir la contraseña del enlace):
  // se dibujan como hechos en el indicador y cuentan en "Paso 2 de 4".
  pasosPrevios?: { id: string; titulo: string }[];
}) {
  const id = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const [paso, setPaso] = useState(0);
  const [archivos, setArchivos] = useState<File[]>([]);
  const [arrastrando, setArrastrando] = useState(false);
  const [omitidos, setOmitidos] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [resultados, setResultados] = useState<ResultadoEnvio[]>([]);

  const extensiones = aceptar.split(",").map((x) => x.trim().toLowerCase()).filter((x) => x.startsWith("."));
  const aceptado = (f: File) => extensiones.length === 0 || extensiones.some((x) => f.name.toLowerCase().endsWith(x));

  // Al cambiar de paso el foco va al título del paso, para quien usa teclado o lector de pantalla.
  function irA(n: number) {
    setPaso(n);
    requestAnimationFrame(() => titulo.current?.focus());
  }

  function agregar(lista: File[]) {
    const buenos = lista.filter(aceptado);
    setOmitidos(lista.length - buenos.length);
    if (buenos.length === 0) return;
    // El mismo archivo elegido dos veces cuenta una sola vez.
    const clave = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;
    const vistos = new Set(archivos.map(clave));
    setArchivos([...archivos, ...buenos.filter((f) => !vistos.has(clave(f)))]);
    setError("");
    if (paso !== 1) irA(1);
  }

  function quitar(i: number) {
    const resto = archivos.filter((_, j) => j !== i);
    setArchivos(resto);
    if (resto.length === 0) irA(0);
  }

  function empezarDeNuevo() {
    setArchivos([]);
    setResultados([]);
    setError("");
    setOmitidos(0);
    irA(0);
  }

  async function subir() {
    setError("");
    setEnviando(true);
    const datos = new FormData();
    archivos.forEach((f) => datos.append("archivos", f));
    let respuesta: Respuesta;
    try {
      respuesta = await enviar(datos);
    } catch {
      respuesta = { resultados: [], error: "No se pudieron enviar los archivos. Conviene revisar la conexión y volver a intentarlo." };
    }
    setEnviando(false);
    if (respuesta.error) return setError(respuesta.error);
    setResultados(respuesta.resultados);
    irA(2);
  }

  const previos = pasosPrevios.length;
  const total = previos + PASOS.length;

  const bien = resultados.filter(seRecibio).length;
  const mal = resultados.length - bien;
  const sinCliente = resultados.filter((r) => r.sinCliente).length;
  const excluidas = resultados.filter((r) => quedoExcluida(r.texto)).length;

  return (
    <section
      aria-label="Subir facturas"
      className="flex flex-col rounded-card border border-border bg-surface shadow-card"
    >
      <div className="border-b border-border px-5 py-4">
        <IndicadorPasos pasos={previos ? [...pasosPrevios, ...PASOS] : PASOS} actual={previos + paso} terminado={paso === 2} etiqueta="Pasos para subir facturas" />
      </div>

      {/* El selector vive fuera de los pasos para no perderse al cambiar de uno a otro. */}
      <input
        ref={entrada}
        id={`${id}-archivos`}
        type="file"
        accept={aceptar}
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          agregar(Array.from(e.currentTarget.files ?? []));
          e.currentTarget.value = "";
        }}
      />

      <div className="flex flex-col gap-4 p-5">
        {paso === 0 && (
          <>
            <h2 ref={titulo} tabIndex={-1} className="m-0 text-subtitle font-semibold outline-none">
              Paso {previos + 1} de {total}: elegir los archivos
            </h2>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setArrastrando(true);
              }}
              onDragLeave={() => setArrastrando(false)}
              onDrop={(e) => {
                e.preventDefault();
                setArrastrando(false);
                agregar(Array.from(e.dataTransfer.files));
              }}
              className={`flex flex-col items-center gap-3 rounded-card border-2 border-dashed px-5 py-10 text-center ${
                arrastrando ? "border-accent bg-accent-soft" : "border-border-strong bg-surface-muted"
              }`}
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent-soft-text">
                <IconoSubir size={22} />
              </span>
              <p className="m-0 text-body">Los archivos pueden arrastrarse aquí o elegirse del equipo.</p>
              <Boton onClick={() => entrada.current?.click()}>{etiqueta}</Boton>
              <p className="m-0 text-small text-text-muted">{pista}</p>
            </div>
          </>
        )}

        {paso === 1 && (
          <>
            <div className="flex flex-col gap-1">
              <h2 ref={titulo} tabIndex={-1} className="m-0 text-subtitle font-semibold outline-none">
                Paso {previos + 2} de {total}: revisar la lista
              </h2>
              <p className="m-0 text-sm text-text-muted">
                Se van a enviar {cuantos(archivos.length)}. Conviene quitar los que no correspondan antes de enviar.
              </p>
            </div>
            <ul className="m-0 flex list-none flex-col divide-y divide-border-row rounded-card border border-border p-0">
              {archivos.map((f, i) => (
                <li key={`${f.name}-${i}`} className="flex items-center gap-3 px-3 py-2">
                  <IconoArchivo nombre={f.name} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-semibold">{f.name}</span>
                    <span className="font-mono text-micro text-text-muted">{tamano(f.size)}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => quitar(i)}
                    disabled={enviando}
                    aria-label={`Quitar ${f.name}`}
                    className={clasesBoton({ variante: "peligro-sutil", tamano: "sm", className: "h-10 min-w-10 shrink-0 !px-0" })}
                  >
                    <IconoCerrar size={16} />
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <Boton variante="secundario" onClick={() => entrada.current?.click()} disabled={enviando} icono={<IconoMas size={16} />}>
                  Agregar más
                </Boton>
                <Boton variante="sutil" onClick={empezarDeNuevo} disabled={enviando}>
                  Quitar todos
                </Boton>
              </div>
              <Boton onClick={subir} cargando={enviando} textoCargando="Enviando…" icono={<IconoSubir size={16} />}>
                Enviar {cuantos(archivos.length)}
              </Boton>
            </div>
            <p className="m-0 text-small text-text-muted">{pista}</p>
          </>
        )}

        {paso === 2 && (
          <>
            <div className="flex flex-col gap-1">
              <h2 ref={titulo} tabIndex={-1} className="m-0 text-subtitle font-semibold outline-none">
                Paso {previos + 3} de {total}: resultado
              </h2>
              <p className="m-0 text-sm text-text-muted">Esto pasó con cada archivo.</p>
            </div>
            <Aviso
              tono={mal === 0 ? (sinCliente + excluidas > 0 ? "aviso" : "exito") : bien === 0 ? "error" : "aviso"}
              resultado
              titulo={
                mal === 0
                  ? `Se ${bien === 1 ? "recibió" : "recibieron"} ${cuantos(bien)}.`
                  : bien === 0
                    ? `No se recibió ${mal === 1 ? "el archivo" : "ningún archivo"}.`
                    : `Se ${bien === 1 ? "recibió" : "recibieron"} ${cuantos(bien)} y ${mal === 1 ? "1 no se pudo recibir" : `${mal} no se pudieron recibir`}.`
              }
            >
              {mal > 0 && <span>Cada archivo marcado con error indica el motivo y puede volver a enviarse.</span>}
              {excluidas > 0 && <span className="block">{excluidas === 1 ? "1 quedó" : `${excluidas} quedaron`} fuera de los resúmenes; el motivo aparece junto al archivo.</span>}
              {sinCliente > 0 && (
                <span>
                  {sinCliente === 1 ? "1 quedó sin cliente" : `${sinCliente} quedaron sin cliente`}.{" "}
                  <a href="#sin-cliente" className="font-semibold">Asignar a un cliente</a>
                </span>
              )}
            </Aviso>
            <ul className="m-0 flex list-none flex-col divide-y divide-border-row rounded-card border border-border p-0">
              {resultados.map((r, i) => (
                <li key={i} className="flex items-start gap-3 px-3 py-2.5">
                  <span className={`mt-0.5 ${r.sinCliente || quedoExcluida(r.texto) ? "text-warn-text" : r.bien ? "text-success-text" : "text-danger-text"}`}>
                    {r.sinCliente || quedoExcluida(r.texto) ? <IconoAlerta size={18} /> : r.bien ? <IconoCheckCirculo size={18} /> : <IconoErrorCirculo size={18} />}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col text-sm">
                    <span className="font-semibold break-all">{r.nombre}</span>
                    <span className={seRecibio(r) ? "text-text-muted" : "font-medium text-danger-text"}>
                      <span className="sr-only">{quedoExcluida(r.texto) ? "Recibido, excluida: " : r.bien ? "Recibido: " : "Error: "}</span>
                      {r.texto}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Boton onClick={empezarDeNuevo} icono={<IconoMas size={16} />}>
                Subir más archivos
              </Boton>
              {mal > 0 && (
                <Boton variante="secundario" onClick={() => irA(1)}>
                  Volver a la lista
                </Boton>
              )}
            </div>
          </>
        )}

        <div aria-live="polite" className="flex flex-col gap-2 empty:hidden">
          {omitidos > 0 && paso < 2 && (
            <Aviso tono="aviso" compacto resultado>
              {omitidos === 1 ? "Se omitió 1 archivo" : `Se omitieron ${omitidos} archivos`} de un tipo que aquí no se acepta.
            </Aviso>
          )}
          {error && <Aviso tono="error" compacto>{error}</Aviso>}
        </div>
      </div>
    </section>
  );
}
