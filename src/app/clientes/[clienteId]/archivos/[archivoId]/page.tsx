import { esCancelada, estadoVisibleDeArchivo } from "@/lib/cancelada";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { Aviso } from "@/components/ui/Aviso";
import { Ayuda, AyudaTermino } from "@/components/ui/Ayuda";
import { BotonEnlace } from "@/components/ui/Boton";
import { Insignia, InsigniaEstado } from "@/components/ui/Insignia";
import { EncabezadoPagina, EstadoVacio } from "@/components/ui/Pagina";
import { Pestanas } from "@/components/ui/Pestanas";
import { RecorridoProceso, SiguientePaso } from "@/components/ui/Recorrido";
import { Fila, Tabla, Td, Th, ThAcciones } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { TarjetaArchivo } from "@/components/ui/TarjetaArchivo";
import { datosDeDetalle, VistaFactura } from "@/components/ui/VistaFactura";
import { VistaPreviaArchivo } from "@/components/ui/VistaPreviaArchivo";
import { describir, FORMA_PAGO, METODO_PAGO, MONEDA, TIPO_COMPROBANTE } from "@/lib/catalogos-cfdi";
import { detalleCfdi } from "@/lib/cfdi";
import { NOMBRE_APP } from "@/lib/config";
import { CAMPOS_CORREGIBLES, valorParaEditar, type CampoCorregible } from "@/lib/correccion-lectura";
import {
  getArchivoParaVer, getCliente, getDescripcionesSat, getHistorialArchivo, getPerfil, getRelacionesArchivo,
} from "@/lib/datos";
import { getVinculosArchivo } from "@/lib/datos-vinculos";
import { detallePdfArchivo, lecturaParaMostrar } from "@/lib/detalle-pdf";
import { fechaHoraMx } from "@/lib/formato";
import { getCorreccionesArchivo, getFacturaParaCorregir } from "@/lib/lectura-guardada";
import { textoRetencionDeCfdi } from "@/lib/retencion";
import { aPesos, textoTipoCambio } from "@/lib/tipo-cambio";
import { AvisosDeArchivo } from "@/app/revision/[facturaId]/AvisosFactura";
import { urlArchivo } from "../../acciones";
import { BotonActualizarXml } from "./BotonActualizarXml";
import { BotonSat } from "./BotonSat";
import { LecturaDocumento } from "./LecturaDocumento";
import { ReprocesarPdf } from "./ReprocesarPdf";

export const metadata = { title: `Detalle del CFDI · ${NOMBRE_APP}` };

const TIPO_RELACION: Record<string, string> = {
  "01": "Nota de crédito",
  "02": "Nota de débito",
  "03": "Devolución",
  "04": "Sustitución de CFDI previo",
  "05": "Traslado",
  "06": "Factura de anticipo",
  "07": "Aplicación de anticipo",
};

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

// Los datos que no se pudieron leer de un PDF o una imagen llegan como "PENDIENTE: motivo".
const esPendiente = (valor: unknown): valor is string => typeof valor === "string" && valor.startsWith("PENDIENTE");

function dinero(valor: string | null, moneda: string | null) {
  if (valor === null) return "—";
  if (esPendiente(valor)) return valor;
  const n = Number(valor);
  try {
    return n.toLocaleString("es-MX", { style: "currency", currency: moneda?.length === 3 ? moneda : "MXN" });
  } catch {
    return n.toLocaleString("es-MX", { minimumFractionDigits: 2 });
  }
}

// Fecha como viene en el CFDI ("2026-10-15T12:00:00", hora local) → "15 oct 2026, 12:00". Sin Date, para que la
// zona horaria no la mueva. Lo que no sea una fecha (por ejemplo, "PENDIENTE: …") se devuelve igual.
function fechaCfdi(valor: string | null) {
  if (!valor) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(valor);
  return m ? `${Number(m[3])} ${MESES[Number(m[2]) - 1] ?? m[2]} ${m[1]}, ${m[4]}:${m[5]}` : valor;
}

// Un grupo de datos leídos, con su título.
function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col">
      <h3 className="m-0 pb-1.5 text-micro font-semibold tracking-wider text-text-muted uppercase">{titulo}</h3>
      <dl className="m-0 flex flex-col">{children}</dl>
    </section>
  );
}

