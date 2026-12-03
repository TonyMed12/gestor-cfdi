import type { DetalleCfdi } from "@/lib/cfdi";
import type { Factura } from "@/lib/types";
import { aPesos, faltaTipoCambio, textoTipoCambio } from "@/lib/tipo-cambio";
import { IconoAlerta, IconoCheckCirculo, IconoErrorCirculo, IconoReloj } from "@/components/Iconos";

// Vista de factura: una hoja «tipo papel» armada con los datos leídos (no es el archivo original; para ese
// está VistaPreviaArchivo). Sirve para que la persona reconozca la factura de un vistazo: quién, a quién,
// cuánto, qué conceptos y cómo está ante el SAT (sello).
//
// Recibe datos ya neutros (DatosVistaFactura). Hay dos adaptadores:
//   datosDeFactura(factura)          → desde el tipo Factura (bandeja, revisión)
//   datosDeDetalle(detalle, estado)  → desde detalleCfdi / detallePdfArchivo (detalle del archivo)

type Importe = string | number | null | undefined;

export type DatosVistaFactura = {
  tipo?: string | null; // I, E, P, T, N
  // Para el cliente del despacho. Con este dato se rotula primero qué es para él y el tipo del CFDI queda aparte.
  relacion?: "recibida" | "emitida" | null;
  serie?: string | null;
  folio?: string | null;
  uuid: string | null;
  fecha: string | null; // ISO
  emisor: { nombre: string | null; rfc: string | null; regimen?: string | null };
  receptor: { nombre: string | null; rfc: string | null; uso?: string | null };
  moneda: string | null;
  metodoPago?: string | null; // PUE o PPD
  formaPago?: string | null;
  conceptos: {
    clave: string | null;
    descripcion: string | null;
    cantidad?: Importe;
    importe: Importe;
    categoria?: string | null; // se muestra bajo la descripción si llega
  }[];
  subtotal: Importe;
  descuento?: Importe;
  impuestos: { etiqueta: string; importe: Importe; resta?: boolean }[]; // resta = retención
  total: Importe;
  estadoSat?: string | null; // vigente | cancelada | no_encontrada; null o sin valor = sin consultar
  fuente?: "xml" | "pdf"; // «pdf» avisa que los datos pueden tener errores de lectura
  // Opcionales (revisión). Tipo de cambio de una factura en otra moneda: pesos por unidad; null = falta.
  // Si no se envía (undefined), la hoja no habla del tipo de cambio.
  tipoCambio?: number | null;
  tipoCambioOrigen?: "xml" | "manual" | null; // leído del CFDI o capturado a mano
  // Pagos de una factura PPD: cuántos complementos de pago tiene y cuánto suman. parcialidades = 0: aún sin complemento.
  pagos?: { parcialidades: number; pagado: number | null; saldoInsoluto: number | null } | null;
};

const TIPOS: Record<string, string> = { I: "Ingreso", E: "Egreso", T: "Traslado", P: "Pago", N: "Nómina" };

// Qué es la factura para el cliente. El tipo del CFDI lo pone quien factura: un «Ingreso» del proveedor es un gasto aquí.
function paraElCliente(tipo: string | null | undefined, relacion: "recibida" | "emitida") {
  const recibida = relacion === "recibida";
  if (tipo === "I") return recibida ? "Gasto del cliente" : "Ingreso del cliente";
  if (tipo === "E") return recibida ? "Nota de crédito recibida" : "Nota de crédito emitida";
  return recibida ? "Recibida por el cliente" : "Emitida por el cliente";
}

const SELLOS: Record<string, { texto: string; clases: string }> = {
  vigente: { texto: "Vigente", clases: "border-success text-success-text" },
  cancelada: { texto: "Cancelada", clases: "border-danger text-danger-text" },
  no_encontrada: { texto: "No encontrada", clases: "border-warn text-warn-text" },
  sin_consultar: { texto: "Sin consultar", clases: "border-border-strong text-text-muted" },
};

