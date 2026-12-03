import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { BuscadorUuid, ResultadosUuid } from "@/components/BuscadorUuid";
import { IconoCheckCirculo, IconoFlechaDerecha, IconoRevisar } from "@/components/Iconos";
import { Paginacion } from "@/components/Paginacion";
import { Aviso } from "@/components/ui/Aviso";
import { Ayuda, AyudaTermino } from "@/components/ui/Ayuda";
import { BotonEnlace } from "@/components/ui/Boton";
import { Insignia, InsigniaEstado } from "@/components/ui/Insignia";
import { EncabezadoPagina, EstadoVacio } from "@/components/ui/Pagina";
import { RecorridoProceso, SiguientePaso } from "@/components/ui/Recorrido";
import { Fila, Tabla, Td, Th, ThAcciones } from "@/components/ui/Tabla";
import { RejillaCifras, TarjetaCifra } from "@/components/ui/Tarjeta";
import { datosDeFactura, VistaFactura } from "@/components/ui/VistaFactura";
import { interpretarBusquedaUuid } from "@/lib/busqueda";
import { leerPagina } from "@/lib/paginacion";
import { NOMBRE_APP } from "@/lib/config";
import {
  buscarFacturasPorUuid,
  getClientes,
  getFacturasPorRevisar,
  getPerfil,
  getPeriodosPorCliente,
  LIMITE_RESULTADOS_UUID,
} from "@/lib/datos";
import { aParametros, hayFiltros, leerFiltros, type Parametros } from "@/lib/filtros";
import { AprobacionEnLote } from "./AprobacionEnLote";
import { FiltrosBandeja } from "./FiltrosBandeja";
import { idsPpdSinComplemento } from "@/lib/datos-pagos";
import { getAnomalias } from "@/lib/anomalias-datos";
import { buscarEn69b } from "@/lib/configuracion-datos";
import { avisoLista69b } from "@/lib/lista-69b";
import { faltaTipoCambio } from "@/lib/tipo-cambio";
import type { Factura, OrigenClasificacion } from "@/lib/types";
import { AlertasFila } from "./AlertasFila";
import { EtiquetaConfianza } from "@/components/EtiquetaConfianza";
import { getConfianzaDeArchivos } from "@/lib/confianza-datos";
import { VistaRapida } from "./VistaRapida";
import { dinero, equivalenteEnPesos } from "@/lib/formato";

export const metadata = { title: `Bandeja de revisión · ${NOMBRE_APP}` };

const TIPOS = [
  { codigo: "", etiqueta: "Todos los tipos", ayuda: "Muestra las facturas de todos los tipos de comprobante." },
  { codigo: "I", etiqueta: "Ingreso", ayuda: "La factura común de una venta o compra. Si la emitió el cliente es un ingreso; si la recibió, es un gasto. Es el único tipo que se clasifica en categorías." },
  { codigo: "E", etiqueta: "Egreso", ayuda: "Nota de crédito: corrige una factura anterior por una devolución, descuento o bonificación. Toma la categoría de la factura que corrige y resta en el resumen." },
  { codigo: "T", etiqueta: "Traslado", ayuda: "Comprobante que ampara el movimiento de mercancía. No tiene valor fiscal, no se clasifica y no entra al resumen." },
  { codigo: "P", etiqueta: "Pago", ayuda: "Complemento de pago: avisa que se pagó una factura PPD (pago diferido o en parcialidades). No se clasifica; sirve para que el IVA de esa factura deje de estar pendiente." },
  { codigo: "N", etiqueta: "Nómina", ayuda: "Recibo de nómina. Si lo emite el cliente, es un gasto de sueldos y salarios; si lo recibe el cliente (como trabajador), no entra al resumen." },
];

// De dónde salió la categoría propuesta. Las sugerencias son "automáticas" (ver docs/20-guia-de-diseno.md).
const ORIGEN: Record<OrigenClasificacion, string> = {
  ia: "Sugerencia automática",
  emisor: "Regla por emisor",
  base: "Regla base",
  regla: "Clave asignada a mano",
  division: "Sugerida por la clave del SAT",
};

// Mes en curso en hora del centro de México, por ejemplo "diciembre 2026".
const mesEnCurso = () =>
  new Intl.DateTimeFormat("es-MX", { month: "long", year: "numeric", timeZone: "America/Mexico_City" })
    .format(new Date())
    .replace(" de ", " ");

