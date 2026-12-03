import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { IconoResumen } from "@/components/Iconos";
import { Paginacion } from "@/components/Paginacion";
import { TablaFacturas } from "@/components/TablaFacturas";
import { Aviso } from "@/components/ui/Aviso";
import { AyudaTermino } from "@/components/ui/Ayuda";
import { BotonEnlace } from "@/components/ui/Boton";
import { InsigniaEstado } from "@/components/ui/Insignia";
import { EncabezadoPagina, EstadoVacio } from "@/components/ui/Pagina";
import { RecorridoProceso, SiguientePaso } from "@/components/ui/Recorrido";
import { RejillaCifras, Tarjeta, TarjetaCifra } from "@/components/ui/Tarjeta";
import { NOMBRE_APP } from "@/lib/config";
import { getCliente, getPerfil, getPeriodoCliente } from "@/lib/datos";
import { describirCierre } from "@/lib/cierre";
import { esMesAnio, nombreMes } from "@/lib/formato";
import { leerPagina } from "@/lib/paginacion";
import { ReconsultarPeriodo } from "../../AjustesCliente";

type Parametros = { params: Promise<{ clienteId: string; mesAnio: string }> };

export async function generateMetadata({ params }: Parametros) {
  const { clienteId, mesAnio } = await params;
  const cliente = await getCliente(clienteId);
  return { title: `${nombreMes(mesAnio)} · ${cliente?.razonSocial ?? "Cliente"} · ${NOMBRE_APP}` };
}

const conMayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