// Los datos leídos de un PDF pueden traer texto («PENDIENTE…») en lugar de un número: se muestra tal cual.
function importe(valor: Importe, moneda: string | null) {
  if (valor === null || valor === undefined || valor === "") return "—";
  const n = Number(valor);
  if (Number.isNaN(n)) return String(valor);
  try {
    return n.toLocaleString("es-MX", { style: "currency", currency: moneda && moneda.length === 3 ? moneda : "MXN" });
  } catch {
    return n.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
}

function fechaLarga(iso: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Mexico_City" });
}

function Sello({ estado, chico = false }: { estado: string | null | undefined; chico?: boolean }) {
  const clave = estado && SELLOS[estado] ? estado : "sin_consultar";
  const s = SELLOS[clave];
  const tam = chico ? 12 : 16;
  const icono =
    clave === "vigente" ? <IconoCheckCirculo size={tam} />
    : clave === "cancelada" ? <IconoErrorCirculo size={tam} />
    : clave === "no_encontrada" ? <IconoAlerta size={tam} />
    : <IconoReloj size={tam} />;
  return (
    <span
      className={`inline-flex -rotate-3 items-center gap-1 rounded border-2 bg-paper font-mono font-medium tracking-wider uppercase ${s.clases} ${
        chico ? "px-1.5 py-0.5 text-[10px]" : "px-2.5 py-1 text-small"
      }`}
    >
      {icono}
      <span>
        <span className="sr-only">Estado ante el SAT: </span>
        {s.texto}
      </span>
    </span>
  );
}

function Parte({ rol, nombre, rfc, extra }: { rol: string; nombre: string | null; rfc: string | null; extra?: string | null }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-micro font-semibold tracking-wider text-text-muted uppercase">{rol}</span>
      <span className="text-body font-semibold break-words">{nombre || "Sin nombre"}</span>
      <span className="font-mono text-small text-text-muted">{rfc || "RFC sin leer"}</span>
      {extra && <span className="text-small text-text-muted">{extra}</span>}
    </div>
  );
}