const fechaCorta = (iso: string) =>
  new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Mexico_City" });

// /bandeja con los filtros dados (sin vacíos). Cambiar de tipo vuelve a la primera página.
const enlaceBandeja = (parametros: Record<string, string | undefined>) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(parametros)) if (v) q.set(k, v);
  const texto = q.toString();
  return texto ? `/bandeja?${texto}` : "/bandeja";
};

// Con quién es la factura: el emisor si la recibió el cliente; el receptor si la emitió.
const contraparte = (f: Factura) =>
  f.relacion === "recibida"
    ? { nombre: f.emisorNombre, rfc: f.emisorRfc }
    : { nombre: f.receptorNombre || f.emisorNombre, rfc: f.receptorRfc };

export default async function BandejaPage({
  searchParams,
}: {
  searchParams: Promise<Parametros & { uuid?: string; pagina?: string }>;
}) {
  const { uuid, pagina, ...parametros } = await searchParams;
  const textoBusqueda = (uuid ?? "").trim();
  const busqueda = interpretarBusquedaUuid(textoBusqueda);
  const buscador = (
    <BuscadorUuid
      accion="/bandeja"
      valor={textoBusqueda}
      error={busqueda.tipo === "invalida" ? busqueda.error : undefined}
    />
  );

  // Con una búsqueda válida, la bandeja muestra solo los resultados (en cualquier estado de revisión).
  if (busqueda.tipo === "completo" || busqueda.tipo === "fragmento") {
    const resultados = await buscarFacturasPorUuid(busqueda);
    return (
      <AppShell active="/bandeja">
        <EncabezadoPagina
          migas={[{ etiqueta: "Bandeja de revisión", href: "/bandeja" }, { etiqueta: "Búsqueda por folio fiscal" }]}
          titulo="Bandeja de revisión"
          descripcion="Resultados de la búsqueda por folio fiscal, entre las facturas de todos los clientes y en cualquier estado."
        />
        {buscador}
        <ResultadosUuid resultados={resultados} busqueda={textoBusqueda.toUpperCase()} limite={LIMITE_RESULTADOS_UUID} />
        <SiguientePaso
          texto="Regresar a la lista de facturas por revisar"
          href="/bandeja"
          etiqueta="Ver la bandeja completa"
        />
      </AppShell>
    );
  }

  // B2: filtros generales de la URL, validados. B4: de 10 en 10, en el orden elegido entre todas las que coinciden.
  const { filtros, avisos } = leerFiltros(parametros);
  const tipoActivo = filtros.tipo ?? "";
  const [bandeja, perfil, clientes, periodosPorCliente] = await Promise.all([
    getFacturasPorRevisar({ filtros, pagina: leerPagina(pagina) }),
    getPerfil(),
    getClientes(),
    getPeriodosPorCliente(),
  ]);
  // Solo administrador y contador aprueban (RN-05); el auxiliar ve la bandeja sin casillas.
  const puedeDecidir = perfil?.rol === "administrador" || perfil?.rol === "contador";
  const { facturas, porRegla } = bandeja;
  // T5: confianza de las lecturas de PDF o foto de esta página.
  const confianzas = await getConfianzaDeArchivos(facturas.filter((f) => f.fuente === "pdf").map((f) => f.archivoId as string));
  // C9: de las facturas de esta página, las PPD que no tienen complemento de pago.
  const sinComplemento = await idsPpdSinComplemento(facturas.map((f) => f.id));
  // I3: alertas (monto atípico, repetida con otro UUID, efectivo sobre el límite) de las facturas de esta página.
  const alertas = await getAnomalias(facturas);
  // F3: emisores de esta página que están en la lista 69-B (misma consulta que usa la revisión de cada factura).
  const emisores = [...new Set(facturas.map((f) => f.emisorRfc))];
  const en69b = new Map(
    (await Promise.all(emisores.map(async (rfc) => [rfc, await buscarEn69b(rfc)] as const))).flatMap(([rfc, c]) =>
      c ? [[rfc, avisoLista69b(c)] as const] : [],
    ),
  );
  // Periodos para el filtro: los del cliente elegido o, sin cliente, todos los meses del despacho.
  const periodos = [
    ...new Set(
      (filtros.cliente ? (periodosPorCliente[filtros.cliente] ?? []) : Object.values(periodosPorCliente).flat()).map(
        (p) => p.mesAnio,
      ),
    ),
  ].sort((a, b) => b.localeCompare(a));
  const conFiltros = hayFiltros(filtros);
  const total = bandeja.pagina.total;
  const conCasillas = puedeDecidir && facturas.length > 0;
  // La primera de la lista es por la que conviene empezar (la más urgente, si el orden es por prioridad).
  const primera = bandeja.pagina.pagina === 1 ? facturas[0] : undefined;
  // El resumen al que lleva el "siguiente paso": el del cliente y periodo filtrados, si los hay.
  const urlResumen = filtros.cliente
    ? `/resumen?cliente=${filtros.cliente}${filtros.periodo ? `&periodo=${filtros.periodo}` : ""}`
    : "/resumen";

  return (
    <AppShell active="/bandeja">
      <EncabezadoPagina
        contexto={`${perfil?.despacho || "Todos los clientes"} · ${mesEnCurso()}`}
        titulo="Bandeja de revisión"
        descripcion="Revisión de cada factura leída para aprobarla, corregirla o rechazarla."
      />

      <RecorridoProceso actual="revisar" enlaces={{ resumir: urlResumen, cerrar: urlResumen }} />

      {!puedeDecidir && (
        <Aviso tono="info" titulo="Solo consulta">
          Las facturas y sus alertas pueden consultarse. Aprobar, corregir o rechazar corresponde al administrador o al contador.
        </Aviso>
      )}

      {filtros.alerta && (
        <Aviso tono="info" titulo={filtros.alerta === "69b" ? "Solo facturas de emisores en la lista 69-B" : "Solo facturas con alertas"}>
          <a href="/bandeja">Ver la bandeja completa</a>
        </Aviso>
      )}

      <RejillaCifras etiqueta="Facturas por revisar">
        <TarjetaCifra
          etiqueta={conFiltros ? "Por revisar con estos filtros" : "Por revisar"}
          valor={total}
          tono={total > 0 ? "aviso" : "exito"}
          nota={total === 0 ? "Nada pendiente" : filtros.orden === "prioridad" ? "Ordenadas por prioridad: lo urgente primero" : "En el orden que elegiste en los filtros"}
          icono={<IconoRevisar size={16} />}
        />
        <TarjetaCifra etiqueta="Con categoría por regla" valor={porRegla} nota="Propuesta por una regla o clave del despacho" />
      </RejillaCifras>

      {buscador}

      <FiltrosBandeja
        filtros={filtros}
        clientes={clientes.map((c) => ({ id: c.id, razonSocial: c.razonSocial }))}
        periodos={periodos}
        avisos={avisos}
      />

      <nav aria-label="Filtrar por tipo de comprobante" className="flex flex-wrap gap-2">
        {TIPOS.map((t) => (
          <span key={t.codigo || "todos"} className="inline-flex items-center gap-1">
          <Link
            href={enlaceBandeja({ ...aParametros(filtros), tipo: t.codigo || undefined })}
            aria-current={t.codigo === tipoActivo ? "page" : undefined}
            className={`inline-flex min-h-10 items-center rounded-full border px-3.5 text-sm no-underline ${
              t.codigo === tipoActivo
                ? "border-accent bg-accent font-semibold text-white hover:text-white"
                : "border-border-strong bg-surface text-text hover:bg-surface-hover hover:text-text"
            }`}
          >
            {t.etiqueta}
          </Link>
          <Ayuda titulo={t.etiqueta}>{t.ayuda}</Ayuda>
          </span>
        ))}
      </nav>

      {primera && (
        <section
          aria-label={primera.prioridad === "alta" ? "Factura de mayor prioridad" : "Primera factura de la lista"}
          className="flex flex-wrap items-center gap-5 rounded-card border border-border bg-surface p-5 shadow-card"
        >
          <VistaFactura factura={datosDeFactura(primera)} tamano="miniatura" />
          <div className="flex min-w-[240px] flex-1 flex-col gap-2">
            <span className="text-micro font-semibold tracking-wide text-accent-soft-text uppercase">
              {filtros.orden === "prioridad" && primera.prioridad === "alta" ? "Prioridad urgente" : "Primera de la lista"}
            </span>
            <h2 className="m-0 text-subtitle font-semibold break-words">{contraparte(primera).nombre}</h2>
            <p className="m-0 text-sm text-text-muted">
              Factura {primera.relacion} del {fechaCorta(primera.fechaEmision)} por{" "}
              <span className="font-mono text-text tabular-nums">{dinero(String(primera.total), primera.moneda)}</span>
              {primera.categoriaPropuesta ? <> · Categoría propuesta: &quot;{primera.categoriaPropuesta}&quot;</> : null}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <InsigniaEstado tipo="sat" estado={primera.estadoSat} />
              {primera.prioridad === "alta" && <Insignia tono="aviso">{primera.motivoPrioridad ?? "Prioridad alta"}</Insignia>}
            </div>
          </div>
          <BotonEnlace href={`/revision/${primera.id}`} tamano="lg" iconoFinal={<IconoFlechaDerecha size={16} />}>
            Revisar esta factura
          </BotonEnlace>
        </section>
      )}

      <AprobacionEnLote
        activo={conCasillas}
        titulo={conFiltros ? `Facturas por revisar con estos filtros (${total})` : `Facturas por revisar (${total})`}
        descripcion="Cada factura puede abrirse para revisarla o consultarse con &quot;Vista rápida&quot; sin salir de la lista."
        acciones={
          <>
            <Ayuda titulo="Cómo se propone la categoría" etiqueta="¿Cómo se propone la categoría?" alinear="derecha">
              Cada concepto se clasifica en este orden: clave asignada a mano, regla por emisor, regla base y, por
              último, sugerencia por la clave del SAT. En facturas emitidas solo se proponen categorías de ingreso.
            </Ayuda>
            <AyudaTermino termino="alertaFactura" etiqueta="¿Qué son las alertas?" alinear="derecha" />
            <AyudaTermino termino="ppd" etiqueta="¿Qué es PPD?" alinear="derecha" />
            <AyudaTermino termino="lista69b" etiqueta="¿Qué es la lista 69-B?" alinear="derecha" />
          </>
        }
      >
        {facturas.length === 0 ? (
          conFiltros ? (
            <EstadoVacio
              icono={<IconoRevisar size={22} />}
              titulo="Ninguna factura por revisar coincide con estos filtros"
              descripcion="Puede elegirse otro cliente, periodo o tipo de comprobante, o quitar los filtros para ver todas las pendientes."
              accion={<BotonEnlace href="/bandeja" variante="secundario">Quitar filtros</BotonEnlace>}
            />
          ) : (
            <EstadoVacio
              tono="exito"
              icono={<IconoCheckCirculo size={22} />}
              titulo="No hay facturas por revisar"
              descripcion="Todas las facturas leídas ya están aprobadas o rechazadas. Las nuevas aparecerán en esta lista."
              accion={
                <>
                  <BotonEnlace href="/resumen">Ver el resumen del periodo</BotonEnlace>
                  <BotonEnlace href="/entrada" variante="secundario">Subir más facturas</BotonEnlace>
                </>
              }
            />
          )
        ) : (
          <div className="[&_td]:px-3 [&_th]:px-3">
          <Tabla etiqueta="Facturas por revisar" minAncho={conCasillas ? 900 : 840}>
            <thead>
              <tr>
                {conCasillas && (
                  <Th className="w-12">
                    {/* La etiqueta agranda la zona de clic de la casilla a 40 px. */}
                    <label className="-my-2 flex h-10 w-10 cursor-pointer items-center justify-center">
                      <input
                        type="checkbox"
                        name="todas"
                        aria-label="Seleccionar todas las facturas de esta página"
                        className="h-[18px] w-[18px]"
                      />
                    </label>
                  </Th>
                )}
                <Th>Factura</Th>
                <Th>Fecha</Th>
                <Th alinear="derecha">Total</Th>
                <Th>Estado</Th>
                <Th>Categoría propuesta</Th>
                <ThAcciones />
              </tr>
            </thead>
            <tbody>
              {facturas.map((f) => {
                const con = contraparte(f);
                const otraMoneda = f.moneda !== "MXN" && f.moneda !== "XXX";
                return (
                  // Con la casilla marcada, la fila se tiñe (la casilla vive en el DOM, no en el estado de React).
                  <Fila key={f.id} className="align-top has-[input[name=factura]:checked]:bg-accent-tint">
                    {conCasillas && (
                      <Td className="align-top">
                        <label className="-my-1 flex h-10 w-10 cursor-pointer items-center justify-center">
                          <input
                            type="checkbox"
                            name="factura"
                            value={f.id}
                            aria-label={`Seleccionar la factura de ${con.nombre} por ${dinero(String(f.total), f.moneda)}`}
                            className="h-[18px] w-[18px]"
                          />
                        </label>
                      </Td>
                    )}
                    <Td className="align-top">
                      <div className="flex flex-col gap-0.5">
                        <span className="font-semibold break-words">{con.nombre}</span>
                        <span className="text-small text-text-muted">
                          {f.relacion === "recibida" ? "Recibida (gasto)" : "Emitida (ingreso)"} ·{" "}
                          <span className="font-mono">{con.rfc}</span>
                        </span>
                        {f.prioridad === "alta" && (
                          <span className="mt-1 flex flex-wrap items-center gap-1.5">
                            <Insignia tono="aviso">Prioridad alta</Insignia>
                            {f.motivoPrioridad && <span className="text-small text-text-muted">{f.motivoPrioridad}</span>}
                          </span>
                        )}
                      </div>
                      {f.fuente === "pdf" && (
                        <EtiquetaConfianza info={confianzas.get(f.archivoId as string)} porConfirmar={f.estadoRevision === "por_confirmar"} />
                      )}
                      <AlertasFila
                        alertas={alertas.get(f.id)}
                        aviso69b={en69b.get(f.emisorRfc)}
                        ppdSinComplemento={sinComplemento.has(f.id)}
                        faltaTipoCambio={faltaTipoCambio(f.moneda, f.tipoCambio)}
                      />
                    </Td>
                    <Td className="align-top whitespace-nowrap">{fechaCorta(f.fechaEmision)}</Td>
                    <Td alinear="derecha" numero className="align-top whitespace-nowrap">
                      {dinero(String(f.total), f.moneda)}
                      {/* L7: en otra moneda, su equivalente en pesos con el tipo de cambio de la factura. */}
                      {otraMoneda && (
                        <span className="block text-small text-text-muted">
                          {equivalenteEnPesos(f.total, f.moneda, f.tipoCambio) ?? "Sin tipo de cambio"}
                        </span>
                      )}
                    </Td>
                    <Td className="align-top">
                      <InsigniaEstado tipo="sat" estado={f.estadoSat} />
                    </Td>
                    <Td className="align-top">
                      <div className="flex flex-col items-start gap-0.5">
                        {f.categoriaPropuesta ? (
                          <span>{f.categoriaPropuesta}</span>
                        ) : (
                          <Insignia tono="aviso">Sin categoría</Insignia>
                        )}
                        {f.origenClasificacion && (
                          <span className="text-small text-text-muted">
                            {ORIGEN[f.origenClasificacion]}
                            {f.origenClasificacion === "ia" && f.sugerencia ? ` · confianza ${f.sugerencia.confianza} %` : ""}
                          </span>
                        )}
                      </div>
                    </Td>
                    <Td alinear="derecha" className="align-top">
                      <div className="flex flex-col items-end gap-1.5">
                        <VistaRapida factura={datosDeFactura(f)} nombre={con.nombre} href={`/revision/${f.id}`} />
                        <BotonEnlace
                          href={`/revision/${f.id}`}
                          variante="secundario"
                          tamano="sm"
                          aria-label={`Revisar la factura de ${con.nombre}`}
                        >
                          Revisar
                        </BotonEnlace>
                      </div>
                    </Td>
                  </Fila>
                );
              })}
            </tbody>
          </Tabla>
          </div>
        )}
        {facturas.length > 0 && (
          <div className="border-t border-border">
            <Paginacion ruta="/bandeja" parametros={aParametros(filtros)} pagina={bandeja.pagina} />
          </div>
        )}
      </AprobacionEnLote>

      {total === 0 && !conFiltros ? (
        <SiguientePaso
          listo
          texto="No queda nada por revisar"
          detalle="El resumen de cada cliente permite exportar y cerrar el mes cuando está completo."
          href="/resumen"
          etiqueta="Ir al resumen del periodo"
        />
      ) : (
        <SiguientePaso
          texto={total === 0 ? "Revisar el resumen del periodo" : "Al terminar la revisión, sigue el resumen del periodo"}
          detalle="Las facturas aprobadas se suman por categoría en el resumen del mes de cada cliente."
          href={urlResumen}
          etiqueta="Ir al resumen del periodo"
        />
      )}
    </AppShell>
  );
}