// Un dato con su etiqueta. Lo que no se pudo leer se marca con insignia y su motivo, no solo con color.
function Dato({
  etiqueta, valor, ayuda, mono, fuerte,
}: {
  etiqueta: string;
  valor: ReactNode;
  ayuda?: ReactNode; // "¿Qué es esto?" junto a la etiqueta
  mono?: boolean;
  fuerte?: boolean;
}) {
  const motivo = esPendiente(valor) ? valor.replace(/^PENDIENTE:?\s*/, "") : null;
  return (
    <div className="flex items-start justify-between gap-4 border-t border-border-row py-2 text-sm">
      <dt className={`flex shrink-0 items-center gap-1 ${fuerte ? "font-semibold" : "text-text-muted"}`}>
        {etiqueta}
        {ayuda}
      </dt>
      {motivo !== null ? (
        <dd className="m-0 flex min-w-0 flex-col items-end gap-0.5 text-right">
          <Insignia tono="aviso">Sin leer</Insignia>
          {motivo && <span className="text-small text-text-muted">{motivo}</span>}
        </dd>
      ) : (
        <dd className={`m-0 min-w-0 text-right break-words ${mono ? "font-mono tabular-nums" : ""} ${fuerte ? "font-bold" : ""}`}>
          {valor}
        </dd>
      )}
    </div>
  );
}

type Evento = { en: string; contenido: ReactNode };

