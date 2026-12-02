import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/Badge";
import { describir, ESTADO_SAT, FORMA_PAGO, METODO_PAGO, MONEDA, TIPO_COMPROBANTE } from "@/lib/catalogos-cfdi";
import { detalleCfdi } from "@/lib/cfdi";
import { aPesos, textoTipoCambio } from "@/lib/tipo-cambio";
import { detallePdfArchivo } from "@/lib/detalle-pdf";
import { getVinculosArchivo } from "@/lib/datos-vinculos";
import { NOMBRE_APP } from "@/lib/config";
import { textoRetencionDeCfdi } from "@/lib/retencion";
import {
  getArchivoParaVer, getCliente, getDescripcionesSat, getHistorialArchivo, getPerfil, getRelacionesArchivo,
} from "@/lib/datos";
import { VerArchivo } from "../../VerArchivo";
import { ReprocesarPdf } from "./ReprocesarPdf";
import { LecturaDocumento } from "./LecturaDocumento";
import { BotonSat } from "./BotonSat";
import { AvisosDeArchivo } from "@/app/revision/[facturaId]/AvisosFactura";

export const metadata = { title: `Detalle del CFDI · ${NOMBRE_APP}` };

const ESTADO_ARCHIVO: Record<string, string> = {
  recibido: "Recibido",
  leyendo: "Leyendo",
  por_revisar: "Por revisar",
  clasificado: "Clasificado",
  error: "Con error",
};

const TIPO_RELACION: Record<string, string> = {
  "01": "Nota de crédito",
  "02": "Nota de débito",
  "03": "Devolución",
  "04": "Sustitución de CFDI previo",
  "05": "Traslado",
  "06": "Factura de anticipo",
  "07": "Aplicación de anticipo",
};

function dinero(valor: string | null, moneda: string | null) {
  if (valor === null) return "—";
  if (valor.startsWith("PENDIENTE")) return valor;
  const n = Number(valor);
  try {
    return n.toLocaleString("es-MX", { style: "currency", currency: moneda?.length === 3 ? moneda : "MXN" });
  } catch {
    return n.toLocaleString("es-MX", { minimumFractionDigits: 2 });
  }
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1">
      <h3 className="m-0 mb-1 text-[11px] font-semibold tracking-[0.08em] text-text-muted uppercase">{titulo}</h3>
      {children}
    </section>
  );
}

