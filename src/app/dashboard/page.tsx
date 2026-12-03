import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { IconoBuscar, IconoCarpeta, IconoCheckCirculo, IconoFlechaDerecha } from "@/components/Iconos";
import { Aviso } from "@/components/ui/Aviso";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import { CampoTexto } from "@/components/ui/Campo";
import { FechaHora } from "@/components/FechaHora";
import { Insignia } from "@/components/ui/Insignia";
import { EncabezadoPagina, EstadoVacio } from "@/components/ui/Pagina";
import { Fila, Tabla, Td, Th, ThAcciones } from "@/components/ui/Tabla";
import { RejillaCifras, Tarjeta, TarjetaCifra } from "@/components/ui/Tarjeta";
import { NOMBRE_APP } from "@/lib/config";
import { TablaAciertos } from "@/components/TablaAciertos";
import { getAciertos } from "@/lib/aciertos-datos";
import { getFacturasConAlerta } from "@/lib/alertas-datos";
import { getArchivosSinCliente, getClientes, getCoberturaPendiente, getPerfil } from "@/lib/datos";
import { contarPorCliente } from "@/lib/faltantes";
import { getFaltantes } from "@/lib/faltantes-datos";
import type { Cliente } from "@/lib/types";

export const metadata = { title: `Tablero · ${NOMBRE_APP}` };

// Mes en curso en hora del centro de México, por ejemplo "diciembre 2026".
const mesEnCurso = () =>
  new Intl.DateTimeFormat("es-MX", { month: "long", year: "numeric", timeZone: "America/Mexico_City" })
    .format(new Date())
    .replace(" de ", " ");

// Saludo según la hora en el centro de México.
const saludo = () => {
  const hora = Number(new Intl.DateTimeFormat("es-MX", { hour: "numeric", hour12: false, timeZone: "America/Mexico_City" }).format(new Date()));
  return hora < 12 ? "Buenos días" : hora < 19 ? "Buenas tardes" : "Buenas noches";
};

// Una etapa del trabajo con sus cifras: el título dice en qué momento del flujo estás.
function EtapaTablero({ numero, titulo, descripcion, children }: { numero: string; titulo: string; descripcion: string; children: React.ReactNode }) {
  return (
    <section aria-label={titulo} className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-small font-bold text-accent-soft-text">
          {numero}
        </span>
        <div className="flex flex-col">
          <h2 className="m-0 text-subtitle font-semibold">{titulo}</h2>
          <p className="m-0 text-sm text-text-muted">{descripcion}</p>
        </div>
      </div>
      <RejillaCifras etiqueta={titulo}>{children}</RejillaCifras>
    </section>
  );
}

const cuantos = (n: number, uno: string, varios: string) => (n === 1 ? `1 ${uno}` : `${n.toLocaleString("es-MX")} ${varios}`);

const sinAcentos = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

type Tarea = { clave: string; urgencia: "error" | "aviso" | "info"; texto: string; detalle: string; href: string; etiqueta: string };

// Color del número de cada tarea según su urgencia (el texto en blanco cumple el contraste en los tres).
const NUMERO_TAREA: Record<Tarea["urgencia"], string> = { error: "bg-danger", aviso: "bg-warn", info: "bg-info" };

