import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { IconoResumen, IconoSubir } from "@/components/Iconos";
import { AyudaTermino } from "@/components/ui/Ayuda";
import { BotonEnlace } from "@/components/ui/Boton";
import { InsigniaEstado } from "@/components/ui/Insignia";
import { EncabezadoPagina, EstadoVacio } from "@/components/ui/Pagina";
import { RecorridoProceso, SiguientePaso } from "@/components/ui/Recorrido";
import { Fila, Tabla, Td, Th, ThAcciones } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { NOMBRE_APP } from "@/lib/config";
import { getCliente, getPerfil, getPeriodosCliente } from "@/lib/datos";
import { nombreMes } from "@/lib/formato";
import { PestanasCliente } from "../PestanasCliente";

export async function generateMetadata({ params }: { params: Promise<{ clienteId: string }> }) {
  const { clienteId } = await params;
  const cliente = await getCliente(clienteId);
  return { title: `Periodos · ${cliente?.razonSocial ?? "Cliente"} · ${NOMBRE_APP}` };
}

const fechaCorta = (iso: string) =>
  new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Mexico_City" });

// Periodos mensuales del cliente (C2): estado y número de facturas de cada uno.
export default async function PeriodosClientePage({ params }: { params: Promise<{ clienteId: string }> }) {
  const { clienteId } = await params;
  const cliente = await getCliente(clienteId);
  if (!cliente) notFound();
  const [periodos, perfil] = await Promise.all([getPeriodosCliente(cliente.id), getPerfil()]);
  const abiertos = periodos.filter((p) => p.estado === "abierto").length;
  const cerrados = periodos.length - abiertos;
  const conAjustes = perfil?.rol === "administrador" || perfil?.rol === "contador";
  // El periodo abierto más antiguo con facturas por revisar es el que conviene atender primero.
  const pendiente = [...periodos].reverse().find((p) => p.estado === "abierto" && p.conteo.porRevisar + p.conteo.porConfirmar > 0);
  const abierto = periodos.find((p) => p.estado === "abierto");

  return (
    <AppShell active="/clientes">
      <EncabezadoPagina
        migas={[
          { etiqueta: "Clientes", href: "/clientes" },
          { etiqueta: cliente.razonSocial, href: `/clientes/${cliente.id}` },
          { etiqueta: "Periodos" },
        ]}
        titulo={`Periodos de ${cliente.razonSocial}`}
        descripcion="Consulta los meses de este cliente y cuántas facturas tiene cada uno. Una factura pertenece al mes de su fecha de emisión."
      >
        {periodos.length > 0 && (
          <span>
            {periodos.length === 1 ? "1 periodo" : `${periodos.length} periodos`} · {abiertos} {abiertos === 1 ? "abierto" : "abiertos"} ·{" "}
            {cerrados} {cerrados === 1 ? "cerrado" : "cerrados"}
          </span>
        )}
      </EncabezadoPagina>

      <RecorridoProceso
        actual="resumir"
        enlaces={{ revisar: `/bandeja?cliente=${cliente.id}`, resumir: `/resumen?cliente=${cliente.id}`, cerrar: `/resumen?cliente=${cliente.id}` }}
      />

      <PestanasCliente clienteId={cliente.id} activa="periodos" conAjustes={conAjustes} />

      <Tarjeta
        titulo="Periodos mensuales"
        descripcion="El periodo se crea solo al llegar su primera factura. Abre uno para ver sus facturas."
        acciones={
          <>
            <AyudaTermino termino="periodo" etiqueta="¿Qué es un periodo?" alinear="derecha" />
            <AyudaTermino termino="periodoCerrado" etiqueta="¿Y uno cerrado?" alinear="derecha" />
          </>
        }
        relleno={false}
      >
        {periodos.length === 0 ? (
          <EstadoVacio
            icono={<IconoResumen size={22} />}
            titulo="Este cliente aún no tiene periodos"
            descripcion="Se crean solos al subir su primera factura: cada una va al mes de su fecha de emisión."
            accion={
              <BotonEnlace href={`/clientes/${cliente.id}?vista=recibir`} icono={<IconoSubir size={16} />}>
                Subir sus facturas
              </BotonEnlace>
            }
          />
        ) : (
          <Tabla etiqueta="Periodos del cliente" minAncho={780}>
            <thead>
              <tr>
                <Th>Periodo</Th>
                <Th>Estado</Th>
                <Th alinear="derecha">Facturas</Th>
                <Th alinear="derecha">Por revisar o confirmar</Th>
                <Th alinear="derecha">Aprobadas</Th>
                <Th alinear="derecha">Excluidas del resumen</Th>
                <ThAcciones />
              </tr>
            </thead>
            <tbody>
              {periodos.map((p) => {
                const porRevisar = p.conteo.porRevisar + p.conteo.porConfirmar;
                return (
                  <Fila key={p.id}>
                    <Td>
                      <Link
                        href={`/clientes/${cliente.id}/periodos/${p.mesAnio}`}
                        className="inline-flex min-h-10 items-center font-semibold text-text first-letter:uppercase hover:text-accent-hover"
                      >
                        {nombreMes(p.mesAnio)}
                      </Link>
                    </Td>
                    <Td>
                      <div className="flex flex-col items-start gap-1">
                        <InsigniaEstado tipo="periodo" estado={p.estado} />
                        {p.estado === "cerrado" && p.cerradoEn && (
                          <span className="text-small text-text-muted">el {fechaCorta(p.cerradoEn)}</span>
                        )}
                      </div>
                    </Td>
                    <Td alinear="derecha" numero className="font-semibold">{p.facturas}</Td>
                    <Td alinear="derecha" numero atenuada={porRevisar === 0} className={porRevisar > 0 ? "font-semibold text-warn-text" : ""}>
                      {porRevisar}
                    </Td>
                    <Td alinear="derecha" numero atenuada={p.conteo.aprobadas === 0}>{p.conteo.aprobadas}</Td>
                    <Td alinear="derecha" numero atenuada={p.conteo.excluidas === 0}>{p.conteo.excluidas}</Td>
                    <Td alinear="derecha">
                      <BotonEnlace
                        href={`/clientes/${cliente.id}/periodos/${p.mesAnio}`}
                        variante="secundario"
                        tamano="sm"
                        aria-label={`Ver el periodo de ${nombreMes(p.mesAnio)}`}
                      >
                        Ver periodo
                      </BotonEnlace>
                    </Td>
                  </Fila>
                );
              })}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>

      {pendiente ? (
        <SiguientePaso
          texto={`Revisa las facturas pendientes de ${nombreMes(pendiente.mesAnio)}`}
          detalle={`Tiene ${pendiente.conteo.porRevisar + pendiente.conteo.porConfirmar} por revisar. Un periodo no se puede cerrar con facturas pendientes.`}
          href={`/bandeja?cliente=${cliente.id}&periodo=${pendiente.mesAnio}`}
          etiqueta="Ir a la bandeja de revisión"
        />
      ) : abierto ? (
        <SiguientePaso
          texto={`Mira el resumen de ${nombreMes(abierto.mesAnio)}`}
          detalle="No tiene facturas por revisar. En el resumen ves los totales, exportas y cierras el periodo."
          href={`/resumen?cliente=${cliente.id}&periodo=${abierto.mesAnio}`}
          etiqueta="Ir al resumen del periodo"
        />
      ) : periodos.length > 0 ? (
        <SiguientePaso listo texto="Todos los periodos de este cliente están cerrados" />
      ) : null}
    </AppShell>
  );
}
