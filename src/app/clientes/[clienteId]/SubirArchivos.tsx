"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { IconoCerrar, IconoFlechaDerecha, IconoGirando, IconoMas, IconoSubir } from "@/components/Iconos";
import { estadoDeSubida, ETIQUETA_SUBIDA, seRecibio, type EstadoSubida } from "@/components/resultado-subida";
import { Aviso } from "@/components/ui/Aviso";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import { Insignia } from "@/components/ui/Insignia";
import { IndicadorPasos } from "@/components/ui/Pasos";
import { IconoArchivo, TarjetaArchivo } from "@/components/ui/TarjetaArchivo";
import { extraerZip, MAX_BYTES, MAX_ZIP_BYTES, type ArchivoLeido } from "@/lib/archivos";
import { registrarAccion } from "@/lib/bitacora";
import { revisarZip } from "@/lib/malware";
import { supabase } from "@/lib/supabase";
import { procesarDocumentoArchivo, procesarXml } from "./acciones";
import { guardarArchivoDeCliente } from "./subida";

type Resultado = { nombre: string; texto: string; bien: boolean; estado: EstadoSubida };

const PASOS = [
  { id: "elegir", titulo: "Elegir archivos" },
  { id: "revisar", titulo: "Revisar la lista" },
  { id: "resultado", titulo: "Resultado" },
];

const tamano = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

const cuantos = (n: number) => (n === 1 ? "1 archivo" : `${n} archivos`);