export function VistaFactura({
  factura,
  tamano = "completa",
  maxConceptos,
}: {
  factura: DatosVistaFactura;
  tamano?: "completa" | "miniatura";
  maxConceptos?: number; // en «completa»: cuántos conceptos mostrar antes de «y N más» (por defecto, todos)
}) {
  const f = factura;
  const tipo = f.tipo ? (TIPOS[f.tipo] ?? f.tipo) : "Factura";
  const folio = [f.serie, f.folio].filter(Boolean).join("-");
  const rotulo = f.relacion ? paraElCliente(f.tipo, f.relacion) : null;

  if (tamano === "miniatura") {
    return (
      <figure
        aria-label={`Factura de ${f.emisor.nombre ?? "emisor sin nombre"} por ${importe(f.total, f.moneda)}`}
        className="relative m-0 flex h-[188px] w-[148px] shrink-0 flex-col gap-1.5 overflow-hidden rounded-paper border border-border bg-paper p-2.5 shadow-paper"
      >
        <span className="text-[9px] font-semibold tracking-wider text-text-muted uppercase">{rotulo ?? `CFDI · ${tipo}`}</span>
        <span className="line-clamp-2 text-[11px] leading-tight font-semibold">{f.emisor.nombre || "Sin nombre"}</span>
        <span className="truncate font-mono text-[9px] text-text-muted">{f.emisor.rfc ?? ""}</span>
        {/* Renglones que sugieren los conceptos, sin texto ilegible. */}
        <span aria-hidden="true" className="mt-1 flex flex-col gap-1">
          {Array.from({ length: Math.min(Math.max(f.conceptos.length, 1), 4) }, (_, i) => (
            <span key={i} className="flex justify-between gap-2">
              <span className={`h-1 rounded bg-neutral-soft ${i % 2 ? "w-3/5" : "w-4/5"}`} />
              <span className="h-1 w-5 rounded bg-neutral-border" />
            </span>
          ))}
        </span>
        <span className="mt-auto flex flex-col border-t border-dashed border-border-strong pt-1">
          <span className="text-[9px] text-text-muted">{fechaLarga(f.fecha)}</span>
          <span className="font-mono text-[12px] font-medium tabular-nums">{importe(f.total, f.moneda)}</span>
        </span>
        <span className="absolute top-12 right-1.5">
          <Sello estado={f.estadoSat} chico />
        </span>
      </figure>
    );
  }

  const visibles = maxConceptos ? f.conceptos.slice(0, maxConceptos) : f.conceptos;
  const ocultos = f.conceptos.length - visibles.length;
  // Tipo de cambio: solo si la factura está en otra moneda y quien llama lo envió (aunque sea null = falta).
  const conTipoCambio = Boolean(f.moneda) && f.moneda !== "MXN" && f.moneda !== "XXX" && f.tipoCambio !== undefined;
  const sinTipoCambio = conTipoCambio && faltaTipoCambio(f.moneda as string, f.tipoCambio);
  const totalEnPesos =
    conTipoCambio && !sinTipoCambio && !Number.isNaN(Number(f.total))
      ? aPesos(Number(f.total), f.moneda as string, f.tipoCambio)
      : null;
  const monedaPagos = f.moneda === "XXX" ? "MXN" : f.moneda;

  return (
    <article
      aria-label={`Factura ${folio || f.uuid || ""}`.trim()}
      className="flex w-full max-w-[760px] flex-col gap-5 rounded-paper border border-border bg-paper p-5 shadow-paper sm:p-8"
    >
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-text pb-4">
        <div className="flex flex-col gap-0.5">
          <span className="text-micro font-semibold tracking-wider text-text-muted uppercase">
            {rotulo ?? `CFDI · ${tipo}`}
            {f.fuente === "pdf" && " · leído de PDF"}
          </span>
          {rotulo && (
            <span className="text-small text-text-muted">
              Tipo de comprobante: {tipo}
              {f.relacion === "recibida" && " (del emisor)"}
            </span>
          )}
          <span className="text-title font-bold">{folio ? `Factura ${folio}` : "Factura"}</span>
          <span className="text-sm text-text-muted">{fechaLarga(f.fecha)}</span>
        </div>
        <Sello estado={f.estadoSat} />
      </header>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Parte rol="Emisor (quien factura)" nombre={f.emisor.nombre} rfc={f.emisor.rfc} extra={f.emisor.regimen ? `Régimen ${f.emisor.regimen}` : null} />
        <Parte rol="Receptor (a quien se factura)" nombre={f.receptor.nombre} rfc={f.receptor.rfc} extra={f.receptor.uso ? `Uso ${f.receptor.uso}` : null} />
      </div>

      <div className="flex flex-col gap-0.5">
        <span className="text-micro font-semibold tracking-wider text-text-muted uppercase">Folio fiscal (UUID)</span>
        <span className="font-mono text-small break-all">{f.uuid || "Sin folio fiscal: no está timbrada o no se pudo leer"}</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] border-collapse text-sm">
          <caption className="sr-only">Conceptos de la factura</caption>
          <thead>
            <tr className="border-y border-border-strong text-left text-micro tracking-wider text-text-muted uppercase">
              <th scope="col" className="py-2 pr-3 font-semibold">Clave</th>
              <th scope="col" className="py-2 pr-3 font-semibold">Concepto</th>
              <th scope="col" className="py-2 pr-3 text-right font-semibold">Cant.</th>
              <th scope="col" className="py-2 text-right font-semibold">Importe</th>
            </tr>
          </thead>
          <tbody>
            {visibles.map((c, i) => (
              <tr key={i} className="border-b border-border align-top">
                <td className="py-2 pr-3 font-mono text-small text-text-muted">{c.clave ?? "—"}</td>
                <td className="py-2 pr-3">
                  <span className="block break-words">{c.descripcion ?? "—"}</span>
                  {c.categoria && <span className="block text-small text-text-muted">Categoría: {c.categoria}</span>}
                </td>
                <td className="py-2 pr-3 text-right font-mono text-small tabular-nums">{c.cantidad ?? "—"}</td>
                <td className="py-2 text-right font-mono tabular-nums">{importe(c.importe, f.moneda)}</td>
              </tr>
            ))}
            {f.conceptos.length === 0 && (
              <tr>
                <td colSpan={4} className="py-3 text-center text-text-muted">No se leyeron conceptos.</td>
              </tr>
            )}
            {ocultos > 0 && (
              <tr>
                <td colSpan={4} className="py-2 text-small text-text-muted">
                  y {ocultos === 1 ? "1 concepto más" : `${ocultos} conceptos más`}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-5">
        <dl className="m-0 flex flex-col gap-0.5 text-small text-text-muted">
          {f.metodoPago && (
            <div className="flex gap-1.5">
              <dt>Método de pago:</dt>
              <dd className="m-0 font-mono text-text">{f.metodoPago}</dd>
            </div>
          )}
          {f.formaPago && (
            <div className="flex gap-1.5">
              <dt>Forma de pago:</dt>
              <dd className="m-0 font-mono text-text">{f.formaPago}</dd>
            </div>
          )}
          <div className="flex gap-1.5">
            <dt>Moneda:</dt>
            <dd className="m-0 font-mono text-text">{f.moneda ?? "—"}</dd>
          </div>
          {conTipoCambio && (
            <div className="flex flex-wrap gap-1.5">
              <dt>Tipo de cambio:</dt>
              {sinTipoCambio ? (
                <dd className="m-0 font-semibold text-warn-text">falta capturarlo</dd>
              ) : (
                <dd className="m-0 text-text">
                  <span className="font-mono">{textoTipoCambio(f.tipoCambio as number)}</span>
                  {f.tipoCambioOrigen && (
                    <span className="text-text-muted">
                      {" "}
                      ({f.tipoCambioOrigen === "manual" ? "capturado a mano" : "del CFDI"})
                    </span>
                  )}
                </dd>
              )}
            </div>
          )}
          {f.pagos && (
            <div className="flex flex-wrap gap-1.5">
              <dt>Pagos recibidos:</dt>
              {f.pagos.parcialidades === 0 ? (
                <dd className="m-0 font-semibold text-warn-text">sin complemento de pago</dd>
              ) : (
                <dd className="m-0 text-text">
                  {f.pagos.parcialidades === 1 ? "1 complemento" : `${f.pagos.parcialidades} complementos`}
                  {f.pagos.pagado !== null && (
                    <>
                      {" · pagado "}
                      <span className="font-mono tabular-nums">{importe(f.pagos.pagado, monedaPagos)}</span>
                    </>
                  )}
                  {f.pagos.saldoInsoluto !== null && (
                    <>
                      {" · saldo "}
                      <span className="font-mono tabular-nums">{importe(f.pagos.saldoInsoluto, monedaPagos)}</span>
                    </>
                  )}
                </dd>
              )}
            </div>
          )}
        </dl>
        <dl className="m-0 ml-auto flex min-w-[240px] flex-col gap-1 text-sm">
          <div className="flex justify-between gap-6">
            <dt className="text-text-muted">Subtotal</dt>
            <dd className="m-0 font-mono tabular-nums">{importe(f.subtotal, f.moneda)}</dd>
          </div>
          {f.descuento !== null && f.descuento !== undefined && Number(f.descuento) !== 0 && (
            <div className="flex justify-between gap-6">
              <dt className="text-text-muted">Descuento</dt>
              <dd className="m-0 font-mono tabular-nums">− {importe(f.descuento, f.moneda)}</dd>
            </div>
          )}
          {f.impuestos.map((t, i) => (
            <div key={i} className="flex justify-between gap-6">
              <dt className="text-text-muted">{t.etiqueta}</dt>
              <dd className="m-0 font-mono tabular-nums">
                {t.resta ? "− " : ""}
                {importe(t.importe, f.moneda)}
              </dd>
            </div>
          ))}
          <div className="mt-1 flex justify-between gap-6 border-t-2 border-text pt-2 text-body font-bold">
            <dt>Total</dt>
            <dd className="m-0 font-mono tabular-nums">{importe(f.total, f.moneda)}</dd>
          </div>
          {totalEnPesos !== null && (
            <div className="flex justify-between gap-6 text-small text-text-muted">
              <dt>Equivale en pesos a</dt>
              <dd className="m-0 font-mono tabular-nums">{importe(totalEnPesos, "MXN")}</dd>
            </div>
          )}
        </dl>
      </div>

      <p className="m-0 border-t border-dashed border-border-strong pt-3 text-micro text-text-muted">
        Vista armada con los datos leídos{f.fuente === "pdf" ? " de un PDF: pueden tener errores de lectura" : " del XML"}. No
        sustituye al archivo original.
      </p>
    </article>
  );
}

// --- Adaptadores ---

const porcentaje = (tasa: number) => `${Math.round(tasa * 10000) / 100}%`;

// Desde el tipo Factura (lo que usan la bandeja y la pantalla de revisión).
export function datosDeFactura(f: Factura): DatosVistaFactura {
  // Suma los impuestos de todos los conceptos por tipo, impuesto y tasa.
  const sumas = new Map<string, { etiqueta: string; importe: number; resta: boolean }>();
  for (const c of f.conceptos) {
    for (const t of c.impuestos) {
      const resta = t.tipo === "retenido";
      const etiqueta = `${resta ? "Retención de " : ""}${t.impuesto} ${porcentaje(t.tasa)}`;
      const previa = sumas.get(etiqueta);
      if (previa) previa.importe += t.importe;
      else sumas.set(etiqueta, { etiqueta, importe: t.importe, resta });
    }
  }
  return {
    tipo: f.tipoComprobante,
    relacion: f.relacion,
    uuid: f.uuidFiscal,
    fecha: f.fechaEmision,
    emisor: { nombre: f.emisorNombre, rfc: f.emisorRfc },
    receptor: { nombre: f.receptorNombre, rfc: f.receptorRfc, uso: f.usoCfdi },
    moneda: f.moneda,
    metodoPago: f.metodoPago,
    formaPago: f.formaPago,
    conceptos: f.conceptos.map((c) => ({
      clave: c.claveProdServ,
      descripcion: c.descripcion,
      cantidad: c.cantidad,
      importe: c.importe,
      categoria: c.categoria ?? null,
    })),
    subtotal: f.subtotal,
    impuestos: [...sumas.values()],
    total: f.total,
    estadoSat: f.estadoSat,
    fuente: f.fuente,
    tipoCambio: f.tipoCambio ?? null,
    tipoCambioOrigen: f.tipoCambioOrigen ?? null,
    pagos: f.pagos
      ? { parcialidades: f.pagos.parcialidades, pagado: f.pagos.pagado, saldoInsoluto: f.pagos.saldoInsoluto }
      : null,
  };
}

// Desde detalleCfdi(xml) o detallePdfArchivo(...) (pantalla de detalle del archivo).
export function datosDeDetalle(
  d: DetalleCfdi,
  opciones: { estadoSat?: string | null; fuente?: "xml" | "pdf"; relacion?: "recibida" | "emitida" | null } = {},
): DatosVistaFactura {
  return {
    tipo: d.tipo,
    relacion: opciones.relacion,
    serie: d.serie,
    folio: d.folio,
    uuid: d.uuid,
    fecha: d.fecha,
    emisor: { nombre: d.emisor.nombre, rfc: d.emisor.rfc, regimen: d.emisor.regimen },
    receptor: { nombre: d.receptor.nombre, rfc: d.receptor.rfc, uso: d.receptor.uso },
    moneda: d.moneda,
    metodoPago: d.metodoPago,
    formaPago: d.formaPago,
    conceptos: d.conceptos.map((c) => ({
      clave: c.clave,
      descripcion: c.descripcion,
      cantidad: c.cantidad,
      importe: c.importe,
    })),
    subtotal: d.subtotal,
    descuento: d.descuento,
    impuestos: [
      ...d.traslados.map((t) => ({ etiqueta: t.impuesto, importe: t.importe })),
      ...d.locales.filter((l) => l.tipo === "traslado").map((l) => ({ etiqueta: l.nombre, importe: l.importe })),
      ...d.retenciones.map((t) => ({ etiqueta: `Retención de ${t.impuesto}`, importe: t.importe, resta: true })),
      ...d.locales.filter((l) => l.tipo === "retención").map((l) => ({ etiqueta: `Retención: ${l.nombre}`, importe: l.importe, resta: true })),
    ],
    total: d.total,
    estadoSat: opciones.estadoSat,
    fuente: opciones.fuente,
  };
}