export default async function DetalleArchivoPage({
  params,
}: {
  params: Promise<{ clienteId: string; archivoId: string }>;
}) {
  const { clienteId, archivoId } = await params;
  const cliente = await getCliente(clienteId);
  if (!cliente) notFound();
  const encontrado = await getArchivoParaVer(clienteId, archivoId);
  // E5: las imágenes (fotos y escaneos leídos por OCR) se muestran igual que un PDF.
  if (!encontrado || !["xml", "pdf", "imagen"].includes(encontrado.archivo.tipo)) notFound();
  const { archivo, xml, sat } = encontrado;
  const esImagen = archivo.tipo === "imagen";
  const esPdf = archivo.tipo === "pdf" || esImagen;
  const perfil = await getPerfil();
  // G7: solo el administrador y el contador consultan al SAT, corrigen una lectura o la confirman. El auxiliar ve
  // la pantalla en consulta (las acciones y la base también se lo impiden).
  const puedeDecidir = perfil?.rol === "administrador" || perfil?.rol === "contador";

  const detalle = esPdf
    ? await detallePdfArchivo(archivoId, archivo.ruta_original, archivo.tipo)
    : xml === null ? { error: "No se pudo abrir el archivo guardado" } : detalleCfdi(xml);
  const d = "error" in detalle ? null : detalle;
  const catalogos = d && !esPdf
    ? await getDescripcionesSat([d.receptor.uso ?? ""], [d.emisor.regimen ?? "", d.receptor.regimen ?? ""])
    : null;
  const nombre = archivo.ruta_original.split("/").pop() ?? "";
  const [historial, relaciones, factura, correcciones, lectura] = await Promise.all([
    getHistorialArchivo(archivoId),
    getRelacionesArchivo(archivoId),
    // La factura de este archivo tal como está guardada: su estado decide el "Siguiente paso" (solo lectura).
    getFacturaParaCorregir(archivoId),
    esPdf ? getCorreccionesArchivo(archivoId) : [],
    // La misma lectura que usó el resumen de arriba (una sola vez por solicitud).
    esPdf ? lecturaParaMostrar(archivoId, archivo.ruta_original, archivo.tipo).then((l) => l.lectura) : null,
  ]);
  // E2 y E8: facturas que relacionan a esta y documentos (PDF) vinculados. Si algo falla, la página sigue sin esas secciones.
  const vinculos = await getVinculosArchivo(archivoId).catch(() => null);
  const rutaArchivo = (id: string) => `/clientes/${cliente.id}/archivos/${id}`;
  const fichaCliente = `/clientes/${cliente.id}`;

  // E6 y E7: el panel de lectura y corrección es de los documentos leídos de PDF o imagen. El XML manda (RN-04):
  // si la factura ya viene de un XML, no hay nada que corregir aquí.
  const conLectura = esPdf && Boolean(lectura || factura) && !(factura && factura.fuente !== "pdf");
  const documento = esImagen ? "la imagen" : esPdf ? "el PDF" : "el XML";
  const otraMoneda = d && d.moneda && d.moneda !== "MXN" && d.moneda !== "XXX" && d.total ? d.moneda : null;

  // --- El documento: el archivo tal como llegó y la hoja armada con lo que se leyó ---
  const original = (
    <VistaPreviaArchivo
      tipo={archivo.tipo}
      nombre={nombre}
      obtenerUrl={urlArchivo.bind(null, archivo.ruta_original)}
      alto={620}
    />
  );
  // La misma regla que al guardar la factura: si el RFC del cliente es el emisor, la emitió; si es el receptor, la recibió.
  const rfcCliente = cliente.rfc.toUpperCase();
  const relacion =
    d?.emisor.rfc?.toUpperCase() === rfcCliente ? "emitida" : d?.receptor.rfc?.toUpperCase() === rfcCliente ? "recibida" : null;
  const leida = d ? (
    <VistaFactura factura={datosDeDetalle(d, { estadoSat: sat?.estado, fuente: esPdf ? "pdf" : "xml", relacion })} />
  ) : null;

  // --- Historial: lo que pasó con el archivo, en orden, junto con las correcciones y la confirmación de la lectura ---
  const eventos: Evento[] = [
    ...historial.map((h) => ({
      en: h.ocurrido_en as string,
      contenido: (
        <>
          <InsigniaEstado tipo="archivo" estado={h.estado} />
          {h.motivo && <span className="text-sm break-words">{h.motivo}</span>}
        </>
      ),
    })),
    ...correcciones.map((c) => ({
      en: c.en,
      contenido: (
        <>
          <span className="text-sm font-semibold">
            Corrección de &quot;{CAMPOS_CORREGIBLES[c.campo as CampoCorregible]?.etiqueta ?? c.campo}&quot;
          </span>
          <span className="text-sm break-all">
            De <span className="text-text-muted">&quot;{c.anterior === null ? "sin dato" : valorParaEditar(c.campo, c.anterior)}&quot;</span> a{" "}
            <span className="font-semibold">&quot;{c.nuevo === null ? "sin dato" : valorParaEditar(c.campo, c.nuevo)}&quot;</span>
          </span>
          <span className="text-small text-text-muted">Por {c.por}</span>
        </>
      ),
    })),
    ...(lectura?.confirmadaEn
      ? [{
          en: lectura.confirmadaEn,
          contenido: (
            <>
              <span className="text-sm font-semibold">Lectura confirmada</span>
              {lectura.confirmadaPor && <span className="text-small text-text-muted">Por {lectura.confirmadaPor}</span>}
            </>
          ),
        }]
      : []),
  ].sort((a, b) => new Date(a.en).getTime() - new Date(b.en).getTime());

  // --- Siguiente paso, según cómo está el archivo y su factura ---
  let paso: { texto: string; detalle?: string; href: string; etiqueta: string; listo?: boolean };
  if (vinculos?.reemplazadoPor) {
    paso = {
      texto: "Abrir el XML de esta factura",
      detalle: "La lectura de este documento se reemplazó por la del XML: los datos que valen están ahí.",
      href: rutaArchivo(vinculos.reemplazadoPor.id),
      etiqueta: "Abrir el XML",
    };
  } else if (!factura) {
    paso = esPdf && archivo.estado === "recibido"
      ? {
          texto: "Leer el documento",
          detalle: "Este documento todavía no se ha leído como factura. La lectura se inicia con \"Leer el documento\" en esta página.",
          href: "#datos-leidos",
          etiqueta: "Ir a \"Leer el documento\"",
        }
      : {
          texto: esPdf ? "Se requiere el XML de esta factura o un documento más claro" : "Se requiere cargar de nuevo el XML de esta factura",
          detalle: "No hay una factura leída de este archivo. Puede cargarse otro desde la ficha del cliente.",
          href: fichaCliente,
          etiqueta: "Ir a la ficha del cliente",
        };
  } else if (factura.estadoRevision === "por_confirmar") {
    paso = puedeDecidir && conLectura
      ? {
          texto: "Comparación de los datos con el original y confirmación de la lectura",
          detalle: "Mientras esté \"Por confirmar\", la factura no entra a ningún resumen.",
          href: "#lectura",
          etiqueta: "Ir a la lectura",
        }
      : {
          texto: "El administrador o el contador deben confirmar la lectura",
          detalle: "Mientras esté \"Por confirmar\", la factura no entra a ningún resumen.",
          href: fichaCliente,
          etiqueta: "Volver al cliente",
        };
  } else if (factura.estadoRevision === "por_revisar") {
    paso = {
      texto: puedeDecidir ? "Revisión y aprobación de la factura" : "La factura espera revisión",
      detalle: factura.fuente === "pdf"
        ? "Si después llega el XML, al cargarlo sus datos reemplazan a los leídos del documento."
        : "Su categoría debe comprobarse y aprobarse para que entre al resumen del periodo.",
      href: `/revision/${factura.id}`,
      etiqueta: puedeDecidir ? "Revisar la factura" : "Ver la revisión",
    };
  } else if (factura.estadoRevision === "clasificado") {
    paso = {
      listo: true,
      texto: "Esta factura ya está aprobada",
      detalle: "Ya cuenta en el resumen de su periodo. No queda nada por hacer con este archivo.",
      href: fichaCliente,
      etiqueta: "Volver al cliente",
    };
  } else {
    paso = {
      texto: "Esta factura está excluida: no entra al resumen",
      detalle: "Se conserva con su motivo, visible en la revisión de la factura.",
      href: `/revision/${factura.id}`,
      etiqueta: "Ver la revisión",
    };
  }

  return (
    <AppShell active="/clientes" ancho="completo">
      <EncabezadoPagina
        migas={[
          { etiqueta: "Clientes", href: "/clientes" },
          { etiqueta: cliente.razonSocial, href: fichaCliente },
          { etiqueta: nombre || "Archivo" },
        ]}
        titulo={<span className="break-all">{nombre || "Archivo"}</span>}
        descripcion={
          conLectura
            ? `Comparación de ${documento} original con lo leído, para corregir lo que no coincida.`
            : `${documento.charAt(0).toUpperCase()}${documento.slice(1)} tal como llegó y los datos que se leyeron de él.`
        }
        acciones={
          factura && factura.estadoRevision !== "por_confirmar" ? (
            <BotonEnlace href={`/revision/${factura.id}`} variante="secundario">
              {factura.estadoRevision === "por_revisar" && puedeDecidir ? "Revisar la factura" : "Ver la revisión de la factura"}
            </BotonEnlace>
          ) : undefined
        }
      >
        <span className="inline-flex items-center gap-1.5">
          Archivo
          <InsigniaEstado tipo="archivo" estado={estadoVisibleDeArchivo(archivo.estado, archivo.motivo_error)} />
        </span>
        {factura && (
          <span className="inline-flex items-center gap-1.5">
            Factura
            <InsigniaEstado tipo="revision" estado={factura.estadoRevision} />
            {factura.estadoRevision === "por_confirmar" && <AyudaTermino termino="porConfirmar" />}
          </span>
        )}
        {sat && <InsigniaEstado tipo="sat" estado={sat.estado} />}
        {d &&
          (esPdf ? (
            <Insignia tono="aviso">{esImagen ? "Leída de una imagen" : "Leída de un PDF"}</Insignia>
          ) : (
            <Insignia tono="neutro" icono={false}>Leída del XML (datos exactos)</Insignia>
          ))}
        {archivo.recibido_en && <span>Recibido el {fechaHoraMx(archivo.recibido_en)}</span>}
      </EncabezadoPagina>

      <RecorridoProceso actual="leer" enlaces={{ leer: fichaCliente }} />

      {/* Lo que pide atención, de lo que más pesa a lo que menos. Si no hay nada, el bloque no ocupa lugar. */}
      <div className="flex flex-col gap-2.5 empty:hidden">
        {esCancelada(archivo.estado, archivo.motivo_error) && (
          <Aviso tono="aviso" titulo="Factura cancelada ante el SAT">
            El archivo se leyó correctamente. La factura no entra a los resúmenes y no requiere reintentar ni solicitarla de nuevo.
          </Aviso>
        )}
        {archivo.estado === "error" && !esCancelada(archivo.estado, archivo.motivo_error) && archivo.motivo_error && (
          <Aviso
            tono="error"
            titulo="Este archivo quedó con error"
            accion={
              <BotonEnlace href={fichaCliente} variante="secundario" tamano="sm">
                Ir a la ficha del cliente
              </BotonEnlace>
            }
          >
            <p className="m-0">{archivo.motivo_error}</p>
            <p className="m-0">Desde la ficha del cliente puede reintentarse la lectura o cargarse el archivo de nuevo.</p>
          </Aviso>
        )}
        {conLectura && lectura?.aviso && lectura.aviso !== archivo.motivo_error && (
          <Aviso tono="aviso" titulo="No se pudo leer como factura">
            <p className="m-0">{lectura.aviso}</p>
            {lectura.calidad && !lectura.calidad.suficiente && (
              <p className="m-0">
                Se recomienda volver a escanear o fotografiar el documento con mejor luz, enfoque y resolución, o cargar el XML.
              </p>
            )}
          </Aviso>
        )}
        {vinculos?.reemplazadoPor && (
          <Aviso
            tono="info"
            titulo="Los datos que valen son los del XML"
            accion={
              <BotonEnlace href={rutaArchivo(vinculos.reemplazadoPor.id)} variante="secundario" tamano="sm">
                Abrir el XML
              </BotonEnlace>
            }
          >
            <p className="m-0">
              La lectura de este documento se reemplazó por la del XML de la misma factura:{" "}
              <span className="font-semibold break-all">{vinculos.reemplazadoPor.nombre}</span>.
            </p>
          </Aviso>
        )}
        {/* F3 e I3: emisor en la lista 69-B y anomalías de la factura (solo avisos). */}
        <AvisosDeArchivo archivoId={archivo.id} />
        {d && esPdf && (
          <Aviso tono="aviso" titulo={esImagen ? "Los datos se leyeron de una imagen" : "Los datos se leyeron de un PDF"}>
            <p className="m-0">
              Lo marcado &quot;Sin leer&quot; no se pudo leer o no es claro. Los datos deben compararse con el documento original y confirmarse contra el XML cuando llegue.
            </p>
            {d.notas && d.notas.length > 0 && (
              <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
                {d.notas.map((n) => <li key={n}>{n}</li>)}
              </ul>
            )}
          </Aviso>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        {/* Columna del documento: en pantallas anchas se queda a la vista mientras se recorren los datos. */}
        <div className="flex min-w-0 flex-col gap-6 xl:sticky xl:top-6 xl:max-h-[calc(100vh-3rem)] xl:overflow-y-auto">
          <Tarjeta
            id="documento"
            className="scroll-mt-6"
            titulo="El documento"
            descripcion={
              leida
                ? "\"Archivo original\" es el archivo tal como llegó; \"Factura leída\" muestra los datos que se extrajeron de él."
                : "El archivo tal como llegó."
            }
          >
            {leida ? (
              <Pestanas
                etiqueta="Vistas del documento"
                // Con un PDF o una imagen lo que importa es comparar contra el original; con un XML, la hoja ya armada.
                inicial={esPdf ? "original" : "leida"}
                pestanas={[
                  { id: "original", etiqueta: "Archivo original", contenido: original },
                  { id: "leida", etiqueta: "Factura leída", contenido: leida },
                ]}
              />
            ) : (
              original
            )}
          </Tarjeta>
        </div>

        {/* Columna de los datos: lectura y corrección, datos completos, SAT, relaciones e historial. */}
        <div className="flex min-w-0 flex-col gap-6">
          {/* E6 y E7: cada campo leído con su confianza y su corrección, con el original al lado. */}
          {conLectura && (
            <LecturaDocumento
              archivoId={archivo.id}
              tipo={esImagen ? "imagen" : "pdf"}
              lectura={lectura}
              factura={factura}
              puedeCorregir={puedeDecidir}
            />
          )}

          {!d ? (
            <Tarjeta id="datos-leidos" className="scroll-mt-6" titulo="Datos leídos">
              <EstadoVacio
                compacto
                titulo="No hay datos leídos de este archivo"
                descripcion={
                  <>
                    {"error" in detalle ? `${detalle.error}.` : ""}{" "}
                    {esPdf && archivo.estado === "recibido"
                      ? "La lectura puede solicitarse ahora."
                      : esPdf
                        ? "El XML de la factura o un documento más claro se cargan desde la ficha del cliente."
                        : "El XML se carga de nuevo desde la ficha del cliente."}
                  </>
                }
                accion={
                  esPdf && archivo.estado === "recibido" ? (
                    <ReprocesarPdf archivoId={archivo.id} />
                  ) : (
                    <BotonEnlace href={fichaCliente} variante="secundario">
                      Ir a la ficha del cliente
                    </BotonEnlace>
                  )
                }
              />
            </Tarjeta>
          ) : (
            <>
              <Tarjeta
                id="datos-leidos"
                className="scroll-mt-6"
                titulo="Datos de la factura"
                descripcion={
                  esPdf
                    ? "Todo lo que se leyó del documento. Lo que no se pudo leer aparece como \"Sin leer\"."
                    : "Todo lo que trae el XML, con las claves del SAT en palabras."
                }
              >
                <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-x-10 gap-y-6">
                  <Grupo titulo="Datos generales">
                    <Dato etiqueta="Tipo de comprobante" valor={`${describir(TIPO_COMPROBANTE, d.tipo)}${relacion === "recibida" ? " (del emisor)" : ""}`} />
                    <Dato etiqueta="Serie" valor={d.serie ?? "—"} />
                    <Dato etiqueta="Folio" valor={d.folio ?? "—"} />
                    <Dato etiqueta="Fecha de emisión" valor={fechaCfdi(d.fecha)} />
                    <Dato etiqueta="Lugar de expedición" valor={d.lugarExpedicion ?? "—"} />
                    <Dato
                      etiqueta="Método de pago"
                      ayuda={d.metodoPago === "PPD" || d.metodoPago === "PUE" ? <AyudaTermino termino={d.metodoPago === "PPD" ? "ppd" : "pue"} /> : undefined}
                      valor={describir(METODO_PAGO, d.metodoPago)}
                    />
                    <Dato etiqueta="Forma de pago" valor={describir(FORMA_PAGO, d.formaPago)} />
                    {d.version && <Dato etiqueta="Versión del CFDI" valor={d.version} />}
                    {/* L5: retención de cinco años (la base bloquea el borrado antes de esta fecha). */}
                    <Dato
                      etiqueta="Conservar hasta"
                      ayuda={
                        <Ayuda titulo="Conservar hasta">
                          La ley pide conservar la contabilidad cinco años después de la declaración anual. Hasta esa
                          fecha la factura no se puede borrar del repositorio.
                        </Ayuda>
                      }
                      valor={textoRetencionDeCfdi(d.fecha) ?? "—"}
                    />
                  </Grupo>

                  <Grupo titulo="Importes">
                    <Dato etiqueta="Moneda" valor={describir(MONEDA, d.moneda)} />
                    <Dato etiqueta="Subtotal" valor={dinero(d.subtotal, d.moneda)} mono />
                    {d.descuento && Number(d.descuento) > 0 && (
                      <Dato etiqueta="Descuento" valor={`− ${dinero(d.descuento, d.moneda)}`} mono />
                    )}
                    {d.traslados.map((t) => (
                      <Dato key={`t-${t.impuesto}`} etiqueta={`${t.impuesto} trasladado`} valor={dinero(t.importe, d.moneda)} mono />
                    ))}
                    {d.retenciones.map((r) => (
                      <Dato key={`r-${r.impuesto}`} etiqueta={`${r.impuesto} retenido`} valor={`− ${dinero(r.importe, d.moneda)}`} mono />
                    ))}
                    {d.locales.map((l, i) => (
                      <Dato
                        key={`l-${i}`}
                        etiqueta={`${l.nombre} (${l.tipo} local)`}
                        valor={`${l.tipo === "retención" ? "− " : ""}${dinero(l.importe, d.moneda)}`}
                        mono
                      />
                    ))}
                    <Dato etiqueta="Total" valor={`${dinero(d.total, d.moneda)} ${d.moneda ?? ""}`} mono fuerte />
                    {/* L7: en otra moneda, el tipo de cambio del CFDI y el total en pesos a la fecha de la factura. */}
                    {otraMoneda &&
                      (d.tipoCambio ? (
                        <>
                          <Dato
                            etiqueta={`Tipo de cambio (pesos por 1 ${otraMoneda})`}
                            ayuda={<AyudaTermino termino="tipoCambio" />}
                            valor={textoTipoCambio(Number(d.tipoCambio))}
                            mono
                          />
                          <Dato
                            etiqueta="Total en pesos"
                            valor={`${dinero(String(aPesos(Number(d.total), otraMoneda, Number(d.tipoCambio))), "MXN")} MXN`}
                            mono
                            fuerte
                          />
                        </>
                      ) : (
                        <Dato
                          etiqueta="Tipo de cambio"
                          ayuda={<AyudaTermino termino="tipoCambio" />}
                          valor="El archivo no lo trae: se captura en la revisión de la factura"
                        />
                      ))}
                  </Grupo>

                  <Grupo titulo="Emisor (quien factura)">
                    <Dato etiqueta="RFC" ayuda={<AyudaTermino termino="rfc" />} valor={d.emisor.rfc ?? "—"} mono />
                    <Dato etiqueta="Nombre" valor={d.emisor.nombre ?? "—"} />
                    <Dato
                      etiqueta="Régimen fiscal"
                      ayuda={<AyudaTermino termino="regimenFiscal" />}
                      valor={describir(catalogos?.regimen ?? {}, d.emisor.regimen)}
                    />
                  </Grupo>

                  <Grupo titulo="Receptor (a quien se factura)">
                    <Dato etiqueta="RFC" valor={d.receptor.rfc ?? "—"} mono />
                    <Dato etiqueta="Nombre" valor={d.receptor.nombre ?? "—"} />
                    <Dato
                      etiqueta="Uso del CFDI"
                      ayuda={<AyudaTermino termino="usoCfdi" />}
                      valor={describir(catalogos?.uso ?? {}, d.receptor.uso)}
                    />
                    <Dato etiqueta="Código postal fiscal" valor={d.receptor.codigoPostal ?? "—"} />
                    <Dato etiqueta="Régimen fiscal" valor={describir(catalogos?.regimen ?? {}, d.receptor.regimen)} />
                  </Grupo>

                  <Grupo titulo="Timbre fiscal">
                    <Dato
                      etiqueta="Timbre"
                      valor={d.timbrado ? <Insignia tono="exito">Timbrado</Insignia> : <Insignia tono="aviso">Sin timbre</Insignia>}
                    />
                    <Dato
                      etiqueta="Folio fiscal (UUID)"
                      ayuda={<AyudaTermino termino="uuid" />}
                      valor={d.uuid ? <span className="font-mono text-small break-all">{d.uuid}</span> : "—"}
                    />
                    <Dato etiqueta="Fecha de timbrado" valor={fechaCfdi(d.fechaTimbrado)} />
                  </Grupo>
                </div>
              </Tarjeta>

              <Tarjeta
                titulo={d.conceptos.length === 1 ? "Concepto (1)" : `Conceptos (${d.conceptos.length})`}
                descripcion="Lo que se vendió en la factura, con su clave del SAT y sus impuestos."
                acciones={<AyudaTermino termino="claveSat" etiqueta="¿Qué es la clave?" alinear="derecha" />}
                relleno={false}
              >
                {d.conceptos.length === 0 ? (
                  <EstadoVacio compacto titulo="No se leyeron conceptos" descripcion="El archivo original muestra lo facturado." />
                ) : (
                  <ul className="m-0 flex list-none flex-col p-0">
                    {d.conceptos.map((k, i) => (
                      <li key={i} className="flex flex-col gap-1 border-t border-border-row px-5 py-3 first:border-t-0">
                        <div className="flex items-start justify-between gap-4">
                          <span className="min-w-0 text-body font-semibold break-words">{k.descripcion ?? "Sin descripción"}</span>
                          <span className="shrink-0 font-mono text-sm tabular-nums">
                            {esPendiente(k.importe) ? "sin leer" : dinero(k.importe, d.moneda)}
                          </span>
                        </div>
                        <span className="text-small text-text-muted">
                          {esPendiente(k.valorUnitario) || k.valorUnitario === null
                            ? `Cantidad ${k.cantidad ?? "sin leer"} · precio unitario sin leer`
                            : `${k.cantidad ?? "?"} × ${dinero(k.valorUnitario, d.moneda)}`}
                          {" · Clave "}
                          <span className="font-mono">{k.clave ?? "—"}</span>
                          {" · Unidad "}
                          {k.claveUnidad ?? (esPendiente(k.unidad) || !k.unidad ? "sin leer" : k.unidad)}
                          {k.claveUnidad && k.unidad && !esPendiente(k.unidad) ? ` (${k.unidad})` : ""}
                        </span>
                        {k.impuestos.length > 0 && (
                          <span className="text-small text-text-muted">
                            {k.impuestos
                              .map((im) => {
                                const tasa = im.tasa ? ` ${+(Number(im.tasa) * 100).toFixed(4)} %` : "";
                                return `${im.impuesto} ${im.tipo}${tasa}: ${dinero(im.importe, d.moneda)}`;
                              })
                              .join(" · ")}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </Tarjeta>
            </>
          )}

          {sat && (
            <Tarjeta
              titulo="Estado ante el SAT"
              descripcion="Última respuesta del SAT sobre esta factura."
              acciones={<AyudaTermino termino="estadoSat" etiqueta="¿Qué significa?" alinear="derecha" />}
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <InsigniaEstado tipo="sat" estado={sat.estado} />
                <span className="text-sm text-text-muted">
                  {sat.consultadoEn ? `Última consulta: ${fechaHoraMx(sat.consultadoEn)}` : "Todavía no se consulta."}
                </span>
              </div>
              {puedeDecidir ? (
                <>
                  <BotonSat archivoId={archivo.id} />
                  {archivo.tipo === "xml" && <BotonActualizarXml archivoId={archivo.id} />}
                </>
              ) : (
                <p className="m-0 text-sm text-text-muted">Consultar de nuevo al SAT lo hacen el administrador o el contador.</p>
              )}
            </Tarjeta>
          )}

          {relaciones.length > 0 && (
            <Tarjeta
              titulo="CFDI relacionados"
              descripcion="Comprobantes mencionados por esta factura, como la que corrige una nota de crédito."
              acciones={<AyudaTermino termino="notaCredito" etiqueta="¿Qué es una nota de crédito?" alinear="derecha" />}
              relleno={false}
            >
              <Tabla etiqueta="CFDI relacionados con esta factura" minAncho={520}>
                <thead>
                  <tr>
                    <Th>Relación</Th>
                    <Th>Folio fiscal (UUID)</Th>
                    <Th>¿Está en el repositorio?</Th>
                  </tr>
                </thead>
                <tbody>
                  {relaciones.map((r) => {
                    const destino = r.factura_relacionada_id ? vinculos?.archivoDeFactura[r.factura_relacionada_id] : undefined;
                    return (
                      <Fila key={`${r.tipo_relacion}-${r.uuid_relacionado}`} interactiva={false}>
                        <Td>{TIPO_RELACION[r.tipo_relacion] ?? `Tipo ${r.tipo_relacion}`}</Td>
                        <Td mono className="text-small break-all">{r.uuid_relacionado}</Td>
                        <Td>
                          {destino ? (
                            <BotonEnlace href={rutaArchivo(destino)} variante="sutil" tamano="sm">
                              Abrir el archivo
                            </BotonEnlace>
                          ) : r.factura_relacionada_id ? (
                            <Insignia tono="exito">Sí está</Insignia>
                          ) : (
                            <Insignia tono="aviso">Aún no está</Insignia>
                          )}
                        </Td>
                      </Fila>
                    );
                  })}
                </tbody>
              </Tabla>
            </Tarjeta>
          )}

          {vinculos && vinculos.relacionadaPor.length > 0 && (
            <Tarjeta
              titulo="Facturas que relacionan a esta"
              descripcion="Comprobantes del repositorio que mencionan esta factura: notas de crédito, sustituciones o pagos."
              relleno={false}
            >
              <Tabla etiqueta="Facturas que relacionan a esta" minAncho={520}>
                <thead>
                  <tr>
                    <Th>Relación</Th>
                    <Th>Folio fiscal (UUID)</Th>
                    <ThAcciones />
                  </tr>
                </thead>
                <tbody>
                  {vinculos.relacionadaPor.map((r) => (
                    <Fila key={`${r.tipo_relacion}-${r.uuid}`} interactiva={false}>
                      <Td>{TIPO_RELACION[r.tipo_relacion] ?? `Tipo ${r.tipo_relacion}`}</Td>
                      <Td mono className="text-small break-all">{r.uuid}</Td>
                      <Td>
                        <BotonEnlace href={rutaArchivo(r.archivoId)} variante="sutil" tamano="sm">
                          Abrir el archivo
                        </BotonEnlace>
                      </Td>
                    </Fila>
                  ))}
                </tbody>
              </Tabla>
            </Tarjeta>
          )}

          {vinculos && (vinculos.reemplazadoPor || vinculos.documentos.length > 0) && (
            <Tarjeta
              titulo="Documentos vinculados"
              descripcion="Otros archivos de la misma factura: su XML o su PDF."
              relleno={false}
            >
              <ul className="m-0 flex list-none flex-col p-0">
                {vinculos.reemplazadoPor && (
                  <li className="border-t border-border-row first:border-t-0">
                    <TarjetaArchivo
                      nombre={vinculos.reemplazadoPor.nombre}
                      tipo={vinculos.reemplazadoPor.tipo}
                      href={rutaArchivo(vinculos.reemplazadoPor.id)}
                      detalle="XML de la misma factura. Su lectura reemplazó a la de este documento: los datos que valen son los del XML."
                    />
                  </li>
                )}
                {vinculos.documentos.map((doc) => (
                  <li key={doc.id} className="border-t border-border-row first:border-t-0">
                    <TarjetaArchivo
                      nombre={doc.nombre}
                      tipo={doc.tipo}
                      href={rutaArchivo(doc.id)}
                      detalle="Documento de esta factura, leído antes de que llegara este archivo."
                    />
                  </li>
                ))}
              </ul>
            </Tarjeta>
          )}

          <Tarjeta
            titulo="Historial"
            descripcion={
              conLectura
                ? "Lo que ha pasado con este archivo, del más antiguo al más reciente: su lectura, las correcciones y la confirmación."
                : "Lo que ha pasado con este archivo desde que se recibió, del más antiguo al más reciente."
            }
          >
            {eventos.length === 0 ? (
              <EstadoVacio compacto titulo="Aún no hay movimientos registrados" descripcion="Aquí aparecerá cada cambio de estado del archivo." />
            ) : (
              <ol className="m-0 flex list-none flex-col p-0">
                {eventos.map((e, i) => (
                  <li key={i} className="relative flex gap-3 pb-5 last:pb-0">
                    {i < eventos.length - 1 && (
                      <span aria-hidden="true" className="absolute top-4 bottom-0 left-[5px] w-px bg-border-strong" />
                    )}
                    <span
                      aria-hidden="true"
                      className={`relative mt-1 h-[11px] w-[11px] shrink-0 rounded-full border-2 border-accent ${
                        i === eventos.length - 1 ? "bg-accent" : "bg-surface"
                      }`}
                    />
                    <div className="flex min-w-0 flex-col items-start gap-1">
                      <time dateTime={e.en} className="text-small text-text-muted">{fechaHoraMx(e.en)}</time>
                      {e.contenido}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Tarjeta>
        </div>
      </div>

      <SiguientePaso texto={paso.texto} detalle={paso.detalle} href={paso.href} etiqueta={paso.etiqueta} listo={paso.listo} />
    </AppShell>
  );
}
