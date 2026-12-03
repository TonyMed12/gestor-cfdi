import { getAutomaticas } from "@/lib/automaticas-datos";
import { estimacionIva } from "@/lib/iva";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { IconoCarpeta, IconoCheckCirculo, IconoChevronDerecha, IconoDescargar, IconoResumen } from "@/components/Iconos";
import { Aviso } from "@/components/ui/Aviso";
import { Ayuda, AyudaTermino } from "@/components/ui/Ayuda";
import { BotonEnlace } from "@/components/ui/Boton";
import { Insignia, InsigniaEstado } from "@/components/ui/Insignia";
import { EncabezadoPagina, EstadoVacio } from "@/components/ui/Pagina";
import { RecorridoProceso, SiguientePaso } from "@/components/ui/Recorrido";
import { Fila, Tabla, Td, Th, ThAcciones } from "@/components/ui/Tabla";
import { IconoCategoria } from "@/components/IconoCategoria";
import { RejillaCifras, Tarjeta, TarjetaCifra } from "@/components/ui/Tarjeta";
import { NOMBRE_APP } from "@/lib/config";
import { getCliente, getClientes, getPerfil, getPeriodosPorCliente, getResumenPeriodo, getSinConsultaSat } from "@/lib/datos";
import { dinero, esMesAnio, nombreMes } from "@/lib/formato";
import { agruparExclusiones, cuadraConPeriodo } from "@/lib/resumen";
import { describirCierre, horasVigenciaSat, puedeCerrar } from "@/lib/cierre";
import { BotonBloqueado } from "@/components/ui/DialogoAviso";
import { explicacionDeMotivo, motivoDeGrupo } from "@/lib/motivo";
import { CerrarPeriodo } from "./CerrarPeriodo";
import { SelectorResumen } from "./SelectorResumen";
import { AvisosResumen } from "./AvisosResumen";

export const metadata = { title: `Resumen del periodo · ${NOMBRE_APP}` };

const pesos = (n: number) => dinero(String(n), "MXN");
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const cuantas = (n: number) => (n === 1 ? "1 factura" : `${n} facturas`);
const fechaCorta = (iso: string) =>
  new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Mexico_City" });