// Un periodo del cliente (C2): su estado, cuántas facturas tiene en cada estado de revisión y la lista de facturas.
export default async function PeriodoClientePage({
  params,
  searchParams,
}: Parametros & { searchParams: Promise<{ pagina?: string }> }) {
  const { clienteId, mesAnio } = await params;
  if (!esMesAnio(mesAnio)) notFound();
  const cliente = await getCliente(clienteId);
  if (!cliente) notFound();
  const { pagina: paginaPedida } = await searchParams;
  // B4: las facturas van de 10 en 10; los conteos son de todo el periodo.
  const [datos, perfil] = await Promise.all([getPeriodoCliente(cliente.id, mesAnio, leerPagina(paginaPedida)), getPerfil()]);
  if (!datos) notFound();
  const { periodo, facturas, pagina } = datos;
  // Solo administrador y contador actualizan facturas (RLS); el auxiliar no ve la consulta al SAT.
  const puedeEditar = perfil?.rol === "administrador" || perfil?.rol === "contador";

  const mes = nombreMes(periodo.mesAnio);
  const porRevisar = periodo.conteo.porRevisar + periodo.conteo.porConfirmar;
  const abierto = periodo.estado === "abierto";
  const hrefResumen = `/resumen?cliente=${cliente.id}&periodo=${periodo.mesAnio}`;
  const hrefBandeja = `/bandeja?cliente=${cliente.id}&periodo=${periodo.mesAnio}`;

  return (
    <AppShell active="/clientes">
      <EncabezadoPagina
        migas={[
          { etiqueta: "Clientes", href: "/clientes" },
          { etiqueta: cliente.razonSocial, href: `/clientes/${cliente.id}` },
          { etiqueta: "Periodos", href: `/clientes/${cliente.id}/periodos` },
          { etiqueta: conMayuscula(mes) },
        ]}
        titulo={conMayuscula(mes)}
        descripcion="Las facturas emitidas en este mes y en qué estado de revisión está cada una."
        acciones={
          <BotonEnlace href={hrefResumen} icono={<IconoResumen size={16} />}>
            Ver resumen del periodo
          </BotonEnlace>
        }
      >
        <InsigniaEstado tipo="periodo" estado={periodo.estado} />
        <span>
          {cliente.razonSocial} · <span className="font-mono">{cliente.rfc}</span>
        </span>
        <AyudaTermino termino={abierto ? "periodo" : "periodoCerrado"} />
      </EncabezadoPagina>

      <RecorridoProceso
        actual="resumir"
        enlaces={{ revisar: hrefBandeja, resumir: hrefResumen, cerrar: hrefResumen }}
      />

      {!abierto && (
        <Aviso tono="info" titulo={describirCierre(periodo.cerradoEn, periodo.cerradoPor)}>
          Cualquier cambio a sus facturas pide un motivo, que queda en la bitácora. Puedes consultarlas y descargar su resumen.
        </Aviso>
      )}

      <RejillaCifras etiqueta="Facturas del periodo por estado">
        <TarjetaCifra etiqueta="Facturas" valor={periodo.facturas} nota="Emitidas en este mes" />
        <TarjetaCifra
          etiqueta="Por revisar o confirmar"
          valor={porRevisar}
          tono={porRevisar > 0 ? "aviso" : "neutro"}
          nota={porRevisar > 0 ? "Esperan aprobación en la bandeja" : "Ninguna pendiente"}
          href={porRevisar > 0 ? hrefBandeja : undefined}
        />
        <TarjetaCifra
          etiqueta="Aprobadas"
          valor={periodo.conteo.aprobadas}
          tono={periodo.conteo.aprobadas > 0 ? "exito" : "neutro"}
          nota="Cuentan para el resumen"
        />
        <TarjetaCifra etiqueta="Excluidas del resumen" valor={periodo.conteo.excluidas} nota="Con su motivo" />
      </RejillaCifras>

      {puedeEditar && abierto && (
        <Tarjeta
          titulo="Consulta al SAT"
          descripcion="Antes de cerrar el periodo, vuelve a consultar al SAT sus facturas para detectar cancelaciones. Las canceladas salen del resumen con su motivo."
          acciones={<AyudaTermino termino="estadoSat" etiqueta="¿Qué es el estado ante el SAT?" alinear="derecha" />}
        >
          <ReconsultarPeriodo clienteId={cliente.id} mesAnio={periodo.mesAnio} />
        </Tarjeta>
      )}

      <Tarjeta
        titulo="Facturas del periodo"
        descripcion="Todas las facturas emitidas en este mes, en cualquier estado de revisión."
        relleno={false}
      >
        {facturas.length > 0 ? (
          <>
            <TablaFacturas facturas={facturas} mostrarCliente={false} />
            <div className="border-t border-border">
              <Paginacion ruta={`/clientes/${cliente.id}/periodos/${periodo.mesAnio}`} pagina={pagina} />
            </div>
          </>
        ) : (
          <EstadoVacio
            icono={<IconoResumen size={22} />}
            titulo={pagina.total > 0 ? "No hay facturas en esta página" : "Este periodo no tiene facturas"}
            descripcion={
              pagina.total > 0
                ? undefined
                : "Las facturas llegan aquí solas, según su fecha de emisión, cuando se suben a la ficha del cliente."
            }
            accion={
              <BotonEnlace href={`/clientes/${cliente.id}/periodos${pagina.total > 0 ? `/${periodo.mesAnio}` : ""}`} variante="secundario">
                {pagina.total > 0 ? "Volver a la primera página" : "Volver a los periodos"}
              </BotonEnlace>
            }
          />
        )}
      </Tarjeta>

      {!abierto ? (
        <SiguientePaso listo texto={`${conMayuscula(mes)} ya está cerrado`} detalle="Puedes consultar o descargar su resumen." href={hrefResumen} etiqueta="Ver el resumen" />
      ) : porRevisar > 0 ? (
        <SiguientePaso
          texto={`Revisa ${porRevisar === 1 ? "la factura pendiente" : `las ${porRevisar} facturas pendientes`} de ${mes}`}
          detalle="Un periodo no se puede cerrar con facturas por revisar."
          href={hrefBandeja}
          etiqueta="Ir a la bandeja de revisión"
        />
      ) : (
        <SiguientePaso
          texto={`Mira el resumen de ${mes}`}
          detalle="Ahí ves los totales por categoría, exportas y cierras el periodo."
          href={hrefResumen}
          etiqueta="Ir al resumen del periodo"
        />
      )}
    </AppShell>
  );
}
