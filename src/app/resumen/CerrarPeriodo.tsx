"use client";

import { useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { reconsultarPeriodo } from "@/app/clientes/[clienteId]/acciones";
import { IconoDescargar, IconoRecargar } from "@/components/Iconos";
import { Asistente } from "@/components/ui/Asistente";
import { Aviso } from "@/components/ui/Aviso";
import { AyudaTermino } from "@/components/ui/Ayuda";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import { CampoArea } from "@/components/ui/Campo";
import { AvisoAlEntrar, DialogoAviso } from "@/components/ui/DialogoAviso";
import { MOTIVO_MAXIMO, MOTIVO_MINIMO } from "@/lib/cierre";
import { DialogoConfirmacion } from "@/components/ui/Dialogo";
import { Insignia } from "@/components/ui/Insignia";
import { cerrarPeriodo } from "./acciones";

type Formato = "xlsx" | "csv" | "pdf";
const EXPORTACIONES: { formato: Formato; etiqueta: string; para: string }[] = [
  { formato: "xlsx", etiqueta: "Exportar a Excel", para: "Libro con el resumen y el detalle de cada factura, con formato." },
  { formato: "pdf", etiqueta: "Exportar a PDF", para: "El resumen listo para imprimir o enviar al cliente." },
  { formato: "csv", etiqueta: "Exportar a CSV", para: "Una fila por factura, para importar a otro programa." },
];

const cuantas = (n: number) => (n === 1 ? "1 factura" : `${n} facturas`);

// Renglón de la lista de comprobación de un paso: qué se revisa, cómo está y, si falta algo, cómo resolverlo.
function Renglon({ listo, titulo, detalle, accion }: { listo: boolean; titulo: string; detalle: ReactNode; accion?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border-row py-3 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2 text-body font-semibold">
          {titulo}
          <Insignia tono={listo ? "exito" : "aviso"}>{listo ? "Listo" : "Pendiente"}</Insignia>
        </span>
        <span className="text-sm text-text-muted">{detalle}</span>
      </div>
      {accion}
    </li>
  );
}

// Cierre del periodo (D4) como asistente de cuatro pasos: consultar al SAT → resolver pendientes → exportar → cerrar.
// Usa las mismas acciones de siempre: reconsultarPeriodo (C8) y cerrarPeriodo (D4); el servidor vuelve a validar todo.
// Si quedan facturas por revisar no deja pasar del paso 2 y lleva a la bandeja con el cliente y el periodo ya filtrados.
export function CerrarPeriodo({
  clienteId,
  cliente,
  mesAnio,
  nombreMes,
  estado,
  pendientes,
  porRevisar,
  porConfirmar,
  motivoNoCerrar,
  facturas,
  incluidas,
  fuera,
  cifras,
  satPendientes,
  horasSat,
}: {
  clienteId: string;
  cliente: string; // razón social, para el resumen del último paso
  mesAnio: string;
  nombreMes: string;
  estado: "abierto" | "cerrado";
  pendientes: number; // por revisar + por confirmar
  porRevisar: number;
  porConfirmar: number;
  motivoNoCerrar?: string;
  facturas: number; // todas las del periodo
  incluidas: number;
  fuera: number;
  cifras: { etiqueta: string; valor: string }[]; // totales ya con formato, para el resumen del último paso
  satPendientes: number; // facturas incluidas sin consulta al SAT reciente
  horasSat: number; // cuánto dura una consulta
}) {
  const router = useRouter();
  // Paso 1: resultado real de la consulta al SAT hecha en esta visita (no se guarda entre visitas).
  const [consultando, setConsultando] = useState(false);
  const [sat, setSat] = useState<{ ok: boolean; texto: string; nuevasCanceladas?: number; sinRespuesta?: number } | null>(null);
  const [motivoSinSat, setMotivoSinSat] = useState(""); // solo si el servicio del SAT no respondió
  const [avisoSat, setAvisoSat] = useState(false);
  // Paso 3: qué formatos se descargaron en esta visita.
  const [descargados, setDescargados] = useState<Formato[]>([]);
  // Paso 4: confirmación y cierre.
  const [confirmando, setConfirmando] = useState(false);
  const [cerrando, setCerrando] = useState(false);
  const [errorCierre, setErrorCierre] = useState("");
  const [recienCerrado, setRecienCerrado] = useState(false);
  // El asistente espera la respuesta del diálogo de confirmación para saber si terminó.
  const responder = useRef<((r: boolean) => void) | null>(null);

  // Un periodo que ya estaba cerrado al entrar no muestra el asistente; uno recién cerrado conserva el resumen final.
  if (estado === "cerrado" && !recienCerrado) return null;

  const urlExportar = (formato: Formato) =>
    `/resumen/exportar?cliente=${clienteId}&periodo=${mesAnio}${formato === "csv" ? "" : `&formato=${formato}`}`;

  // O-14: consulta reciente de todas las incluidas; la única excepción es que el SAT no responda.
  const satHecho = satPendientes === 0;
  const servicioCaido = !satHecho && Boolean(sat?.sinRespuesta);
  const conExcepcion = servicioCaido && motivoSinSat.trim().length >= MOTIVO_MINIMO;

  async function consultar() {
    setConsultando(true);
    setSat(null);
    let r: { ok: boolean; texto: string; nuevasCanceladas?: number; sinRespuesta?: number };
    try {
      r = await reconsultarPeriodo(clienteId, mesAnio);
    } catch {
      r = { ok: false, texto: "No se pudo consultar al SAT. Conviene revisar la conexión y volver a intentarlo." };
    }
    setConsultando(false);
    setSat(r);
    if (!r.ok) setAvisoSat(true);
    router.refresh();
  }

  function pedirConfirmacion() {
    setErrorCierre("");
    setConfirmando(true);
    return new Promise<boolean>((resolver) => {
      responder.current = resolver;
    });
  }

  async function cerrar() {
    setErrorCierre("");
    setCerrando(true);
    let r: { error?: string };
    try {
      r = await cerrarPeriodo(clienteId, mesAnio, conExcepcion ? motivoSinSat : undefined);
    } catch {
      r = { error: "No se pudo cerrar el periodo. Es necesario volver a intentarlo." };
    }
    setCerrando(false);
    if (r.error) return setErrorCierre(r.error);
    setRecienCerrado(true);
    setConfirmando(false);
    responder.current?.(true);
    responder.current = null;
    router.refresh();
  }

  function cancelarCierre() {
    setConfirmando(false);
    responder.current?.(false);
    responder.current = null;
  }

  const botonesExportar = (
    <ul className="m-0 flex list-none flex-col p-0">
      {EXPORTACIONES.map((e) => (
        <li
          key={e.formato}
          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border-row py-3 first:border-t-0 first:pt-0 last:pb-0"
        >
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="flex flex-wrap items-center gap-2 text-body font-semibold">
              {e.etiqueta.replace("Exportar a ", "")}
              {descargados.includes(e.formato) && <Insignia tono="exito">Descargado</Insignia>}
            </span>
            <span className="text-sm text-text-muted">{e.para}</span>
          </span>
          <BotonEnlace
            href={urlExportar(e.formato)}
            download
            variante="secundario"
            tamano="sm"
            icono={<IconoDescargar size={16} />}
            onClick={() => setDescargados((d) => (d.includes(e.formato) ? d : [...d, e.formato]))}
          >
            {e.etiqueta}
          </BotonEnlace>
        </li>
      ))}
    </ul>
  );

  return (
    <div id="cerrar-periodo" className="scroll-mt-6 rounded-card border-2 border-accent bg-accent-soft p-3 shadow-card sm:p-4">
      <p className="m-0 mb-2 text-sm font-semibold text-accent-soft-text">
        Último paso del periodo: con el cierre el resumen queda fijo y ya no se puede reabrir.
      </p>
      <Asistente
        titulo={`Cerrar el periodo de ${nombreMes}`}
        textoTerminar="Cerrar el periodo"
        alTerminar={pedirConfirmacion}
        resumen={
          <>
            <Aviso
              tono="exito"
              resultado
              titulo={<span className="first-letter:uppercase">{nombreMes} quedó cerrado</span>}
              accion={
                <>
                  <BotonEnlace href={`/clientes/${clienteId}/periodos`} tamano="sm">
                    Ver los periodos del cliente
                  </BotonEnlace>
                  <BotonEnlace href="/resumen" variante="secundario" tamano="sm">
                    Ver el resumen de otro cliente
                  </BotonEnlace>
                </>
              }
            >
              <p className="m-0">
                El resumen de {cliente} quedó fijo con {cuantas(incluidas)} {incluidas === 1 ? "incluida" : "incluidas"}. El
                cierre quedó registrado en la bitácora.
              </p>
              <p className="m-0">
                Si después hay que aprobar, corregir o rechazar una factura de este mes, se pedirá el motivo. El periodo
                no se puede reabrir.
              </p>
            </Aviso>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold">El resumen cerrado se puede seguir exportando:</span>
              {botonesExportar}
            </div>
          </>
        }
        pasos={[
          {
            id: "sat",
            titulo: "Consultar al SAT",
            encabezado: "Consulta de las facturas ante el SAT",
            descripcion:
              "Es obligatoria para cerrar: detecta las facturas canceladas después de cargarlas, que salen del resumen con su motivo.",
            contenido: (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Boton
                    variante="secundario"
                    icono={<IconoRecargar size={16} />}
                    onClick={consultar}
                    cargando={consultando}
                    textoCargando="Consultando al SAT…"
                  >
                    {sat ? "Volver a consultar al SAT" : `Consultar al SAT las facturas de ${nombreMes}`}
                  </Boton>
                  <AyudaTermino termino="estadoSat" etiqueta="¿Qué responde el SAT?" />
                </div>
                {consultando && (
                  <p role="status" className="m-0 text-sm text-text-muted">
                    Se consulta cada factura del periodo; con muchas facturas puede tardar unos minutos. La página debe permanecer abierta.
                  </p>
                )}
                <div aria-live="polite" className="empty:hidden">
                  {sat && (
                    <Aviso
                      tono={!sat.ok ? "error" : (sat.nuevasCanceladas ?? 0) > 0 ? "aviso" : "exito"}
                      resultado
                      titulo={
                        !sat.ok
                          ? "La consulta no terminó bien"
                          : (sat.nuevasCanceladas ?? 0) > 0
                            ? "Consulta hecha: hay cancelaciones nuevas"
                            : "Consulta hecha: sin cancelaciones nuevas"
                      }
                    >
                      <p className="m-0">{sat.texto}</p>
                      {(sat.nuevasCanceladas ?? 0) > 0 && (
                        <p className="m-0">Las cifras del resumen ya se actualizaron sin esas facturas.</p>
                      )}
                    </Aviso>
                  )}
                </div>
                <p className="m-0 text-sm text-text-muted">
                  {satHecho
                    ? `Todas las facturas incluidas tienen una consulta de las últimas ${horasSat} horas.`
                    : `${satPendientes === 1 ? "1 factura incluida no tiene" : `${satPendientes} facturas incluidas no tienen`} consulta de las últimas ${horasSat} horas.`}
                </p>
                {servicioCaido && (
                  <CampoArea
                    id="motivo-sin-sat"
                    etiqueta="Cerrar con la consulta pendiente: motivo"
                    value={motivoSinSat}
                    onChange={(e) => setMotivoSinSat(e.target.value)}
                    maxLength={MOTIVO_MAXIMO}
                    rows={2}
                    ayuda={`El SAT no respondió. El motivo (al menos ${MOTIVO_MINIMO} letras) queda en la bitácora y en el registro del cierre.`}
                  />
                )}
                <DialogoAviso abierto={avisoSat} tono="error" titulo="La consulta al SAT no terminó" alCerrar={() => setAvisoSat(false)}>
                  <p className="m-0">{sat?.texto}</p>
                </DialogoAviso>
              </div>
            ),
            puedeSeguir: satHecho || conExcepcion,
            motivoBloqueo: servicioCaido ? "Falta el motivo para continuar con la consulta pendiente." : "Falta consultar al SAT para continuar.",
          },
          {
            id: "pendientes",
            titulo: "Resolver pendientes",
            encabezado: pendientes === 0 ? "No queda nada por resolver" : "Pendientes por resolver",
            descripcion:
              "Un periodo solo se puede cerrar cuando todas sus facturas están aprobadas o rechazadas; si no, el resumen quedaría incompleto.",
            contenido: (
              <ul className="m-0 flex list-none flex-col p-0">
                {pendientes > 0 && (
                  <li>
                    <AvisoAlEntrar titulo={motivoNoCerrar ?? "Hay facturas pendientes"} accion={{ texto: "Ver en la bandeja", href: `/bandeja?cliente=${clienteId}&periodo=${mesAnio}` }}>
                      <p className="m-0">El periodo solo puede cerrarse cuando todas sus facturas estén aprobadas o rechazadas.</p>
                    </AvisoAlEntrar>
                  </li>
                )}
                <Renglon
                  listo={porRevisar === 0}
                  titulo="Facturas por revisar"
                  detalle={
                    porRevisar === 0
                      ? "Todas las facturas leídas ya están aprobadas o rechazadas."
                      : `${porRevisar === 1 ? "Falta 1 factura" : `Faltan ${porRevisar} facturas`} por aprobar o rechazar.`
                  }
                  accion={
                    porRevisar > 0 ? (
                      <BotonEnlace href={`/bandeja?cliente=${clienteId}&periodo=${mesAnio}`} variante="secundario" tamano="sm">
                        Ver en la bandeja
                      </BotonEnlace>
                    ) : undefined
                  }
                />
                <Renglon
                  listo={porConfirmar === 0}
                  titulo="Facturas por confirmar"
                  detalle={
                    porConfirmar === 0
                      ? "No hay facturas leídas de PDF o foto esperando confirmación."
                      : `${porConfirmar === 1 ? "Falta 1 factura leída" : `Faltan ${porConfirmar} facturas leídas`} de PDF o foto por confirmar en los archivos del cliente.`
                  }
                  accion={
                    porConfirmar > 0 ? (
                      <BotonEnlace href={`/clientes/${clienteId}`} variante="secundario" tamano="sm">
                        Ver los archivos del cliente
                      </BotonEnlace>
                    ) : undefined
                  }
                />
                <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border-row pt-3">
                  <span className="text-sm text-text-muted">
                    De {cuantas(facturas)} del periodo, {incluidas} {incluidas === 1 ? "entra" : "entran"} al resumen y {fuera}{" "}
                    {fuera === 1 ? "queda" : "quedan"} fuera con su motivo.
                  </span>
                  {fuera > 0 && (
                    <BotonEnlace href="#fuera-del-resumen" variante="sutil" tamano="sm">
                      Ver las que quedan fuera
                    </BotonEnlace>
                  )}
                </li>
              </ul>
            ),
            puedeSeguir: pendientes === 0,
            motivoBloqueo: motivoNoCerrar,
          },
          {
            id: "exportar",
            titulo: "Exportar",
            encabezado: "Copia del resumen",
            descripcion:
              "Copia opcional del resumen antes del cierre; también podrá exportarse después. Cada exportación queda en la bitácora.",
            contenido: botonesExportar,
          },
          {
            id: "cerrar",
            titulo: "Cerrar",
            encabezado: `Revisión y cierre de ${nombreMes}`,
            descripcion: "Esto es lo que va a quedar fijo. Después de cerrar no se puede reabrir.",
            contenido: (
              <div className="flex flex-col gap-4">
                <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-6 gap-y-3 rounded-card border border-border bg-surface-muted p-4">
                  <div className="flex flex-col gap-0.5">
                    <dt className="text-small text-text-muted">Cliente</dt>
                    <dd className="m-0 text-body font-semibold break-words">{cliente}</dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="text-small text-text-muted">Periodo</dt>
                    <dd className="m-0 text-body font-semibold first-letter:uppercase">{nombreMes}</dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="text-small text-text-muted">Facturas en el resumen</dt>
                    <dd className="m-0 font-mono text-body font-medium tabular-nums">
                      {incluidas} de {facturas}
                    </dd>
                  </div>
                  {cifras.map((c) => (
                    <div key={c.etiqueta} className="flex flex-col gap-0.5">
                      <dt className="text-small text-text-muted">{c.etiqueta}</dt>
                      <dd className="m-0 font-mono text-body font-medium tabular-nums">{c.valor}</dd>
                    </div>
                  ))}
                </dl>
                <ul className="m-0 flex list-none flex-col p-0">
                  <Renglon
                    listo={satHecho}
                    titulo="Consulta al SAT"
                    detalle={
                      satHecho
                        ? "Todas las facturas incluidas tienen consulta reciente."
                        : "El SAT no respondió: se cerrará con la consulta pendiente y su motivo."
                    }
                  />
                  <Renglon
                    listo={pendientes === 0}
                    titulo="Pendientes"
                    detalle={pendientes === 0 ? "No queda ninguna factura por revisar ni por confirmar." : (motivoNoCerrar ?? "")}
                  />
                  <Renglon
                    listo={descargados.length > 0}
                    titulo="Copia del resumen"
                    detalle={
                      descargados.length > 0
                        ? `Descargado: ${descargados.map((f) => (f === "xlsx" ? "Excel" : f.toUpperCase())).join(", ")}.`
                        : "No se descargó ninguna copia en esta visita. Es opcional: podrá exportarse después."
                    }
                  />
                </ul>
                <Aviso
                  tono="aviso"
                  titulo={
                    <span className="inline-flex flex-wrap items-center gap-x-1">
                      Al cerrar el periodo
                      <AyudaTermino termino="periodoCerrado" />
                    </span>
                  }
                >
                  <ul className="m-0 flex flex-col gap-1 pl-5">
                    <li>El resumen de este mes queda fijo.</li>
                    <li>Aprobar, corregir o rechazar una factura de este periodo pedirá un motivo, que queda en la bitácora.</li>
                    <li>Un periodo cerrado no se puede reabrir.</li>
                  </ul>
                </Aviso>
              </div>
            ),
            puedeSeguir: pendientes === 0 && (satHecho || conExcepcion),
            motivoBloqueo: motivoNoCerrar ?? "Falta la consulta reciente al SAT (paso 1).",
          },
        ]}
      />

      <DialogoConfirmacion
        abierto={confirmando}
        titulo={`¿Cerrar ${nombreMes} de ${cliente}?`}
        textoConfirmar="Sí, cerrar el periodo"
        cargando={cerrando}
        error={errorCierre || undefined}
        alConfirmar={cerrar}
        alCancelar={cancelarCierre}
      >
        <p className="m-0">
          El resumen queda fijo con {cuantas(incluidas)} {incluidas === 1 ? "incluida" : "incluidas"}. Cambiar después una
          de sus facturas pedirá un motivo. Un periodo cerrado no se puede reabrir.
        </p>
      </DialogoConfirmacion>
    </div>
  );
}