// Resumen de un cliente en un periodo (C3): /resumen?cliente=<id>&periodo=AAAA-MM.
// El selector de cliente y periodo (C6) cambia la URL; la página se vuelve a calcular con esa selección.
export default async function ResumenPage({
  searchParams,
}: {
  searchParams: Promise<{ cliente?: string; periodo?: string; tipo?: string; categoria?: string }>;
}) {
  const { cliente: clienteId, periodo: mesAnio, tipo: tipoPedido, categoria: categoriaPedida } = await searchParams;
  // C10: la categoría elegida en la tabla (?tipo=gasto|ingreso&categoria=Nombre) muestra las facturas que la componen.
  const tipoCategoria = tipoPedido === "ingreso" ? "Ingreso" : tipoPedido === "gasto" ? "Gasto" : undefined;
  const categoriaElegida =
    tipoCategoria && categoriaPedida ? ({ tipo: tipoCategoria, nombre: categoriaPedida.slice(0, 120) } as const) : undefined;
  const [clientes, periodosPorCliente, perfil] = await Promise.all([getClientes(), getPeriodosPorCliente(), getPerfil()]);
  const puedeEditar = perfil?.rol === "administrador" || perfil?.rol === "contador";
  const cliente = clienteId && /^[0-9a-f-]{36}$/i.test(clienteId) ? await getCliente(clienteId) : undefined;

  // Con cliente y sin periodo, se abre su periodo más reciente y queda en la URL.
  const recientes = cliente ? (periodosPorCliente[cliente.id] ?? []) : [];
  if (cliente && !mesAnio && recientes.length > 0) {
    redirect(`/resumen?cliente=${cliente.id}&periodo=${recientes[0].mesAnio}`);
  }

  const datos = cliente && mesAnio && esMesAnio(mesAnio) ? await getResumenPeriodo(cliente.id, mesAnio, categoriaElegida) : undefined;
  const selector = (
    <SelectorResumen
      clientes={clientes.map((c) => ({ id: c.id, razonSocial: c.razonSocial, periodos: periodosPorCliente[c.id] ?? [] }))}
      clienteId={cliente?.id ?? ""}
      periodo={datos ? datos.periodo.mesAnio : ""}
    />
  );

  if (!cliente || !datos) {
    const sinPeriodos = Boolean(cliente) && recientes.length === 0;
    const noEncontrado = !sinPeriodos && Boolean(clienteId || mesAnio);
    return (
      <AppShell active="/resumen">
        <EncabezadoPagina
          contexto={perfil?.despacho || undefined}
          titulo="Resumen del periodo"
          descripcion="Totales por categoría de un cliente y un mes, con opción de exportarlos y cerrar el periodo."
        />

        <RecorridoProceso actual="resumir" />

        {sinPeriodos && cliente && (
          <Aviso
            tono="info"
            titulo={`${cliente.razonSocial} aún no tiene periodos`}
            accion={
              <BotonEnlace href={`/clientes/${cliente.id}`} variante="secundario" tamano="sm">
                Subir sus facturas
              </BotonEnlace>
            }
          >
            <p className="m-0">Los periodos se crean solos al subir la primera factura de cada mes.</p>
          </Aviso>
        )}
        {noEncontrado && (
          <Aviso tono="aviso" titulo="No se encontró ese cliente o ese periodo">
            <p className="m-0">Puede elegirse con el selector o en la lista inferior de clientes.</p>
          </Aviso>
        )}

        {selector}

        <Tarjeta titulo="Clientes" descripcion="Resumen del mes más reciente de cada cliente." relleno={false}>
          {clientes.length === 0 ? (
            <EstadoVacio
              icono={<IconoCarpeta size={22} />}
              titulo="Aún no hay clientes"
              descripcion="El resumen aparecerá cuando se dé de alta un cliente y se carguen sus facturas."
              accion={<BotonEnlace href="/clientes">Ir a Clientes y archivos</BotonEnlace>}
            />
          ) : (
            <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-3 p-5">
              {clientes.map((c) => {
                const ultimo = periodosPorCliente[c.id]?.[0];
                return (
                  <li key={c.id}>
                    <Link
                      href={`/resumen?cliente=${c.id}`}
                      className="flex h-full min-h-11 items-center justify-between gap-3 rounded-card border border-border bg-surface p-4 text-text no-underline hover:border-accent hover:text-text"
                    >
                      <span className="flex min-w-0 flex-col gap-1">
                        <span className="font-semibold break-words">{c.razonSocial}</span>
                        <span className="font-mono text-sm text-text-muted">{c.rfc}</span>
                        <span className="flex flex-wrap items-center gap-2 text-sm">
                          {ultimo ? (
                            <>
                              Resumen de {nombreMes(ultimo.mesAnio)}
                              <InsigniaEstado tipo="periodo" estado={ultimo.estado} />
                            </>
                          ) : (
                            <span className="text-text-muted">Aún sin periodos</span>
                          )}
                        </span>
                      </span>
                      <IconoChevronDerecha size={16} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Tarjeta>

        <SiguientePaso
          texto="Elegir un cliente para ver su resumen"
          detalle="Solo las facturas aprobadas cuentan en el resumen; las pendientes se revisan en la bandeja."
          href="/bandeja"
          etiqueta="Ir a la bandeja de revisión"
        />
      </AppShell>
    );
  }

  const { periodo, resumen, excluidas, facturasCategoria } = datos;
  const urlResumen = `/resumen?cliente=${cliente.id}&periodo=${periodo.mesAnio}`;
  const urlBandeja = `/bandeja?cliente=${cliente.id}&periodo=${periodo.mesAnio}`;
  const urlExportar = (formato?: "xlsx" | "pdf") =>
    `/resumen/exportar?cliente=${cliente.id}&periodo=${periodo.mesAnio}${formato ? `&formato=${formato}` : ""}`;
  const urlCategoria = (tipo: string, categoria: string) =>
    `${urlResumen}&tipo=${tipo.toLowerCase()}&categoria=${encodeURIComponent(categoria)}#facturas-de-categoria`;
  const esElegida = (tipo: string, categoria: string) =>
    categoriaElegida?.tipo === tipo && categoriaElegida.nombre === categoria;
  // La fila elegida, si existe en este periodo (con otro cliente o periodo puede no existir).
  const filaElegida = resumen.filas.find((f) => esElegida(f.tipo, f.categoria));
  // C5: motivos de exclusión con su conteo, y que incluidas + fuera sumen las facturas del periodo.
  const grupos = agruparExclusiones(excluidas);
  const cuadra = cuadraConPeriodo(resumen.incluidas, excluidas.length, periodo.facturas);
  const { totales, filas, ajusteNoDesglosado } = resumen;
  const hayIeps = filas.some((f) => f.iepsTrasladado !== 0);
  const tarjetas = [
    { etiqueta: "Ingresos", valor: totales.ingresos, nota: "Facturas emitidas, antes de impuestos" },
    { etiqueta: "Gastos", valor: totales.gastos, nota: "Facturas recibidas, antes de impuestos" },
    { etiqueta: "Gastos deducibles", valor: totales.gastosDeducibles, nota: "Por la factura o su categoría" },
    { etiqueta: "IVA trasladado", valor: totales.ivaTrasladado, nota: "Cobrado en los ingresos" },
    { etiqueta: "IVA acreditable", valor: totales.ivaAcreditable, nota: "16 % u 8 % de gastos deducibles" },
    ...(totales.ivaPendiente ? [{ etiqueta: "IVA pendiente", valor: totales.ivaPendiente, nota: "PPD sin complemento de pago" }] : []),
    { etiqueta: "Retenciones a favor", valor: totales.retencionesAFavor, nota: "Le retuvieron al cliente" },
    { etiqueta: "Retenciones por enterar", valor: totales.retencionesPorEnterar, nota: "Retuvo el cliente" },
  ];
  // Las cifras se agrupan por tema: lo que entra y sale, el IVA y las retenciones.
  const grupoDe = (etiquetas: string[]) => tarjetas.filter((t) => etiquetas.includes(t.etiqueta));
  const gruposCifras = [
    { titulo: "Ingresos y gastos", tarjetas: grupoDe(["Ingresos", "Gastos", "Gastos deducibles"]) },
    { titulo: "IVA", tarjetas: grupoDe(["IVA trasladado", "IVA acreditable", "IVA pendiente"]) },
    { titulo: "Retenciones", tarjetas: grupoDe(["Retenciones a favor", "Retenciones por enterar"]) },
  ];
  const abierto = periodo.estado === "abierto";
  const pendientes = periodo.conteo.porRevisar + periodo.conteo.porConfirmar;
  const cierre = puedeCerrar(periodo.conteo);
  const mes = nombreMes(periodo.mesAnio);
  const horasSat = horasVigenciaSat(process.env.SAT_VIGENCIA_HORAS); // O-14
  // Las dos consultas son independientes: se piden a la vez.
  const [satPendientes, automaticas] = await Promise.all([
    periodo.estado === "abierto" ? getSinConsultaSat(periodo.id, horasSat) : Promise.resolve(0),
    getAutomaticas({ periodoId: periodo.id, limite: 1 }), // O-17
  ]);
  const iva = estimacionIva(totales.ivaTrasladado, totales.ivaAcreditable); // T25
  // O-16: las tres cifras del estado del periodo suman todas sus facturas (las pendientes aún no están en el resumen).
  const otrasFuera = Math.max(0, excluidas.length - pendientes);

  return (
    <AppShell active="/resumen">
      <EncabezadoPagina
        migas={[
          { etiqueta: cliente.razonSocial, href: `/clientes/${cliente.id}` },
          { etiqueta: "Periodos", href: `/clientes/${cliente.id}/periodos` },
          { etiqueta: mayuscula(mes), href: `/clientes/${cliente.id}/periodos/${periodo.mesAnio}` },
          { etiqueta: "Resumen" },
        ]}
        titulo={`Resumen de ${mes}`}
        descripcion={`Los totales de ${cliente.razonSocial} en este mes. Solo cuentan las facturas aprobadas que no están canceladas.`}
        acciones={
          abierto && puedeEditar && !cierre.ok ? (
            <BotonBloqueado texto="Cerrar el periodo" titulo={cierre.motivo} accion={{ texto: "Ver en la bandeja", href: urlBandeja }}>
              <p className="m-0">El periodo solo puede cerrarse cuando todas sus facturas estén aprobadas o rechazadas.</p>
            </BotonBloqueado>
          ) : abierto && puedeEditar ? (
            <BotonEnlace href="#cerrar-periodo">Cerrar el periodo</BotonEnlace>
          ) : (
            <BotonEnlace href="#exportar" variante="secundario" icono={<IconoDescargar size={16} />}>
              Exportar el resumen
            </BotonEnlace>
          )
        }
      >
        <InsigniaEstado tipo="periodo" estado={periodo.estado} />
        <span className="font-mono">{cliente.rfc}</span>
      </EncabezadoPagina>

      <RecorridoProceso
        actual={abierto && pendientes > 0 ? "resumir" : "cerrar"}
        enlaces={{ revisar: urlBandeja, resumir: urlResumen, cerrar: urlResumen }}
      />

      {selector}

      {!abierto && (
        <Aviso
          tono="info"
          titulo={
            <span className="inline-flex flex-wrap items-center gap-x-1">
              {describirCierre(periodo.cerradoEn, periodo.cerradoPor)}
              <AyudaTermino termino="periodoCerrado" />
            </span>
          }
        >
          <p className="m-0">
            Su resumen quedó fijo. Cambiar una de sus facturas requiere un motivo, que queda en la bitácora. El resumen puede seguir exportándose.
          </p>
        </Aviso>
      )}
      {automaticas.total > 0 && (
        <Aviso
          tono="info"
          titulo={automaticas.total === 1 ? "1 factura aprobada automáticamente" : `${automaticas.total} facturas aprobadas automáticamente`}
          accion={<BotonEnlace href={`/bandeja/automaticas?cliente=${cliente.id}`} variante="secundario" tamano="sm">Ver cuáles</BotonEnlace>}
        >
          <p className="m-0">Cuentan en estas cifras igual que las aprobadas por una persona.</p>
        </Aviso>
      )}
      {!abierto && pendientes > 0 && (
        <Aviso
          tono="aviso"
          titulo={pendientes === 1 ? "Llegó 1 factura después del cierre" : `Llegaron ${pendientes} facturas después del cierre`}
          accion={<BotonEnlace href={urlBandeja} variante="secundario" tamano="sm">Revisarlas</BotonEnlace>}
        >
          <p className="m-0">No cambian las cifras del periodo cerrado mientras no se decida sobre ellas, con su motivo.</p>
        </Aviso>
      )}
      {abierto && !cierre.ok && (
        <Aviso
          tono="aviso"
          titulo={pendientes === 1 ? `Queda 1 factura por revisar en ${mes}` : `Quedan ${pendientes} facturas por revisar en ${mes}`}
          accion={
            <BotonEnlace href={urlBandeja} variante="secundario" tamano="sm">
              Ver en la bandeja
            </BotonEnlace>
          }
        >
          <p className="m-0">
            Todavía no cuentan en estas cifras. El periodo no puede cerrarse hasta aprobarlas o rechazarlas.
          </p>
        </Aviso>
      )}
      {!cuadra && (
        <Aviso tono="error" titulo="Las cuentas de facturas no cuadran">
          <p className="m-0">
            El periodo tiene {periodo.facturas} facturas, pero hay {resumen.incluidas} incluidas y {excluidas.length} fuera del resumen. Conviene volver a cargar la página; si persiste, debe avisarse al administrador.
          </p>
        </Aviso>
      )}
      {/* C9 y L7: facturas PPD sin complemento de pago y facturas en otra moneda convertidas a pesos. */}
      <AvisosResumen clienteId={cliente.id} periodoId={periodo.id} facturas={datos.facturas} fuera={excluidas.map((e) => e.id)} />
      {ajusteNoDesglosado.facturas > 0 && (
        <Aviso
          tono="aviso"
          titulo={`En ${cuantas(ajusteNoDesglosado.facturas)} el total no coincide con sus conceptos e impuestos`}
        >
          <p className="m-0">
            Diferencia de <span className="font-mono font-semibold tabular-nums">{pesos(ajusteNoDesglosado.importe)}</span>.
            Suele ser un descuento o un impuesto local (como la retención cedular) de una factura leída antes de que el sistema
            guardara esos impuestos; al volver a leer su XML se acomoda. Esta diferencia no está en las cifras del periodo.
          </p>
        </Aviso>
      )}

      <RejillaCifras etiqueta="Estado de las facturas del periodo">
        <TarjetaCifra etiqueta="Incluidas en el resumen" valor={resumen.incluidas} tono="exito" nota={`De ${cuantas(periodo.facturas)} en el periodo`} />
        <TarjetaCifra
          etiqueta="Pendientes de decidir"
          valor={pendientes}
          tono={pendientes > 0 ? "aviso" : "neutro"}
          nota={pendientes > 0 ? "Por revisar o confirmar" : "No hay pendientes"}
          href={pendientes > 0 ? urlBandeja : undefined}
        />
        <TarjetaCifra etiqueta="Excluidas" valor={otrasFuera} nota="Rechazadas, canceladas u otro motivo" href={excluidas.length > 0 ? "#fuera-del-resumen" : undefined} />
      </RejillaCifras>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-text-muted">
          <h2 className="m-0 mr-auto text-subtitle font-semibold text-text">Cifras del periodo, en pesos mexicanos (MXN)</h2>
          <AyudaTermino termino="deducible" etiqueta="Deducible" />
          <AyudaTermino termino="ivaTrasladado" etiqueta="IVA trasladado" />
          <AyudaTermino termino="ivaAcreditable" etiqueta="IVA acreditable" />
          <AyudaTermino termino="retencion" etiqueta="Retención" alinear="derecha" />
        </div>
        <div className="grid items-start gap-4 lg:grid-cols-3">
          {gruposCifras.map((g) => (
            <section key={g.titulo} aria-label={g.titulo} className="flex flex-col gap-3 rounded-card border border-border bg-surface-muted p-3.5">
              <h3 className="m-0 text-small font-semibold uppercase tracking-wide text-text-muted">{g.titulo}</h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                {g.tarjetas.map((t) => (
                  <TarjetaCifra key={t.etiqueta} etiqueta={t.etiqueta} valor={<span className="text-title break-all">{pesos(t.valor)}</span>} nota={t.nota} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>

      <Tarjeta
        titulo="Totales por categoría"
        descripcion="Cada categoría muestra las facturas que la componen. Importes antes de impuestos; las notas de crédito restan."
        acciones={
          <Ayuda titulo="Cómo se calcula" etiqueta="¿Cómo se calcula?" alinear="derecha">
            Un gasto es deducible si así se marcó la factura en la revisión o, si no se marcó, si su categoría es
            deducible. IVA acreditable: el IVA trasladado al 16 % u 8 % de los gastos deducibles; el IVA a tasa 0 %,
            exento o a una tasa no vigente no se acredita. IVA trasladado: solo el que el cliente cobró en sus ingresos; el IVA que
            le cobraron en un gasto aparece, si corresponde, como IVA acreditable.
          </Ayuda>
        }
        relleno={false}
      >
        {filas.length === 0 ? (
          <EstadoVacio
            icono={<IconoResumen size={22} />}
            titulo="Aún no hay facturas aprobadas en este periodo"
            descripcion="El resumen se arma con las facturas aprobadas en la bandeja de revisión."
            accion={<BotonEnlace href={urlBandeja}>Ir a la bandeja de revisión</BotonEnlace>}
          />
        ) : (
          <Tabla etiqueta="Totales por categoría" minAncho={1080}>
            <thead>
              <tr>
                <Th>Tipo</Th>
                <Th>Categoría</Th>
                <Th alinear="derecha">Facturas</Th>
                <Th alinear="derecha">Importe</Th>
                <Th alinear="derecha">Deducible</Th>
                <Th alinear="derecha">IVA trasladado</Th>
                <Th alinear="derecha">IVA acreditable</Th>
                {hayIeps && <Th alinear="derecha">IEPS</Th>}
                <Th alinear="derecha">ISR retenido</Th>
                <Th alinear="derecha">IVA retenido</Th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => {
                const elegida = esElegida(f.tipo, f.categoria);
                return (
                  <Fila key={`${f.tipo}-${f.categoria}`} seleccionada={elegida} aria-current={elegida ? "true" : undefined}>
                    <Td>
                      <Insignia tono={f.tipo === "Ingreso" ? "exito" : "neutro"} icono={false}>
                        {f.tipo}
                      </Insignia>
                    </Td>
                    <Td className="font-semibold">
                      <Link
                        href={urlCategoria(f.tipo, f.categoria)}
                        aria-label={`Ver las facturas de ${f.categoria} (${f.tipo.toLowerCase()})`}
                        className="inline-flex min-h-10 items-center"
                      >
                        <span className="mr-2 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-control bg-accent-soft text-accent">
                          <IconoCategoria nombre={f.categoria} size={16} />
                        </span>
                        {f.categoria}
                      </Link>
                    </Td>
                    <Td alinear="derecha" numero>{f.facturas}</Td>
                    <Td alinear="derecha" numero>{pesos(f.importe)}</Td>
                    <Td alinear="derecha" numero>{f.tipo === "Gasto" ? pesos(f.gastoDeducible) : "—"}</Td>
                    <Td alinear="derecha" numero>{f.tipo === "Ingreso" ? pesos(f.ivaTrasladado) : "—"}</Td>
                    <Td alinear="derecha" numero>{f.tipo === "Gasto" ? pesos(f.ivaAcreditable) : "—"}</Td>
                    {hayIeps && <Td alinear="derecha" numero>{pesos(f.iepsTrasladado)}</Td>}
                    <Td alinear="derecha" numero>{pesos(f.isrRetenido)}</Td>
                    <Td alinear="derecha" numero>{pesos(f.ivaRetenido)}</Td>
                  </Fila>
                );
              })}
            </tbody>
            {/* Totales por tipo: suman las categorías de arriba. */}
            <tfoot>
              {(["Ingreso", "Gasto"] as const).filter((t) => filas.some((f) => f.tipo === t)).map((t) => {
                const suma = (campo: "importe" | "gastoDeducible" | "ivaTrasladado" | "ivaAcreditable" | "iepsTrasladado" | "isrRetenido" | "ivaRetenido") =>
                  filas.filter((f) => f.tipo === t).reduce((acc, f) => acc + f[campo], 0);
                return (
                  <tr key={t} className="border-t-2 border-border font-semibold">
                    <Td colSpan={3}>{t === "Ingreso" ? "Total de ingresos" : "Total de gastos"}</Td>
                    <Td alinear="derecha" numero>{pesos(suma("importe"))}</Td>
                    <Td alinear="derecha" numero>{t === "Gasto" ? pesos(suma("gastoDeducible")) : "—"}</Td>
                    <Td alinear="derecha" numero>{t === "Ingreso" ? pesos(suma("ivaTrasladado")) : "—"}</Td>
                    <Td alinear="derecha" numero>{t === "Gasto" ? pesos(suma("ivaAcreditable")) : "—"}</Td>
                    {hayIeps && <Td alinear="derecha" numero>{pesos(suma("iepsTrasladado"))}</Td>}
                    <Td alinear="derecha" numero>{pesos(suma("isrRetenido"))}</Td>
                    <Td alinear="derecha" numero>{pesos(suma("ivaRetenido"))}</Td>
                  </tr>
                );
              })}
            </tfoot>
          </Tabla>
        )}
      </Tarjeta>

      {categoriaElegida && (
        <Tarjeta
          id="facturas-de-categoria"
          className="scroll-mt-6"
          titulo={`${categoriaElegida.tipo} · ${categoriaElegida.nombre}`}
          descripcion={
            filaElegida
              ? `${filaElegida.facturas === 1 ? "La factura del periodo que compone" : `Las ${filaElegida.facturas} facturas del periodo que componen`} esta categoría, con lo que aporta cada una. Solo cuentan sus conceptos de esta categoría; las notas de crédito restan.`
              : undefined
          }
          acciones={
            <BotonEnlace href={urlResumen} variante="sutil" tamano="sm">
              Cerrar el detalle
            </BotonEnlace>
          }
          relleno={false}
        >
          {filaElegida && facturasCategoria && facturasCategoria.length > 0 ? (
            <Tabla etiqueta={`Facturas de ${categoriaElegida.nombre}`} minAncho={1120}>
              <thead>
                <tr>
                  <Th>{filaElegida.tipo === "Gasto" ? "Emisor" : "Receptor"}</Th>
                  <Th>Fecha</Th>
                  <Th>Folio fiscal</Th>
                  <Th alinear="derecha">Importe</Th>
                  <Th alinear="derecha">Deducible</Th>
                  <Th alinear="derecha">IVA trasladado</Th>
                  <Th alinear="derecha">IVA acreditable</Th>
                  {hayIeps && <Th alinear="derecha">IEPS</Th>}
                  <Th alinear="derecha">ISR retenido</Th>
                  <Th alinear="derecha">IVA retenido</Th>
                  <ThAcciones />
                </tr>
              </thead>
              <tbody>
                {facturasCategoria.map((f) => (
                  <Fila key={f.id}>
                    <Td>
                      <div className="flex flex-col">
                        <span className="font-semibold">{f.contraparte}</span>
                        <span className="text-small text-text-muted">
                          <span className="font-mono">{f.contraparteRfc}</span>
                          {f.tipoComprobante === "E" && " · Nota de crédito"}
                        </span>
                      </div>
                    </Td>
                    <Td className="whitespace-nowrap">{fechaCorta(f.fecha)}</Td>
                    <Td mono className="text-small whitespace-nowrap">{f.uuid}</Td>
                    <Td alinear="derecha" numero>{pesos(f.importe)}</Td>
                    <Td alinear="derecha" numero>{filaElegida.tipo === "Gasto" ? pesos(f.gastoDeducible) : "—"}</Td>
                    <Td alinear="derecha" numero>{pesos(f.ivaTrasladado)}</Td>
                    <Td alinear="derecha" numero>{filaElegida.tipo === "Gasto" ? pesos(f.ivaAcreditable) : "—"}</Td>
                    {hayIeps && <Td alinear="derecha" numero>{pesos(f.iepsTrasladado)}</Td>}
                    <Td alinear="derecha" numero>{pesos(f.isrRetenido)}</Td>
                    <Td alinear="derecha" numero>{pesos(f.ivaRetenido)}</Td>
                    <Td alinear="derecha">
                      <BotonEnlace
                        href={`/revision/${f.id}`}
                        variante="sutil"
                        tamano="sm"
                        aria-label={`Ver la factura de ${f.contraparte}`}
                      >
                        Ver factura
                      </BotonEnlace>
                    </Td>
                  </Fila>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border font-semibold">
                  <Td colSpan={3}>Total de la categoría</Td>
                  <Td alinear="derecha" numero>{pesos(filaElegida.importe)}</Td>
                  <Td alinear="derecha" numero>{filaElegida.tipo === "Gasto" ? pesos(filaElegida.gastoDeducible) : "—"}</Td>
                  <Td alinear="derecha" numero>{pesos(filaElegida.ivaTrasladado)}</Td>
                  <Td alinear="derecha" numero>{filaElegida.tipo === "Gasto" ? pesos(filaElegida.ivaAcreditable) : "—"}</Td>
                  {hayIeps && <Td alinear="derecha" numero>{pesos(filaElegida.iepsTrasladado)}</Td>}
                  <Td alinear="derecha" numero>{pesos(filaElegida.isrRetenido)}</Td>
                  <Td alinear="derecha" numero>{pesos(filaElegida.ivaRetenido)}</Td>
                  <Td />
                </tr>
              </tfoot>
            </Tabla>
          ) : (
            <EstadoVacio
              compacto
              titulo="Esta categoría no tiene facturas incluidas en este periodo"
              descripcion="Puede pertenecer a otro cliente o mes. Debe elegirse una categoría de la tabla superior."
              accion={<BotonEnlace href={urlResumen} variante="secundario">Cerrar el detalle</BotonEnlace>}
            />
          )}
        </Tarjeta>
      )}

      <Tarjeta
        id="fuera-del-resumen"
        className="scroll-mt-6"
        titulo={`Facturas que quedan fuera (${excluidas.length} de ${periodo.facturas})`}
        descripcion={`${cuantas(periodo.facturas)} en el periodo = ${resumen.incluidas} ${resumen.incluidas === 1 ? "incluida" : "incluidas"} + ${excluidas.length} excluidas del resumen. No hay duplicadas: un folio fiscal solo puede existir una vez por cliente.`}
        acciones={<AyudaTermino termino="excluida" etiqueta="¿Por qué quedan fuera?" alinear="derecha" />}
      >
        {grupos.length === 0 ? (
          <EstadoVacio
            compacto
            icono={<IconoCheckCirculo size={22} />}
            titulo="Todas las facturas del periodo están incluidas"
            descripcion="Ninguna quedó excluida del resumen."
          />
        ) : (
          <>
            {grupos.map((g, i) => (
              <section
                key={g.motivo}
                id={`motivo-${i}`}
                aria-labelledby={`titulo-motivo-${i}`}
                className="scroll-mt-6 overflow-hidden rounded-card border border-border"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-muted px-3.5 py-2.5">
                  <h3 id={`titulo-motivo-${i}`} className="m-0 text-body font-semibold">{motivoDeGrupo(g.motivo)}</h3>
                  <Insignia tono="aviso" icono={false}>{cuantas(g.facturas.length)}</Insignia>
                </div>
                {explicacionDeMotivo(g.motivo) && (
                  <p className="m-0 border-b border-border-row px-3.5 py-2.5 text-sm text-text-muted">{explicacionDeMotivo(g.motivo)}</p>
                )}
                <ul className="m-0 flex list-none flex-col divide-y divide-border-row p-0">
                  {g.facturas.map((e) => (
                    <li key={e.id}>
                      <Link
                        href={`/revision/${e.id}`}
                        className="flex min-h-11 items-center justify-between gap-3 px-3.5 py-2 text-text no-underline hover:bg-surface-muted hover:text-text"
                      >
                        <span className="min-w-0 break-words">{e.descripcion}</span>
                        <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-accent-soft-text">
                          Ver factura
                          <IconoChevronDerecha size={14} />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}
      </Tarjeta>

      {/* T25 (RF-44): informativo, sin color de bueno o malo, y no se incluye en las exportaciones. */}
      <Tarjeta titulo="Estimación preliminar de IVA (no es definitiva)">
        <p className="m-0 text-body">
          IVA trasladado menos IVA acreditable: <span className="font-mono font-semibold tabular-nums">{pesos(iva)}</span>
        </p>
        <p className="m-0 text-sm text-text-muted">
          {iva < 0 ? "Un resultado negativo indica más IVA acreditable que trasladado. " : ""}
          No es la declaración ni el impuesto a pagar: no considera saldos a favor, retenciones, pagos efectivamente
          realizados ni otros ajustes. Solo cuenta las facturas aprobadas del periodo y no sale en las exportaciones.
        </p>
      </Tarjeta>

      <Tarjeta
        id="exportar"
        className="scroll-mt-6"
        titulo="Exportar el resumen"
        descripcion="Descarga del resumen de este periodo. Cada exportación queda registrada en la bitácora."
      >
        <ul className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-4 p-0">
          {/* D2: libro de Excel con hojas Resumen y Detalle, con formato. */}
          <li className="flex flex-col items-start gap-2">
            <BotonEnlace href={urlExportar("xlsx")} download variante="secundario" icono={<IconoDescargar size={16} />}>
              Exportar a Excel
            </BotonEnlace>
            <span className="text-sm text-text-muted">Libro con el resumen y el detalle de cada factura, con formato.</span>
          </li>
          {/* D3: el resumen en PDF, con encabezado del cliente y del periodo. */}
          <li className="flex flex-col items-start gap-2">
            <BotonEnlace href={urlExportar("pdf")} download variante="secundario" icono={<IconoDescargar size={16} />}>
              Exportar a PDF
            </BotonEnlace>
            <span className="text-sm text-text-muted">El resumen listo para imprimir o enviar al cliente.</span>
          </li>
          {/* D1: una tabla con una fila por factura, para importar a otros programas. */}
          <li className="flex flex-col items-start gap-2">
            <BotonEnlace href={urlExportar()} download variante="secundario" icono={<IconoDescargar size={16} />}>
              Exportar a CSV
            </BotonEnlace>
            <span className="text-sm text-text-muted">Una fila por factura, para importar a otro programa.</span>
          </li>
        </ul>
      </Tarjeta>

      {/* D4: cerrar el periodo (solo administrador y contador, y sin facturas por revisar), paso por paso. */}
      {puedeEditar && (
        <CerrarPeriodo
          satPendientes={satPendientes}
          horasSat={horasSat}
          clienteId={cliente.id}
          cliente={cliente.razonSocial}
          mesAnio={periodo.mesAnio}
          nombreMes={mes}
          estado={periodo.estado}
          pendientes={pendientes}
          porRevisar={periodo.conteo.porRevisar}
          porConfirmar={periodo.conteo.porConfirmar}
          motivoNoCerrar={cierre.ok ? undefined : cierre.motivo}
          facturas={periodo.facturas}
          incluidas={resumen.incluidas}
          fuera={excluidas.length}
          cifras={[
            { etiqueta: "Ingresos", valor: pesos(totales.ingresos) },
            { etiqueta: "Gastos", valor: pesos(totales.gastos) },
            { etiqueta: "IVA trasladado", valor: pesos(totales.ivaTrasladado) },
            { etiqueta: "IVA acreditable", valor: pesos(totales.ivaAcreditable) },
          ]}
        />
      )}
      {!puedeEditar && abierto && (
        <Aviso tono="info" titulo="Solo consulta">
          <p className="m-0">El resumen puede consultarse y exportarse. El cierre corresponde al administrador o al contador.</p>
        </Aviso>
      )}

      {!abierto ? (
        <SiguientePaso
          listo
          texto={`${mayuscula(mes)} está cerrado`}
          detalle="Sigue con otro mes de este cliente o con el resumen de otro cliente."
          href={`/clientes/${cliente.id}/periodos`}
          etiqueta="Ver los periodos del cliente"
        />
      ) : pendientes > 0 ? (
        <SiguientePaso
          texto={pendientes === 1 ? `Revisar la factura pendiente de ${mes}` : `Revisar las ${pendientes} facturas pendientes de ${mes}`}
          detalle="Cuando todas estén aprobadas o rechazadas podrá cerrarse el periodo."
          href={urlBandeja}
          etiqueta="Ir a la bandeja de revisión"
        />
      ) : puedeEditar ? (
        <SiguientePaso
          texto={`Cerrar el periodo de ${mes}`}
          detalle="Ya no hay facturas pendientes: restan la consulta al SAT, la exportación y el cierre en el asistente superior."
          href="#cerrar-periodo"
          etiqueta="Ir a cerrar el periodo"
        />
      ) : (
        <SiguientePaso
          texto="El periodo está listo para cerrarse"
          detalle="Debe avisarse al administrador o al contador, quienes pueden cerrarlo."
        />
      )}
    </AppShell>
  );
}
