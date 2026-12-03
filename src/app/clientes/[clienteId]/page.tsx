import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { BuscadorUuid, ResultadosUuid } from "@/components/BuscadorUuid";
import { IconoCarpeta, IconoDescargar, IconoFiltro, IconoFlechaDerecha, IconoSubir } from "@/components/Iconos";
import { Paginacion } from "@/components/Paginacion";
import { Aviso } from "@/components/ui/Aviso";
import { AyudaTermino } from "@/components/ui/Ayuda";
import { BotonEnlace } from "@/components/ui/Boton";
import { Insignia, InsigniaEstado } from "@/components/ui/Insignia";
import { EtiquetaConfianza } from "@/components/EtiquetaConfianza";
import { getConfianzaDeArchivos } from "@/lib/confianza-datos";
import { EncabezadoPagina, EstadoVacio } from "@/components/ui/Pagina";
import { RecorridoProceso, SiguientePaso } from "@/components/ui/Recorrido";
import { Fila, Tabla, Td, Th } from "@/components/ui/Tabla";
import { RejillaCifras, Tarjeta, TarjetaCifra } from "@/components/ui/Tarjeta";
import { TarjetaArchivo } from "@/components/ui/TarjetaArchivo";
import { interpretarBusquedaUuid } from "@/lib/busqueda";
import { leerPagina } from "@/lib/paginacion";
import { NOMBRE_APP } from "@/lib/config";
import {
  buscarFacturasPorUuid,
  getArchivos,
  getCategorias,
  getCategoriasDeCliente,
  getCliente,
  getClientes,
  ESTADOS_ARCHIVO,
  type FiltrosArchivos,
  getEnlaceEnvio,
  getPerfil,
  getPeriodosCliente,
  getResumenCategoriasCliente,
  LIMITE_RESULTADOS_UUID,
  TIPOS_ARCHIVO,
} from "@/lib/datos";
import { dinero, fechaHoraMx, nombreMes } from "@/lib/formato";
import { CategoriasDelCliente, EditarCliente, ReconsultarPeriodo } from "./AjustesCliente";
import { FiltrosArchivos as BarraFiltrosArchivos } from "./FiltrosArchivos";
import { EnlaceEnvio } from "./EnlaceEnvio";
import { CorreoEntrante } from "./CorreoEntrante";
import { CompletarDesdeXml } from "./CompletarDesdeXml";
import { PestanasCliente } from "./PestanasCliente";
import { ReintentarLectura } from "./ReintentarLectura";
import { SubirArchivos } from "./SubirArchivos";
import { VerArchivo } from "./VerArchivo";
import { VistaPreviaRapida } from "./VistaPreviaRapida";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ clienteId: string }>;
}) {
  const { clienteId } = await params;
  const cliente = await getCliente(clienteId);
  return { title: `${cliente?.razonSocial ?? "Cliente"} · ${NOMBRE_APP}` };
}

const cuantos = (n: number, uno: string, varios: string) => (n === 1 ? `1 ${uno}` : `${n} ${varios}`);

const pesos = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });

export default async function ClienteDetallePage({
  params,
  searchParams,
}: {
  params: Promise<{ clienteId: string }>;
  searchParams: Promise<{ uuid?: string; pagina?: string; estado?: string; tipo?: string; orden?: string; vista?: string }>;
}) {
  const { clienteId } = await params;
  const { uuid, pagina, estado, tipo, orden, vista: vistaPedida } = await searchParams;
  const cliente = await getCliente(clienteId);
  if (!cliente) notFound();
  // La ficha se reparte en secciones (?vista=): Archivos (por defecto), Recibir facturas y Ajustes y datos.
  const vista = vistaPedida === "recibir" || vistaPedida === "ajustes" ? vistaPedida : "archivos";
  // Búsqueda por folio fiscal (B1), solo entre las facturas de este cliente.
  const textoBusqueda = (uuid ?? "").trim();
  const busqueda = interpretarBusquedaUuid(textoBusqueda);
  const buscando = busqueda.tipo === "completo" || busqueda.tipo === "fragmento";
  const resultadosUuid = buscando ? await buscarFacturasPorUuid(busqueda, cliente.id) : [];
  // B4: de 10 en 10, los más recientes primero.
  // B2: filtros de la lista de archivos; lo que no es válido se ignora.
  const filtrosArchivos: FiltrosArchivos = {
    estado: (ESTADOS_ARCHIVO as readonly string[]).includes(estado ?? "") ? (estado as FiltrosArchivos["estado"]) : undefined,
    tipo: (TIPOS_ARCHIVO as readonly string[]).includes(tipo ?? "") ? (tipo as FiltrosArchivos["tipo"]) : undefined,
    antiguos: orden === "antiguos" || undefined,
  };
  const { archivos, pagina: paginaArchivos } = await getArchivos(clienteId, leerPagina(pagina), filtrosArchivos);
  const confianzas = await getConfianzaDeArchivos(archivos.map((a) => a.id)); // T5
  const resumen = await getResumenCategoriasCliente(clienteId);
  const perfil = await getPerfil();
  const puedeEditar = perfil?.rol === "administrador" || perfil?.rol === "contador";
  // El token solo se entrega a quien puede regenerarlo; auxiliares no lo ven.
  const enlace = puedeEditar ? await getEnlaceEnvio(cliente.id) : null;
  const categoriasCliente = puedeEditar ? await getCategoriasDeCliente(cliente.id) : [];
  const categoriasDespacho = puedeEditar ? await getCategorias() : []; // T16: destinos al borrar
  // C8: la consulta al SAT es por periodo abierto; aquí se ofrece el más reciente.
  const periodoAbierto = puedeEditar
    ? (await getPeriodosCliente(cliente.id)).find((p) => p.estado === "abierto")
    : undefined;
  // Pendientes del cliente (los mismos conteos del tablero), para las cifras y el "Siguiente paso".
  const pendientes = (await getClientes()).find((c) => c.id === cliente.id);
  const sinLeer = pendientes?.sinLeer ?? 0;
  const porRevisar = pendientes?.porRevisar ?? 0;
  const conError = pendientes?.conError ?? 0;

  const base = `/clientes/${cliente.id}`;
  const conFiltros = Boolean(filtrosArchivos.estado || filtrosArchivos.tipo);
  const sinArchivos = paginaArchivos.total === 0 && !conFiltros;

  return (
    <AppShell active="/clientes">
      <EncabezadoPagina
        migas={[{ etiqueta: "Clientes", href: "/clientes" }, { etiqueta: cliente.razonSocial }]}
        titulo={cliente.razonSocial}
        descripcion="Archivos del cliente, formas de recibir sus facturas y pendientes por atender."
        acciones={
          vista !== "recibir" ? (
            <BotonEnlace href={`${base}?vista=recibir`} icono={<IconoSubir size={16} />}>
              Subir facturas
            </BotonEnlace>
          ) : undefined
        }
      >
        <span className="font-mono">{cliente.rfc}</span>
        {cliente.activo === false && <Insignia tono="neutro">Inactivo</Insignia>}
      </EncabezadoPagina>

      <RecorridoProceso
        actual="leer"
        enlaces={{ revisar: `/bandeja?cliente=${cliente.id}`, resumir: `/resumen?cliente=${cliente.id}`, cerrar: `/resumen?cliente=${cliente.id}` }}
      />

      {cliente.activo === false && (
        <Aviso tono="aviso" titulo="Cliente desactivado">
          No recibe facturas nuevas por la bandeja de entrada ni por su enlace de envío. Lo ya recibido se conserva.
          {puedeEditar && " Se reactiva al marcar \"Cliente activo\" en \"Ajustes y datos\"."}
        </Aviso>
      )}

      <PestanasCliente clienteId={cliente.id} activa={vista} conAjustes={puedeEditar} />

      {vista === "archivos" && (
        <>
          <RejillaCifras etiqueta="Pendientes de este cliente">
            <TarjetaCifra
              etiqueta="Archivos sin leer"
              valor={sinLeer}
              tono={sinLeer > 0 ? "aviso" : "neutro"}
              nota={sinLeer > 0 ? "Recibidos o en lectura" : "Todo lo recibido ya se leyó"}
            />
            <TarjetaCifra
              etiqueta="Por revisar o confirmar"
              valor={porRevisar}
              tono={porRevisar > 0 ? "aviso" : "neutro"}
              nota={porRevisar > 0 ? "Esperan aprobación en la bandeja" : "No hay facturas por revisar"}
              href={`/bandeja?cliente=${cliente.id}`}
            />
            <TarjetaCifra
              etiqueta="Con error"
              valor={conError}
              tono={conError > 0 ? "error" : "neutro"}
              nota={conError > 0 ? "El motivo está junto a cada archivo" : "Todo se pudo leer"}
              href={conError > 0 ? `${base}?estado=error#archivos` : undefined}
            />
          </RejillaCifras>

          <Tarjeta
            id="archivos"
            titulo="Archivos del cliente"
            descripcion="Archivos recibidos de este cliente, con su estado. Cada uno muestra los datos leídos al abrirlo."
            relleno={false}
          >
            {sinArchivos && !buscando ? (
              <EstadoVacio
                icono={<IconoCarpeta size={22} />}
                titulo="Aún no hay archivos de este cliente"
                descripcion="Las facturas pueden cargarse en XML, PDF o foto, o recibirse del cliente mediante un enlace o un correo."
                accion={
                  <BotonEnlace href={`${base}?vista=recibir`} icono={<IconoSubir size={16} />}>
                    Subir las primeras facturas
                  </BotonEnlace>
                }
              />
            ) : (
              <>
                <div className="flex flex-col gap-4 border-b border-border px-5 py-4">
                  <BuscadorUuid
                    accion={`/clientes/${cliente.id}#archivos`}
                    valor={textoBusqueda}
                    error={busqueda.tipo === "invalida" ? busqueda.error : undefined}
                  />
                  {!buscando && <BarraFiltrosArchivos clienteId={cliente.id} filtros={filtrosArchivos} />}
                </div>
                {buscando ? (
                  <div className="p-4">
                    <ResultadosUuid
                      resultados={resultadosUuid}
                      busqueda={textoBusqueda.toUpperCase()}
                      limite={LIMITE_RESULTADOS_UUID}
                      mostrarCliente={false}
                    />
                  </div>
                ) : archivos.length === 0 ? (
                  <EstadoVacio
                    compacto
                    icono={<IconoFiltro size={22} />}
                    titulo={conFiltros ? "Ningún archivo coincide con estos filtros" : "No hay archivos en esta página"}
                    descripcion={conFiltros ? "Al quitar los filtros se muestran todos los archivos del cliente." : undefined}
                    accion={
                      <BotonEnlace href={`${base}#archivos`} variante="secundario">
                        {conFiltros ? "Quitar filtros" : "Volver al inicio de la lista"}
                      </BotonEnlace>
                    }
                  />
                ) : (
                  <>
                    <ul aria-label="Archivos del cliente" className="m-0 flex list-none flex-col divide-y divide-border-row p-0">
                      {archivos.map((a) => {
                        const conDetalle = a.tipo === "xml" || a.tipo === "pdf" || a.tipo === "imagen"; // la foto leída se confirma en su detalle (E6)
                        const hrefDetalle = conDetalle ? `/clientes/${cliente.id}/archivos/${a.id}` : undefined;
                        return (
                          <li key={a.id}>
                            <TarjetaArchivo
                              nombre={a.nombre}
                              tipo={a.tipo}
                              estado={a.estado}
                              href={hrefDetalle}
                              aviso={a.estado === "cancelada" ? undefined : (a.motivoError ?? undefined)}
                              detalle={
                                <span className="flex flex-col gap-1">
                                  <span>Recibido el {fechaHoraMx(a.recibidoEn)}</span>
                                  {a.estado === "cancelada" && <span>Cancelada ante el SAT: no entra a los resúmenes.</span>}
                                  <EtiquetaConfianza
                                    info={confianzas.get(a.id)}
                                    porConfirmar={a.factura?.estadoRevision === "por_confirmar"}
                                  />
                                  {a.factura && (
                                    <>
                                      <span>
                                        {a.factura.emisor} → {a.factura.receptor} ·{" "}
                                        <span className="font-mono text-text">{dinero(a.factura.total, a.factura.moneda)}</span>
                                      </span>
                                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                        <span className="font-mono break-all">{a.factura.uuid}</span>
                                        <InsigniaEstado tipo="sat" estado={a.factura.estadoSat} />
                                      </span>
                                    </>
                                  )}
                                </span>
                              }
                              acciones={
                                <>
                                  {a.tipo !== "zip" && (
                                    <VistaPreviaRapida ruta={a.ruta} nombre={a.nombre} tipo={a.tipo} hrefDetalle={hrefDetalle} />
                                  )}
                                  {hrefDetalle ? (
                                    <BotonEnlace href={hrefDetalle} variante="secundario" tamano="sm" aria-label={`Abrir el detalle de ${a.nombre}`}>
                                      Abrir
                                    </BotonEnlace>
                                  ) : (
                                    <VerArchivo ruta={a.ruta} nombre={a.nombre} etiqueta="Abrir" />
                                  )}
                                  {a.tipo === "xml" && !a.factura && ["error", "recibido", "leyendo"].includes(a.estado) && (
                                    <ReintentarLectura archivoId={a.id} nombre={a.nombre} />
                                  )}
                                </>
                              }
                            />
                          </li>
                        );
                      })}
                    </ul>
                    <div className="border-t border-border">
                      <Paginacion
                        ruta={`/clientes/${cliente.id}`}
                        parametros={{ estado: filtrosArchivos.estado, tipo: filtrosArchivos.tipo, orden: filtrosArchivos.antiguos ? "antiguos" : undefined }}
                        pagina={paginaArchivos}
                        ancla="archivos"
                        nombre="archivos"
                      />
                    </div>
                  </>
                )}
              </>
            )}
          </Tarjeta>

          <Tarjeta
            titulo="Por categoría"
            descripcion="Suma por categoría de las facturas aprobadas de este cliente en todos sus meses, antes de impuestos. No incluye las pendientes, rechazadas ni canceladas. Los totales oficiales de cada mes están en el resumen del periodo."
            acciones={
              <>
                <AyudaTermino termino="categoria" etiqueta="¿Qué es una categoría?" alinear="derecha" />
                <BotonEnlace href={`/resumen?cliente=${cliente.id}`} variante="secundario" tamano="sm">
                  Ver el resumen
                </BotonEnlace>
              </>
            }
            relleno={false}
          >
            {resumen.length === 0 ? (
              <EstadoVacio
                compacto
                titulo="Aún no hay facturas aprobadas de este cliente"
                descripcion="El total de cada categoría aparecerá cuando se aprueben facturas en la bandeja de revisión."
                accion={
                  porRevisar > 0 ? (
                    <BotonEnlace href={`/bandeja?cliente=${cliente.id}`} variante="secundario">
                      Ir a la bandeja de revisión
                    </BotonEnlace>
                  ) : undefined
                }
              />
            ) : (
              <Tabla etiqueta="Facturas aprobadas por categoría" minAncho={560}>
                <thead>
                  <tr>
                    <Th>Tipo</Th>
                    <Th>Categoría</Th>
                    <Th alinear="derecha">Facturas</Th>
                    <Th alinear="derecha">Subtotal</Th>
                    <Th alinear="derecha">IVA trasladado</Th>
                  </tr>
                </thead>
                {[...new Set(resumen.map((f) => f.tipo))].map((tipo) => {
                  const filas = resumen.filter((f) => f.tipo === tipo);
                  return (
                    <tbody key={tipo} className="border-t-[16px] border-surface first-of-type:border-t-0">
                      <tr className="bg-surface-muted">
                        <th colSpan={5} scope="rowgroup" className="border-y border-border px-5 py-2.5 text-left text-sm font-semibold">
                          <span className="flex flex-wrap items-center justify-between gap-2">
                            {tipo}
                            <Insignia tono="neutro" icono={false}>{filas.length === 1 ? "1 categoría" : `${filas.length} categorías`}</Insignia>
                          </span>
                        </th>
                      </tr>
                      {filas.map((f) => (
                        <Fila key={`${f.tipo}-${f.categoria}`}>
                          <Td atenuada>{f.tipo}</Td>
                          <Td className="font-semibold">{f.categoria}</Td>
                          <Td alinear="derecha" numero>{f.facturas}</Td>
                          <Td alinear="derecha" numero>{pesos(f.subtotal)}</Td>
                          <Td alinear="derecha" numero>{pesos(f.ivaTrasladado)}</Td>
                        </Fila>
                      ))}
                    </tbody>
                  );
                })}
              </Tabla>
            )}
          </Tarjeta>
        </>
      )}

      {vista === "recibir" && (
        <>
          <Aviso tono="info" titulo="Tres formas de recibir las facturas de este cliente">
            <ol className="m-0 flex list-decimal flex-col gap-1 pl-5">
              <li>Cargarlas desde este equipo (sección inferior).</li>
              <li>Darle al cliente un enlace de envío con contraseña para que suba sus XML.</li>
              <li>Darle una dirección de correo: lo que llegue adjunto entra a su repositorio.</li>
            </ol>
            <span>
              También pueden cargarse sin elegir cliente en la <Link href="/entrada">bandeja de entrada</Link>.
            </span>
          </Aviso>

          <SubirArchivos clienteId={cliente.id} />

          {puedeEditar && <EnlaceEnvio clienteId={cliente.id} enlaceInicial={enlace} />}

          {/* J2: correo dedicado del cliente (solo administrador y contador). */}
          {puedeEditar && <CorreoEntrante clienteId={cliente.id} clienteActivo={cliente.activo ?? true} />}

          {!puedeEditar && (
            <Aviso tono="info" titulo="El enlace de envío y el correo los administran otras personas">
              Solo el administrador o el contador pueden generarlos y compartirlos con el cliente. Este rol puede cargar sus facturas desde aquí.
            </Aviso>
          )}
        </>
      )}

      {vista === "ajustes" &&
        (puedeEditar ? (
          <>
            <Tarjeta titulo="Datos del cliente" descripcion="Nombre del cliente y si continúa recibiendo facturas.">
              <EditarCliente
                clienteId={cliente.id}
                razonSocial={cliente.razonSocial}
                activo={cliente.activo ?? true}
                correo={cliente.correo}
                telefono={cliente.telefono}
              />
            </Tarjeta>

            <Tarjeta
              titulo="Categorías propias"
              descripcion="Categorías exclusivas de este cliente, adicionales a las del despacho."
              acciones={<AyudaTermino termino="deducible" etiqueta="¿Qué es deducible?" alinear="derecha" />}
            >
              <CategoriasDelCliente clienteId={cliente.id} categorias={categoriasCliente} delDespacho={categoriasDespacho} />
            </Tarjeta>

            <Tarjeta
              titulo="Consulta al SAT"
              descripcion="Consulta al SAT sobre la vigencia de las facturas del periodo, para detectar cancelaciones antes del cierre."
              acciones={<AyudaTermino termino="estadoSat" etiqueta="¿Qué es el estado ante el SAT?" alinear="derecha" />}
            >
              {periodoAbierto ? (
                <>
                  <p className="m-0 text-sm text-text-muted">
                    Se consulta el periodo abierto más reciente: {nombreMes(periodoAbierto.mesAnio)}. Para otro periodo, se usa el botón en su <Link href={`/clientes/${cliente.id}/periodos`}>lista de periodos</Link>.
                  </p>
                  <ReconsultarPeriodo clienteId={cliente.id} mesAnio={periodoAbierto.mesAnio} />
                </>
              ) : (
                <p className="m-0 text-sm text-text-muted">
                  El cliente no tiene periodos abiertos: no hay nada que consultar. Un periodo se abre solo al llegar su
                  primera factura.
                </p>
              )}
            </Tarjeta>

            {/* L7 y C9: completar tipo de cambio y complementos de pago de facturas ya guardadas. */}
            <CompletarDesdeXml clienteId={cliente.id} />

            {/* D5 y L5: exportar o eliminar sus datos y retención. */}
            <Tarjeta
              titulo="Exportar o eliminar sus datos"
              descripcion="Plazo de conservación de cinco años, exportación completa y eliminación de los datos del cliente."
            >
              <div>
                <BotonEnlace
                  href={`/clientes/${cliente.id}/datos`}
                  variante="secundario"
                  icono={<IconoDescargar size={16} />}
                  iconoFinal={<IconoFlechaDerecha size={16} />}
                >
                  Ir a los datos del cliente
                </BotonEnlace>
              </div>
            </Tarjeta>
          </>
        ) : (
          <Aviso tono="info" titulo="Solo consulta">
            Los ajustes del cliente (nombre, categorías propias, consulta al SAT y sus datos) los administran el
            administrador o el contador.
          </Aviso>
        ))}

      {conError > 0 ? (
        <SiguientePaso
          texto={`Resolver ${cuantos(conError, "archivo con error", "archivos con error")}`}
          detalle="Cada uno indica el motivo. Un XML puede reintentarse; un archivo dañado debe solicitarse de nuevo al cliente."
          href={`${base}?estado=error#archivos`}
          etiqueta="Ver los archivos con error"
        />
      ) : porRevisar > 0 ? (
        <SiguientePaso
          texto={`Revisar ${cuantos(porRevisar, "factura pendiente", "facturas pendientes")} de este cliente`}
          detalle="En la bandeja de revisión cada una se aprueba, se corrige o se rechaza. Ninguna entra al resumen sin aprobarse."
          href={`/bandeja?cliente=${cliente.id}`}
          etiqueta="Ir a la bandeja de revisión"
        />
      ) : sinArchivos && vista !== "recibir" ? (
        <SiguientePaso
          texto="Cargar las primeras facturas de este cliente"
          detalle="En XML, PDF o foto. También puede recibirlas del cliente mediante un enlace o un correo."
          href={`${base}?vista=recibir`}
          etiqueta="Ir a recibir facturas"
        />
      ) : sinArchivos ? null : sinLeer > 0 ? (
        <SiguientePaso
          texto={`${cuantos(sinLeer, "archivo sigue", "archivos siguen")} sin leer`}
          detalle="Están recibidos o en lectura. Si alguno no avanza, puede usarse &quot;Reintentar&quot; en su fila."
          href={`${base}#archivos`}
          etiqueta="Ver los archivos"
        />
      ) : (
        <SiguientePaso
          listo
          texto="Este cliente no tiene pendientes de lectura ni de revisión"
          detalle="Conviene revisar si falta algún documento o consultar los totales de su periodo."
          href={`/resumen?cliente=${cliente.id}`}
          etiqueta="Ver el resumen del periodo"
        />
      )}
    </AppShell>
  );
}