// Subida de facturas a la ficha de un cliente, en tres pasos: elegir → revisar la lista → resultado.
// Los mismos pasos que SubidorXml (bandeja de entrada y enlace del cliente); aquí cada archivo se guarda y se lee
// uno por uno, así que el resultado va apareciendo conforme avanza.
export function SubirArchivos({ clienteId }: { clienteId: string }) {
  const router = useRouter();
  const idCampo = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const [etapa, setEtapa] = useState(0);
  const [elegidos, setElegidos] = useState<File[]>([]);
  const [procesando, setProcesando] = useState(false);
  const [arrastrando, setArrastrando] = useState(false);
  const [resultados, setResultados] = useState<Resultado[]>([]);

  async function guardar(archivo: ArchivoLeido, origen?: string): Promise<Resultado> {
    const nombre = origen ? `${origen} › ${archivo.nombre}` : archivo.nombre;
    // G3: el archivo va al servidor, que lo revisa antes de registrarlo y guardarlo (duplicados, registro, subida
    // y bitácora se hacen allá, en subida.ts). El navegador ya no escribe directo en el almacenamiento.
    const datos = new FormData();
    datos.set("archivo", new File([archivo.bytes as BlobPart], archivo.nombre));
    const guardado = await guardarArchivoDeCliente(clienteId, datos);
    if (!guardado.id) return { nombre, texto: guardado.error ?? "No se pudo guardar", bien: false, estado: "no_recibido" };
    const id = guardado.id;
    const clase = { tipo: guardado.tipo };
    const nota = guardado.nota ?? "";
    if (clase.tipo === "xml") {
      const lectura = await procesarXml(id);
      return { nombre, texto: lectura.texto + nota, bien: lectura.ok, estado: estadoDeSubida({ texto: lectura.texto, bien: lectura.ok }, true) };
    }
    if (clase.tipo === "pdf" || clase.tipo === "imagen") {
      const lectura = await procesarDocumentoArchivo(id);
      return { nombre, texto: lectura.texto + nota, bien: lectura.ok, estado: estadoDeSubida({ texto: lectura.texto, bien: lectura.ok }, true) };
    }
    return { nombre, texto: "Guardado" + nota, bien: true, estado: "recibido" };
  }

  async function procesar(lista: File[]) {
    setProcesando(true);
    const salida: Resultado[] = [];
    // Sin `estado`, el archivo se quedó en el camino: no se recibió.
    const agregar = (r: Omit<Resultado, "estado"> & { estado?: EstadoSubida }) => {
      salida.push({ ...r, estado: r.estado ?? "no_recibido" });
      setResultados([...salida]);
    };
    setResultados([]);

    // Un error inesperado en un archivo (red, servidor) se informa en su renglón y no detiene a los demás.
    const intentar = async (nombre: string, paso: () => Promise<Resultado>) => {
      try {
        agregar(await paso());
      } catch {
        agregar({ nombre, texto: "Error inesperado; vuelve a intentarlo", bien: false });
      }
    };

    try {
      for (const f of lista) {
        if (f.name.toLowerCase().endsWith(".zip")) {
          if (f.size > MAX_ZIP_BYTES) {
            agregar({ nombre: f.name, texto: "El ZIP pasa de 100 MB", bien: false });
            continue;
          }
          let zip: ReturnType<typeof extraerZip>;
          try {
            const bytesZip = new Uint8Array(await f.arrayBuffer());
            // G3: el ZIP se revisa antes de descomprimirlo (bombas, ZIP anidados, programas, macros).
            const riesgo = revisarZip(bytesZip);
            if (riesgo) {
              agregar({ nombre: f.name, texto: riesgo.motivo, bien: false });
              registrarAccion(supabase, "subio", {
                archivo: f.name, cliente_id: clienteId, resultado: riesgo.motivo, rechazado_por_seguridad: true,
              }).catch(() => {});
              continue;
            }
            zip = extraerZip(bytesZip);
          } catch {
            zip = { error: "No se pudo leer el ZIP" };
          }
          if ("error" in zip) {
            agregar({ nombre: f.name, texto: zip.error, bien: false });
            continue;
          }
          zip.rechazados.forEach((r) => agregar({ nombre: `${f.name} › ${r.nombre}`, texto: r.motivo, bien: false }));
          if (zip.archivos.length + zip.rechazados.length === 0) {
            agregar({ nombre: f.name, texto: "El ZIP no contiene archivos", bien: false });
          }
          for (const a of zip.archivos) await intentar(`${f.name} › ${a.nombre}`, () => guardar(a, f.name));
        } else if (f.size > MAX_BYTES) {
          agregar({ nombre: f.name, texto: "Pasa de 20 MB", bien: false });
        } else {
          await intentar(f.name, async () => guardar({ nombre: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }));
        }
      }
    } finally {
      // Pase lo que pase, el botón vuelve a quedar disponible y la lista se actualiza.
      setProcesando(false);
      router.refresh();
    }
  }

  // Al cambiar de paso el foco va al título del paso, para quien usa teclado o lector de pantalla.
  function irA(n: number) {
    setEtapa(n);
    requestAnimationFrame(() => titulo.current?.focus());
  }

  function elegir(lista: File[]) {
    if (lista.length === 0 || procesando) return;
    // El mismo archivo elegido dos veces cuenta una sola vez.
    const clave = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;
    const vistos = new Set(elegidos.map(clave));
    setElegidos([...elegidos, ...lista.filter((f) => !vistos.has(clave(f)))]);
    if (etapa !== 1) irA(1);
  }

  function quitar(i: number) {
    const resto = elegidos.filter((_, j) => j !== i);
    setElegidos(resto);
    if (resto.length === 0) irA(0);
  }

  function empezarDeNuevo() {
    setElegidos([]);
    setResultados([]);
    irA(0);
  }

  function subir() {
    irA(2);
    procesar(elegidos);
  }

  const bien = resultados.filter((r) => seRecibio(r.estado)).length;
  const mal = resultados.length - bien;
  const conError = resultados.filter((r) => r.estado === "con_error").length;

  return (
    <section
      id="subir"
      aria-label="Subir facturas"
      className="flex flex-col rounded-card border border-border bg-surface shadow-card"
    >
      <div className="flex flex-col gap-3 border-b border-border px-5 py-4">
        <div className="flex flex-col gap-0.5">
          <h2 className="m-0 text-subtitle font-semibold">Subir facturas</h2>
          <p className="m-0 text-sm text-text-muted">
            Súbelas tú mismo desde tu equipo. Cada archivo se revisa, se guarda y se lee en el momento.
          </p>
        </div>
        <IndicadorPasos pasos={PASOS} actual={etapa} terminado={etapa === 2 && !procesando} etiqueta="Pasos para subir facturas" />
      </div>

      {/* El selector vive fuera de los pasos para no perderse al cambiar de uno a otro. */}
      <input
        ref={entrada}
        id={`${idCampo}-archivos`}
        type="file"
        multiple
        disabled={procesando}
        accept=".xml,.pdf,.jpg,.jpeg,.png,.zip"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          elegir(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />

      <div className="flex flex-col gap-4 p-5">
        {etapa === 0 && (
          <>
            <h3 ref={titulo} tabIndex={-1} className="m-0 text-body font-semibold outline-none">
              Paso 1 de 3: elige los archivos
            </h3>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setArrastrando(true);
              }}
              onDragLeave={() => setArrastrando(false)}
              onDrop={(e) => {
                e.preventDefault();
                setArrastrando(false);
                elegir(Array.from(e.dataTransfer.files));
              }}
              className={`flex flex-col items-center gap-3 rounded-card border-2 border-dashed px-5 py-10 text-center ${
                arrastrando ? "border-accent bg-accent-soft" : "border-border-strong bg-surface-muted"
              }`}
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-soft text-accent-soft-text">
                <IconoSubir size={22} />
              </span>
              <p className="m-0 text-body">Arrastra aquí los archivos XML, PDF, JPG, PNG o un ZIP con varios documentos.</p>
              <Boton onClick={() => entrada.current?.click()}>Elegir archivos</Boton>
              <p className="m-0 text-small text-text-muted">
                El archivo original se conserva sin modificarse. Límite: 20 MB por archivo y 100 MB por ZIP.
              </p>
            </div>
          </>
        )}

        {etapa === 1 && (
          <>
            <div className="flex flex-col gap-1">
              <h3 ref={titulo} tabIndex={-1} className="m-0 text-body font-semibold outline-none">
                Paso 2 de 3: revisa la lista
              </h3>
              <p className="m-0 text-sm text-text-muted">
                Vas a subir {cuantos(elegidos.length)} a este cliente. Quita los que no correspondan antes de subir.
              </p>
            </div>
            <ul className="m-0 flex list-none flex-col divide-y divide-border-row rounded-card border border-border p-0">
              {elegidos.map((f, i) => {
                const esZip = f.name.toLowerCase().endsWith(".zip");
                const pasado = f.size > (esZip ? MAX_ZIP_BYTES : MAX_BYTES);
                return (
                  <li key={`${f.name}-${i}`} className="flex items-center gap-3 px-3 py-2">
                    <IconoArchivo nombre={f.name} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-semibold">{f.name}</span>
                      <span className="font-mono text-micro text-text-muted">{tamano(f.size)}</span>
                      {pasado && (
                        <span className="text-small font-medium text-warn-text">
                          Pasa del límite de {esZip ? "100 MB por ZIP" : "20 MB por archivo"}: no se va a subir.
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => quitar(i)}
                      aria-label={`Quitar ${f.name}`}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control text-text-muted hover:bg-danger-soft hover:text-danger-text"
                    >
                      <IconoCerrar size={16} />
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <Boton variante="secundario" onClick={() => entrada.current?.click()} icono={<IconoMas size={16} />}>
                  Agregar más
                </Boton>
                <Boton variante="sutil" onClick={empezarDeNuevo}>
                  Quitar todos
                </Boton>
              </div>
              <Boton onClick={subir} icono={<IconoSubir size={16} />}>
                Subir {cuantos(elegidos.length)}
              </Boton>
            </div>
          </>
        )}

        {etapa === 2 && (
          <>
            <div className="flex flex-col gap-1">
              <h3 ref={titulo} tabIndex={-1} className="m-0 text-body font-semibold outline-none">
                Paso 3 de 3: resultado
              </h3>
              <p className="m-0 text-sm text-text-muted">Esto pasó con cada archivo.</p>
            </div>
            {procesando ? (
              <Aviso tono="info" resultado titulo="Subiendo y leyendo los archivos…">
                <span className="flex items-center gap-2">
                  <IconoGirando size={16} />
                  {resultados.length === 0
                    ? "No cierres esta página."
                    : `Van ${cuantos(resultados.length)}. No cierres esta página.`}
                </span>
              </Aviso>
            ) : (
              <Aviso
                tono={mal === 0 ? (conError > 0 ? "aviso" : "exito") : bien === 0 ? "error" : "aviso"}
                resultado
                titulo={
                  mal === 0
                    ? `Se ${bien === 1 ? "recibió" : "recibieron"} ${cuantos(bien)}.`
                    : bien === 0
                      ? `No se recibió ${mal === 1 ? "el archivo" : "ningún archivo"}.`
                      : `Se ${bien === 1 ? "recibió" : "recibieron"} ${cuantos(bien)} y ${mal === 1 ? "1 no se pudo recibir" : `${mal} no se pudieron recibir`}.`
                }
              >
                {mal > 0 && <span>Revisa el motivo junto a cada archivo que no se recibió y vuelve a intentarlo.</span>}
                {conError > 0 && <span>Revisa el motivo junto a cada archivo marcado con error.</span>}
              </Aviso>
            )}
            {/* Siempre montada: los lectores de pantalla anuncian mejor una región que ya existía. */}
            <ul
              aria-live="polite"
              aria-busy={procesando}
              className="m-0 flex list-none flex-col divide-y divide-border-row rounded-card border border-border p-0 empty:hidden"
            >
              {resultados.map((r, i) => (
                <li key={i}>
                  <TarjetaArchivo
                    nombre={r.nombre}
                    detalle={r.bien ? r.texto : undefined}
                    aviso={r.bien ? undefined : r.texto}
                    acciones={<Insignia tono={ETIQUETA_SUBIDA[r.estado].tono}>{ETIQUETA_SUBIDA[r.estado].texto}</Insignia>}
                  />
                </li>
              ))}
            </ul>
            {!procesando && (
              <div className="flex flex-wrap gap-2">
                <BotonEnlace href={`/clientes/${clienteId}#archivos`} iconoFinal={<IconoFlechaDerecha size={16} />}>
                  Ver los archivos del cliente
                </BotonEnlace>
                <Boton variante="secundario" onClick={empezarDeNuevo} icono={<IconoMas size={16} />}>
                  Subir más archivos
                </Boton>
                {mal > 0 && (
                  <Boton variante="sutil" onClick={() => irA(1)}>
                    Volver a la lista
                  </Boton>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