// Destino de un pendiente: si es de un solo cliente, su ficha; si son varios, la tabla de clientes de esta página.
const destino = (clientes: Cliente[], campo: "sinLeer" | "conError" | "faltantes", ruta: (c: Cliente) => string) => {
  const con = clientes.filter((c) => c[campo] > 0);
  return { href: con.length === 1 ? ruta(con[0]) : "#clientes", unico: con.length === 1 ? con[0] : undefined, cuantos: con.length };
};

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const perfil = await getPerfil();
  const [clientesBase, sinCliente, { faltantes, fallos }] = await Promise.all([getClientes(), getArchivosSinCliente(), getFaltantes()]);
  // T17: facturas por revisar con alertas o con emisor en la lista 69-B. Si falla, el tablero se muestra sin ellas.
  const alertas = await getFacturasConAlerta().catch(() => null);
  const aciertos = await getAciertos(); // T22
  const propuestas = await getCoberturaPendiente().catch(() => null); // 9.3
  const delCliente = (lista: { clienteId: string }[], id: string) => lista.filter((f) => f.clienteId === id).length;
  // I1: la cuenta de faltantes de cada cliente sale de los detectores (src/lib/faltantes-datos.ts).
  const faltantesPorCliente = contarPorCliente(faltantes);
  const clientes = clientesBase.map((c) => ({ ...c, faltantes: faltantesPorCliente.get(c.id) ?? 0 }));

  const total = {
    sinLeer: clientes.reduce((s, c) => s + c.sinLeer, 0),
    porRevisar: clientes.reduce((s, c) => s + c.porRevisar, 0),
    conError: clientes.reduce((s, c) => s + c.conError, 0),
    faltantes: clientes.reduce((s, c) => s + c.faltantes, 0),
    sinCliente: sinCliente.length,
  };
  const aSinLeer = destino(clientes, "sinLeer", (c) => `/clientes/${c.id}#archivos`);
  const aConError = destino(clientes, "conError", (c) => `/clientes/${c.id}?estado=error#archivos`);
  const aFaltantes = destino(clientes, "faltantes", (c) => `/clientes/${c.id}/faltantes`);
  const donde = (d: { unico?: Cliente; cuantos: number }) =>
    d.unico ? `De ${d.unico.razonSocial}.` : `De ${cuantos(d.cuantos, "cliente", "clientes")}, señalados en la tabla inferior.`;

  // Qué hacer hoy, en el orden del proceso: primero lo que no se pudo recibir o leer, luego revisar, luego pedir lo que falta.
  const tareas: Tarea[] = [];
  if (total.conError > 0) {
    tareas.push({
      clave: "error",
      urgencia: "error",
      texto: `Resolver ${cuantos(total.conError, "archivo con error", "archivos con error")}`,
      detalle: `No se pudieron leer. ${donde(aConError)} Cada archivo indica el motivo.`,
      href: aConError.href,
      etiqueta: aConError.unico ? "Ver los archivos con error" : "Ver en qué clientes",
    });
  }
  if (total.sinCliente > 0) {
    tareas.push({
      clave: "sin-cliente",
      urgencia: "aviso",
      texto: `Asignar ${cuantos(total.sinCliente, "factura sin cliente", "facturas sin cliente")}`,
      detalle: "Su RFC no coincide con ningún cliente dado de alta. El motivo se indica en la bandeja de entrada.",
      href: "/entrada",
      etiqueta: "Ir a la bandeja de entrada",
    });
  }
  if (total.porRevisar > 0) {
    tareas.push({
      clave: "revisar",
      urgencia: "aviso",
      texto: `Revisar ${cuantos(total.porRevisar, "factura pendiente", "facturas pendientes")}`,
      detalle: "Ya se leyeron y esperan aprobación. Ninguna entra al resumen sin aprobarse.",
      href: "/bandeja",
      etiqueta: "Ir a la bandeja de revisión",
    });
  }
  if (total.sinLeer > 0) {
    tareas.push({
      clave: "sin-leer",
      urgencia: "info",
      texto: `Dar seguimiento a ${cuantos(total.sinLeer, "archivo sin leer", "archivos sin leer")}`,
      detalle: `Están recibidos o en lectura. ${donde(aSinLeer)} Si alguno no avanza, puede usarse "Reintentar" en su fila.`,
      href: aSinLeer.href,
      etiqueta: aSinLeer.unico ? "Ver sus archivos" : "Ver en qué clientes",
    });
  }
  if (total.faltantes > 0) {
    tareas.push({
      clave: "faltantes",
      urgencia: "info",
      texto: `Solicitar ${cuantos(total.faltantes, "documento faltante", "documentos faltantes")}`,
      detalle: `${donde(aFaltantes)} La lista de faltantes de cada cliente incluye el aviso listo para enviarse.`,
      href: aFaltantes.href,
      etiqueta: aFaltantes.unico ? "Ver sus faltantes" : "Ver en qué clientes",
    });
  }

  // Buscador de la tabla: por nombre o RFC, sin distinguir mayúsculas ni acentos.
  const busqueda = (q ?? "").trim();
  const visibles = busqueda
    ? clientes.filter((c) => sinAcentos(`${c.razonSocial} ${c.rfc}`).includes(sinAcentos(busqueda)))
    : clientes;
  const puedeCrear = perfil?.rol === "administrador" || perfil?.rol === "contador";

  return (
    <AppShell active="/dashboard">
      <EncabezadoPagina
        contexto={`${perfil?.despacho || "Sin despacho"} · Mes en curso: ${mesEnCurso()}`}
        titulo={perfil?.nombre ? `${saludo()}, ${perfil.nombre.split(/\s+/)[0]}` : "Tablero"}
        descripcion="Resumen del trabajo pendiente con las facturas de los clientes y orden sugerido para atenderlo."
        acciones={<FechaHora inicial={new Date().toISOString()} />}
      />

      {fallos.length > 0 && (
        <Aviso tono="aviso" titulo="La cuenta de faltantes está incompleta">
          No se pudo consultar una parte ({fallos.join(", ")}). Conviene volver a cargar la página en unos minutos; si persiste, debe avisarse al administrador.
        </Aviso>
      )}

      {/* La historia del día, en el orden del trabajo: qué hacer → recibir → revisar → vigilar → clientes. */}
      {tareas.length > 0 ? (
        <section aria-labelledby="titulo-hoy" className="overflow-hidden rounded-card border-2 border-accent bg-accent-tint shadow-pop">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-accent px-5 py-3.5 text-white">
            <h2 id="titulo-hoy" className="m-0 text-title font-bold">Qué hacer hoy</h2>
            <p className="m-0 text-sm">Orden sugerido: lo primero es lo más urgente.</p>
          </div>
          <ol className="m-0 flex list-none flex-col divide-y divide-border p-0">
            {tareas.map((t, i) => (
              <li key={t.clave} className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 ${i === 0 ? "bg-surface py-5" : ""}`}>
                <span
                  aria-hidden="true"
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-body font-bold text-white ${NUMERO_TAREA[t.urgencia]}`}
                >
                  {i + 1}
                </span>
                <div className="flex min-w-[200px] flex-1 flex-col items-start gap-0.5">
                  {i === 0 && <Insignia tono={t.urgencia}>Prioridad 1</Insignia>}
                  <span className={`font-semibold ${i === 0 ? "text-subtitle" : "text-body"}`}>{t.texto}</span>
                  <span className="text-sm text-text-muted">{t.detalle}</span>
                </div>
                <BotonEnlace href={t.href} variante={i === 0 ? "primario" : "secundario"} tamano="sm" iconoFinal={<IconoFlechaDerecha size={16} />}>
                  {t.etiqueta}
                </BotonEnlace>
              </li>
            ))}
          </ol>
        </section>
      ) : (
        clientes.length > 0 && (
          <Tarjeta titulo="Qué hacer hoy">
            <EstadoVacio
              compacto
              tono="exito"
              icono={<IconoCheckCirculo size={22} />}
              titulo="Todo está al día"
              descripcion="No hay pendientes con las facturas de los clientes. Las nuevas aparecerán aquí."
              accion={<BotonEnlace href="/resumen" variante="secundario">Ir al resumen del periodo</BotonEnlace>}
            />
          </Tarjeta>
        )
      )}

      <EtapaTablero numero="1" titulo="Recibir" descripcion="Archivos recibidos de los clientes y resultado de su lectura.">
        <TarjetaCifra
          etiqueta="Archivos sin leer"
          valor={total.sinLeer}
          tono={total.sinLeer > 0 ? "aviso" : "neutro"}
          nota={total.sinLeer > 0 ? "Recibidos o en lectura" : "Todo lo recibido ya se leyó"}
          href={total.sinLeer > 0 ? aSinLeer.href : undefined}
        />
        <TarjetaCifra
          etiqueta="Con error"
          valor={total.conError}
          tono={total.conError > 0 ? "error" : "neutro"}
          nota={total.conError > 0 ? "El motivo está en cada cliente" : "Todo se pudo leer"}
          href={total.conError > 0 ? aConError.href : undefined}
        />
        <TarjetaCifra
          etiqueta="Sin cliente"
          valor={total.sinCliente}
          tono={total.sinCliente > 0 ? "aviso" : "neutro"}
          nota={total.sinCliente > 0 ? "Su RFC no coincide con ningún cliente" : "Todo tiene cliente"}
          href="/entrada"
        />
      </EtapaTablero>

      <EtapaTablero numero="2" titulo="Revisar" descripcion="Facturas por decidir, documentos por solicitar y casos que requieren atención.">
        <TarjetaCifra
          etiqueta="Por revisar o confirmar"
          valor={total.porRevisar}
          tono={total.porRevisar > 0 ? "aviso" : "neutro"}
          nota={total.porRevisar > 0 ? "Esperan aprobación" : "No hay facturas pendientes"}
          href="/bandeja"
        />
        {/* I1: PDF sin XML, CFDI relacionados sin su original y PPD sin complemento de pago (docs/19-faltantes-avisos-y-anomalias.md). */}
        <TarjetaCifra
          etiqueta="Faltantes"
          valor={total.faltantes}
          tono={total.faltantes > 0 ? "aviso" : "neutro"}
          nota={total.faltantes > 0 ? "Documentos por pedir al cliente" : "No falta ningún documento"}
          href={total.faltantes > 0 ? aFaltantes.href : undefined}
        />
        {alertas && (
          <>
            <TarjetaCifra
              etiqueta="Con alertas"
              valor={alertas.anomalias.length}
              tono={alertas.anomalias.length > 0 ? "aviso" : "neutro"}
              nota="Monto atípico, repetida o efectivo sobre el límite"
              href={alertas.anomalias.length > 0 ? "/bandeja?alerta=anomalias" : undefined}
            />
            <TarjetaCifra
              etiqueta="Emisores en la lista 69-B"
              valor={alertas.lista69b.length}
              tono={alertas.lista69b.length > 0 ? "aviso" : "neutro"}
              nota="Facturas por revisar de esos emisores"
              href={alertas.lista69b.length > 0 ? "/bandeja?alerta=69b" : undefined}
            />
          </>
        )}
      </EtapaTablero>

      {alertas && (alertas.anomalias.length > 0 || alertas.lista69b.length > 0) && (
        <Tarjeta titulo="Alertas por cliente">
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-sm">
            {clientes
              .filter((c) => delCliente(alertas.anomalias, c.id) + delCliente(alertas.lista69b, c.id) > 0)
              .map((c) => (
                <li key={c.id} className="flex flex-wrap gap-x-3">
                  <span className="font-semibold">{c.razonSocial}</span>
                  <Link href={`/bandeja?cliente=${c.id}&alerta=anomalias`}>Con alertas: {delCliente(alertas.anomalias, c.id)}</Link>
                  <Link href={`/bandeja?cliente=${c.id}&alerta=69b`}>Lista 69-B: {delCliente(alertas.lista69b, c.id)}</Link>
                </li>
              ))}
          </ul>
        </Tarjeta>
      )}

      <Tarjeta
        id="clientes"
        titulo="Pendientes por cliente"
        descripcion="Cada cliente da acceso a sus archivos. El número de faltantes lleva a la lista para solicitarlos."
        relleno={false}
      >
        {clientes.length === 0 ? (
          <EstadoVacio
            icono={<IconoCarpeta size={22} />}
            titulo="Aún no hay clientes"
            descripcion={
              puedeCrear
                ? "El alta del primer cliente permite comenzar a recibir sus facturas."
                : "Los clientes aparecerán aquí cuando el administrador o el contador los den de alta y los asignen."
            }
            accion={puedeCrear ? <BotonEnlace href="/clientes">Agregar el primer cliente</BotonEnlace> : undefined}
          />
        ) : (
          <>
            <form action="/dashboard#clientes" method="get" role="search" className="flex flex-wrap items-end gap-2 border-b border-border px-5 py-4">
              <CampoTexto
                id="buscar-cliente"
                name="q"
                type="search"
                etiqueta="Buscar cliente"
                placeholder="Nombre o RFC"
                defaultValue={busqueda}
                claseCampo="w-full sm:w-[280px]"
              />
              <Boton type="submit" variante="secundario" icono={<IconoBuscar size={16} />}>
                Buscar
              </Boton>
              {busqueda && (
                <BotonEnlace href="/dashboard#clientes" variante="sutil">
                  Quitar búsqueda
                </BotonEnlace>
              )}
            </form>
            {visibles.length === 0 ? (
              <EstadoVacio
                compacto
                icono={<IconoBuscar size={22} />}
                titulo={`Ningún cliente coincide con "${busqueda}"`}
                descripcion="Conviene verificar la escritura del nombre o del RFC."
                accion={
                  <BotonEnlace href="/dashboard#clientes" variante="secundario">
                    Quitar búsqueda
                  </BotonEnlace>
                }
              />
            ) : (
              <Tabla etiqueta="Pendientes por cliente" minAncho={780}>
                <thead>
                  <tr>
                    <Th>Cliente</Th>
                    <Th>RFC</Th>
                    <Th alinear="derecha">Sin leer</Th>
                    <Th alinear="derecha">Por revisar o confirmar</Th>
                    <Th alinear="derecha">Con error</Th>
                    <Th alinear="derecha">Faltantes</Th>
                    <Th>Situación</Th>
                    <ThAcciones />
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((c) => {
                    const pendientes = c.sinLeer + c.porRevisar + c.conError + c.faltantes;
                    return (
                      <Fila key={c.id}>
                        <Td>
                          <span className="flex flex-wrap items-center gap-2">
                            <Link href={`/clientes/${c.id}`} className="font-semibold text-text hover:text-accent-hover">
                              {c.razonSocial}
                            </Link>
                            {c.activo === false && <Insignia tono="neutro">Inactivo</Insignia>}
                          </span>
                        </Td>
                        <Td mono>{c.rfc}</Td>
                        <Td alinear="derecha" numero atenuada={c.sinLeer === 0}>{c.sinLeer}</Td>
                        <Td alinear="derecha" numero atenuada={c.porRevisar === 0}>{c.porRevisar}</Td>
                        <Td alinear="derecha" numero atenuada={c.conError === 0}>
                          {c.conError > 0 ? (
                            <Link
                              href={`/clientes/${c.id}?estado=error#archivos`}
                              className="inline-flex min-h-10 items-center font-semibold"
                              aria-label={`${cuantos(c.conError, "archivo con error", "archivos con error")} de ${c.razonSocial}: ver cuáles`}
                            >
                              {c.conError}
                            </Link>
                          ) : (
                            c.conError
                          )}
                        </Td>
                        <Td alinear="derecha" numero atenuada={c.faltantes === 0}>
                          {c.faltantes > 0 ? (
                            <Link
                              href={`/clientes/${c.id}/faltantes`}
                              className="inline-flex min-h-10 items-center font-semibold"
                              aria-label={`${cuantos(c.faltantes, "faltante", "faltantes")} de ${c.razonSocial}: ver la lista y avisar al cliente`}
                            >
                              {c.faltantes}
                            </Link>
                          ) : (
                            c.faltantes
                          )}
                        </Td>
                        <Td>
                          {pendientes === 0 ? (
                            <Insignia tono="exito">Al día</Insignia>
                          ) : (
                            <Insignia tono={c.conError > 0 ? "error" : "aviso"}>
                              {cuantos(pendientes, "pendiente", "pendientes")}
                            </Insignia>
                          )}
                        </Td>
                        <Td alinear="derecha">
                          <BotonEnlace
                            href={`/clientes/${c.id}`}
                            variante="secundario"
                            tamano="sm"
                            aria-label={`Abrir la ficha de ${c.razonSocial}`}
                          >
                            Abrir
                          </BotonEnlace>
                        </Td>
                      </Fila>
                    );
                  })}
                </tbody>
              </Tabla>
            )}
          </>
        )}
      </Tarjeta>

      <details className="group rounded-card border border-border bg-surface shadow-card">
        <summary className="flex min-h-12 cursor-pointer flex-wrap items-center justify-between gap-x-3 px-5 py-3">
          <span className="text-subtitle font-semibold">Qué tan bien propone el sistema</span>
          <span className="text-small text-text-muted">Categorías propuestas que se aprobaron sin corregir</span>
        </summary>
        <div className="border-t border-border p-4">
      {propuestas && propuestas.conceptos > 0 && (
        <p className="m-0 mb-3 text-sm text-text-muted">
          Conceptos por revisar con categoría propuesta: <strong className="text-text">{propuestas.conCategoria} de {propuestas.conceptos} ({propuestas.porcentaje} %)</strong>.
          Confianza alta: {propuestas.porNivel.alta}; media: {propuestas.porNivel.media}; baja: {propuestas.porNivel.baja}.{" "}
          <a href="/bandeja?confianza=baja" className="font-semibold text-accent-soft-text underline">Ver las facturas de confianza baja</a>
        </p>
      )}
      <TablaAciertos filas={aciertos.filter((f) => f.origen === "todas").slice(0, 12)} clientes={new Map(clientes.map((c) => [c.id, c.razonSocial]))} />
        </div>
      </details>
    </AppShell>
  );
}