function Fila({ etiqueta, valor, mono, fuerte }: { etiqueta: string; valor: ReactNode; mono?: boolean; fuerte?: boolean }) {
  const pendiente = typeof valor === "string" && valor.startsWith("PENDIENTE");
  return (
    <div className="flex justify-between gap-4 py-1 text-[14px]">
      <dt className={`shrink-0 ${fuerte ? "font-semibold" : "text-text-muted"}`}>{etiqueta}</dt>
      <dd className={`m-0 text-right ${mono ? "font-mono text-[13px]" : ""} ${fuerte ? "font-bold text-accent-soft-text" : ""} ${pendiente ? "font-semibold text-warn-soft-text" : ""}`}>{valor}</dd>
    </div>
  );
}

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
  const puedeConsultar = perfil?.rol === "administrador" || perfil?.rol === "contador";
  const estadoSat = sat?.estado ? ESTADO_SAT[sat.estado] : null;

  const detalle = esPdf
    ? await detallePdfArchivo(archivoId, archivo.ruta_original, archivo.tipo)
    : xml === null ? { error: "No se pudo abrir el archivo guardado" } : detalleCfdi(xml);
  const d = "error" in detalle ? null : detalle;
  const catalogos = d && !esPdf
    ? await getDescripcionesSat([d.receptor.uso ?? ""], [d.emisor.regimen ?? "", d.receptor.regimen ?? ""])
    : null;
  const nombre = archivo.ruta_original.split("/").pop() ?? "";
  const [historial, relaciones] = await Promise.all([getHistorialArchivo(archivoId), getRelacionesArchivo(archivoId)]);
  // E2 y E8: facturas que relacionan a esta y documentos (PDF) vinculados. Si algo falla, la página sigue sin esas secciones.
  const vinculos = await getVinculosArchivo(archivoId).catch(() => null);
  const rutaArchivo = (id: string) => `/clientes/${cliente.id}/archivos/${id}`;

  return (
    <AppShell active="/clientes">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-text-muted">
            <Link href="/clientes">Clientes</Link> / <Link href={`/clientes/${cliente.id}`}>{cliente.razonSocial}</Link>
          </span>
          <h1 className="m-0 text-[22px] font-bold break-all">{nombre}</h1>
        </div>
        <div className="rounded-lg border border-accent px-3 py-1.5">
          <VerArchivo ruta={archivo.ruta_original} etiqueta={esImagen ? "Abrir imagen original" : esPdf ? "Abrir PDF original" : "Abrir XML original"} />
        </div>
      </header>

      {archivo.estado === "error" && archivo.motivo_error && (
        <div role="alert" className="rounded-xl border border-border bg-warn-soft px-5 py-3 text-[14px] text-warn-soft-text">
          <strong>Este archivo quedó con error:</strong> {archivo.motivo_error}
        </div>
      )}

      {/* F3 e I3: emisor en la lista 69-B y anomalías de la factura (solo avisos). */}
      <AvisosDeArchivo archivoId={archivo.id} />

      {/* E6 y E7: el documento original al lado de los campos leídos, con su confianza y su corrección. */}
      {esPdf && (
        <LecturaDocumento archivoId={archivo.id} ruta={archivo.ruta_original} tipo={esImagen ? "imagen" : "pdf"} rol={perfil?.rol} />
      )}

      {!d ? (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-border bg-surface px-5 py-6 text-[15px]">
          <span>No se puede mostrar el resumen: {"error" in detalle ? detalle.error : ""}.</span>
          {esPdf && archivo.estado === "recibido" && <ReprocesarPdf archivoId={archivo.id} />}
        </div>
      ) : (
        <article className="flex flex-col gap-6 rounded-2xl border border-border bg-surface p-6 md:p-8">
          {esPdf && (
            <div role="note" className="flex flex-col gap-2 rounded-xl border border-border bg-warn-soft px-4 py-3 text-[14px] text-warn-soft-text">
              <strong>Datos leídos del PDF.</strong>
              <span>Los campos marcados PENDIENTE no se pudieron leer o no son claros. Confirma los datos contra el XML cuando llegue.</span>
              {d.notas && d.notas.length > 0 && (
                <ul className="m-0 list-disc pl-5">
                  {d.notas.map((n) => <li key={n}>{n}</li>)}
                </ul>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2.5 border-b border-border pb-4">
            <h2 className="m-0 mr-1 text-lg font-semibold">Resumen del CFDI</h2>
            {d.version && <Badge variant="success">v{d.version}</Badge>}
            {d.tipo && <Badge>{describir(TIPO_COMPROBANTE, d.tipo)}</Badge>}
            <Badge variant={d.timbrado ? "success" : "warn"}>{d.timbrado ? "Timbrado" : "Sin timbre"}</Badge>
            {sat && (
              <Badge variant={estadoSat?.variante ?? "neutral"}>
                SAT: {estadoSat?.texto ?? "sin consultar"}
              </Badge>
            )}
          </div>

          <div className="grid grid-cols-1 gap-x-12 gap-y-6 md:grid-cols-2">
            <Seccion titulo="Datos generales">
              <dl className="m-0">
                <Fila etiqueta="Serie" valor={d.serie ?? "—"} />
                <Fila etiqueta="Folio" valor={d.folio ?? "—"} />
                <Fila etiqueta="Fecha" valor={d.fecha?.replace("T", " ") ?? "—"} />
                {/* L5: retención de cinco años (la base bloquea el borrado antes de esta fecha). */}
                <Fila etiqueta="Conservar hasta" valor={textoRetencionDeCfdi(d.fecha) ?? "—"} />
                <Fila etiqueta="Lugar de expedición" valor={d.lugarExpedicion ?? "—"} />
                <Fila etiqueta="Moneda" valor={describir(MONEDA, d.moneda)} />
                <Fila etiqueta="Método de pago" valor={describir(METODO_PAGO, d.metodoPago)} />
                <Fila etiqueta="Forma de pago" valor={describir(FORMA_PAGO, d.formaPago)} />
              </dl>
            </Seccion>

            <Seccion titulo="Montos">
              <dl className="m-0">
                <Fila etiqueta="Subtotal" valor={dinero(d.subtotal, d.moneda)} mono />
                {d.descuento && Number(d.descuento) > 0 && (
                  <Fila etiqueta="Descuento" valor={`-${dinero(d.descuento, d.moneda)}`} mono />
                )}
                {d.traslados.map((t) => (
                  <Fila key={`t-${t.impuesto}`} etiqueta={`${t.impuesto} trasladado`} valor={dinero(t.importe, d.moneda)} mono />
                ))}
                {d.retenciones.map((r) => (
                  <Fila key={`r-${r.impuesto}`} etiqueta={`${r.impuesto} retenido`} valor={`-${dinero(r.importe, d.moneda)}`} mono />
                ))}
                {d.locales.map((l, i) => (
                  <Fila
                    key={`l-${i}`}
                    etiqueta={`${l.nombre} (${l.tipo} local)`}
                    valor={`${l.tipo === "retención" ? "-" : ""}${dinero(l.importe, d.moneda)}`}
                    mono
                  />
                ))}
                <div className="mt-1 border-t border-border pt-1">
                  <Fila etiqueta="Total" valor={`${dinero(d.total, d.moneda)} ${d.moneda ?? ""}`} mono fuerte />
                  {/* L7: en otra moneda, el tipo de cambio del CFDI y el total en pesos a la fecha de la factura. */}
                  {d.moneda && d.moneda !== "MXN" && d.moneda !== "XXX" && d.total && (
                    d.tipoCambio ? (
                      <>
                        <Fila etiqueta={`Tipo de cambio (pesos por 1 ${d.moneda})`} valor={textoTipoCambio(Number(d.tipoCambio))} mono />
                        <Fila etiqueta="Total en pesos" valor={`${dinero(String(aPesos(Number(d.total), d.moneda, Number(d.tipoCambio))), "MXN")} MXN`} mono fuerte />
                      </>
                    ) : (
                      <Fila etiqueta="Tipo de cambio" valor="El archivo no lo trae: captúralo en la revisión de la factura" />
                    )
                  )}
                </div>
              </dl>
            </Seccion>

            <Seccion titulo="Emisor">
              <dl className="m-0">
                <Fila etiqueta="RFC" valor={d.emisor.rfc ?? "—"} mono />
                <Fila etiqueta="Nombre" valor={d.emisor.nombre ?? "—"} />
                <Fila etiqueta="Régimen fiscal" valor={describir(catalogos?.regimen ?? {}, d.emisor.regimen)} />
              </dl>
            </Seccion>

            <Seccion titulo="Receptor">
              <dl className="m-0">
                <Fila etiqueta="RFC" valor={d.receptor.rfc ?? "—"} mono />
                <Fila etiqueta="Nombre" valor={d.receptor.nombre ?? "—"} />
                <Fila etiqueta="Uso del CFDI" valor={describir(catalogos?.uso ?? {}, d.receptor.uso)} />
                <Fila etiqueta="C.P. fiscal" valor={d.receptor.codigoPostal ?? "—"} />
                <Fila etiqueta="Régimen fiscal" valor={describir(catalogos?.regimen ?? {}, d.receptor.regimen)} />
              </dl>
            </Seccion>
          </div>

          <div className="grid grid-cols-1 gap-x-12 gap-y-6 md:grid-cols-2">
            <Seccion titulo="Timbre fiscal digital">
              <dl className="m-0">
                <Fila etiqueta="UUID" valor={d.uuid ?? "—"} mono />
                <Fila etiqueta="Fecha de timbrado" valor={d.fechaTimbrado?.replace("T", " ") ?? "—"} mono />
              </dl>
            </Seccion>

            {sat && (
              <Seccion titulo="Estado ante el SAT">
                <dl className="m-0">
                  <Fila etiqueta="Estado" valor={estadoSat?.texto ?? "Sin consultar"} />
                  <Fila
                    etiqueta="Última consulta"
                    valor={
                      sat.consultadoEn
                        ? new Date(sat.consultadoEn).toLocaleString("es-MX", {
                            dateStyle: "medium",
                            timeStyle: "short",
                            timeZone: "America/Mexico_City",
                          })
                        : "—"
                    }
                  />
                </dl>
                {puedeConsultar && <BotonSat archivoId={archivo.id} />}
              </Seccion>
            )}
          </div>

          <Seccion titulo={`Conceptos (${d.conceptos.length})`}>
            <div className="flex flex-col gap-2.5">
              {d.conceptos.map((k, i) => (
                <div key={i} className="rounded-xl bg-bg px-4 py-3">
                  <div className="text-[15px] font-semibold">{k.descripcion ?? "Sin descripción"}</div>
                  <div className="text-[13px] text-text-muted">
                    {k.cantidad ?? "?"} × {dinero(k.valorUnitario, d.moneda)} = {dinero(k.importe, d.moneda)} · Clave:{" "}
                    {k.clave ?? "—"} · Unidad: {k.claveUnidad ?? "—"}
                    {k.unidad ? ` (${k.unidad})` : ""}
                  </div>
                  {k.impuestos.length > 0 && (
                    <div className="mt-1 text-[13px] text-text-muted">
                      {k.impuestos
                        .map((im) => {
                          const tasa = im.tasa ? ` ${+(Number(im.tasa) * 100).toFixed(4)} %` : "";
                          return `${im.impuesto} ${im.tipo}${tasa}: ${dinero(im.importe, d.moneda)}`;
                        })
                        .join(" · ")}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Seccion>
        </article>
      )}

      {relaciones.length > 0 && (
        <section className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-6">
          <h2 className="m-0 text-lg font-semibold">CFDI relacionados</h2>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[14px]">
            {relaciones.map((r) => (
              <li key={`${r.tipo_relacion}-${r.uuid_relacionado}`} className="flex flex-wrap justify-between gap-2">
                <span>{TIPO_RELACION[r.tipo_relacion] ?? `Tipo ${r.tipo_relacion}`}</span>
                <span className="font-mono text-[13px]">
                  {r.uuid_relacionado} ·{" "}
                  {r.factura_relacionada_id && vinculos?.archivoDeFactura[r.factura_relacionada_id]
                    ? <Link href={rutaArchivo(vinculos.archivoDeFactura[r.factura_relacionada_id])}>en el repositorio</Link>
                    : r.factura_relacionada_id ? "en el repositorio" : "no está en el repositorio"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {vinculos && vinculos.relacionadaPor.length > 0 && (
        <section className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-6">
          <h2 className="m-0 text-lg font-semibold">Facturas que relacionan a esta</h2>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[14px]">
            {vinculos.relacionadaPor.map((r) => (
              <li key={`${r.tipo_relacion}-${r.uuid}`} className="flex flex-wrap justify-between gap-2">
                <span>{TIPO_RELACION[r.tipo_relacion] ?? `Tipo ${r.tipo_relacion}`}</span>
                <Link href={rutaArchivo(r.archivoId)} className="font-mono text-[13px]">{r.uuid}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {vinculos && (vinculos.reemplazadoPor || vinculos.documentos.length > 0) && (
        <section className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-6">
          <h2 className="m-0 text-lg font-semibold">Documentos vinculados</h2>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[14px]">
            {vinculos.reemplazadoPor && (
              <li>
                La lectura de este PDF se reemplazó por la del XML de la misma factura:{" "}
                <Link href={rutaArchivo(vinculos.reemplazadoPor.id)}>{vinculos.reemplazadoPor.nombre}</Link>. Los datos que valen son los del XML.
              </li>
            )}
            {vinculos.documentos.map((doc) => (
              <li key={doc.id}>
                PDF de esta factura, leído antes de que llegara este archivo:{" "}
                <Link href={rutaArchivo(doc.id)}>{doc.nombre}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-6">
        <h2 className="m-0 text-lg font-semibold">Historial</h2>
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0 text-[14px]">
          {historial.map((h, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-2">
              <span>
                <strong>{ESTADO_ARCHIVO[h.estado] ?? h.estado}</strong>
                {h.motivo ? ` · ${h.motivo}` : ""}
              </span>
              <span className="text-text-muted">
                {new Date(h.ocurrido_en).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City" })}
              </span>
            </li>
          ))}
          {historial.length === 0 && <li className="text-text-muted">Sin movimientos registrados.</li>}
        </ol>
      </section>
    </AppShell>
  );
}
