import { notFound } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { IconoCheckCirculo } from "@/components/Iconos";
import { Aviso } from "@/components/ui/Aviso";
import { AyudaTermino } from "@/components/ui/Ayuda";
import { BotonEnlace } from "@/components/ui/Boton";
import { Insignia } from "@/components/ui/Insignia";
import { EncabezadoPagina, EstadoVacio } from "@/components/ui/Pagina";
import { RecorridoProceso, SiguientePaso } from "@/components/ui/Recorrido";
import { Fila, Tabla, Td, Th, ThAcciones } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { getDatosAviso } from "@/lib/avisos-datos";
import { NOMBRE_APP } from "@/lib/config";
import { getPerfil } from "@/lib/datos";
import { ETIQUETA_FALTANTE, fechaEnPalabras } from "@/lib/faltantes";
import { PestanasCliente } from "../PestanasCliente";
import { AvisoCliente } from "./AvisoCliente";

export const metadata = { title: `Faltantes del cliente · ${NOMBRE_APP}` };

const esUuid = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

// I1: lista de faltantes de un cliente con su motivo. I2: el aviso para el cliente con esa lista y sus archivos ilegibles.
export default async function FaltantesClientePage({ params }: { params: Promise<{ clienteId: string }> }) {
  const { clienteId } = await params;
  const [datos, perfil] = await Promise.all([esUuid(clienteId) ? getDatosAviso(clienteId) : undefined, getPerfil()]);
  if (!datos) notFound();
  const { cliente, faltantes, ilegibles, aviso, fallos } = datos;
  // I2: solo administrador y contador contactan al cliente (como con el enlace de envío, G9).
  const puedeAvisar = perfil?.rol === "administrador" || perfil?.rol === "contador";

  return (
    <AppShell active="/clientes">
      <EncabezadoPagina
        migas={[
          { etiqueta: "Clientes", href: "/clientes" },
          { etiqueta: cliente.razonSocial, href: `/clientes/${cliente.id}` },
          { etiqueta: "Faltantes" },
        ]}
        titulo={`Faltantes de ${cliente.razonSocial}`}
        descripcion="Documentos de este cliente que aún no se reciben y aviso para solicitarlos."
      />

      <RecorridoProceso
        actual="leer"
        enlaces={{ revisar: `/bandeja?cliente=${cliente.id}`, resumir: `/resumen?cliente=${cliente.id}`, cerrar: `/resumen?cliente=${cliente.id}` }}
      />

      <PestanasCliente clienteId={cliente.id} activa="faltantes" conAjustes={puedeAvisar} faltantes={faltantes.length} />

      {fallos.length > 0 && (
        <Aviso tono="aviso" titulo="La lista puede estar incompleta">
          No se pudo consultar una parte ({fallos.join(", ")}). Vuelve a cargar la página en unos minutos antes de avisar
          al cliente.
        </Aviso>
      )}

      <Tarjeta
        titulo={`Documentos que faltan (${faltantes.length})`}
        descripcion="Facturas leídas de PDF sin su XML, comprobantes relacionados cuyo original no ha llegado y facturas PPD sin complemento de pago."
        acciones={
          <>
            <AyudaTermino termino="faltante" etiqueta="¿Qué es un faltante?" alinear="derecha" />
            <AyudaTermino termino="ppd" etiqueta="¿Qué es PPD?" alinear="derecha" />
          </>
        }
        relleno={false}
      >
        {faltantes.length === 0 ? (
          <EstadoVacio
            icono={<IconoCheckCirculo size={22} />}
            titulo="A este cliente no le falta ningún documento"
            descripcion="Cuando llegue una factura en PDF sin su XML, un comprobante relacionado sin su original o una factura PPD sin complemento de pago, aparecerá aquí."
            accion={
              <BotonEnlace href={`/clientes/${cliente.id}`} variante="secundario">
                Volver a sus archivos
              </BotonEnlace>
            }
          />
        ) : (
          <Tabla etiqueta="Documentos que faltan" minAncho={760}>
            <thead>
              <tr>
                <Th>Qué falta</Th>
                <Th>Motivo</Th>
                <Th>Folio fiscal que falta</Th>
                <Th>Fecha</Th>
                <ThAcciones />
              </tr>
            </thead>
            <tbody>
              {faltantes.map((f) => {
                const href = f.archivoId
                  ? `/clientes/${cliente.id}/archivos/${f.archivoId}`
                  : f.facturaId
                    ? `/revision/${f.facturaId}`
                    : undefined;
                return (
                  <Fila key={`${f.tipo}-${f.facturaId}-${f.uuid}`}>
                    <Td className="align-top">
                      <Insignia tono="aviso">{ETIQUETA_FALTANTE[f.tipo] ?? f.tipo}</Insignia>
                    </Td>
                    <Td className="align-top text-sm">{f.motivo}</Td>
                    <Td mono className="align-top break-all">
                      {f.tipo === "ppd_sin_pago" ? <span className="font-sans">Complemento de pago</span> : (f.uuid ?? "—")}
                    </Td>
                    <Td className="align-top whitespace-nowrap">{fechaEnPalabras(f.fecha)}</Td>
                    <Td alinear="derecha" className="align-top">
                      {href && (
                        <BotonEnlace href={href} variante="sutil" tamano="sm" aria-label={`Ver la factura: ${f.motivo}`}>
                          Ver factura
                        </BotonEnlace>
                      )}
                    </Td>
                  </Fila>
                );
              })}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>

      {ilegibles.length > 0 && (
        <Tarjeta
          titulo={`Archivos que no se pudieron leer (${ilegibles.length})`}
          descripcion="Texto que se presenta al cliente. El motivo técnico de cada archivo está en su lista de archivos."
          acciones={
            <BotonEnlace href={`/clientes/${cliente.id}?estado=error#archivos`} variante="secundario" tamano="sm">
              Ver los archivos con error
            </BotonEnlace>
          }
        >
          <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5 text-sm">
            {ilegibles.map((a) => (
              <li key={a.archivoId}>{a.paraCliente}</li>
            ))}
          </ul>
        </Tarjeta>
      )}

      {aviso && puedeAvisar && (
        <AvisoCliente
          clienteId={cliente.id}
          cliente={cliente.razonSocial}
          correo={cliente.correo}
          telefono={cliente.telefono}
          asunto={aviso.asunto}
          texto={aviso.texto}
          faltantes={faltantes.length}
          ilegibles={ilegibles.length}
        />
      )}
      {aviso && !puedeAvisar && (
        <Aviso tono="info" titulo="Solo consulta">
          El aviso al cliente lo generan el administrador o el contador. Tú puedes consultar la lista.
        </Aviso>
      )}

      {!aviso && (
        <SiguientePaso
          listo
          texto="No hay nada que pedirle a este cliente"
          detalle="Sigue con la revisión de sus facturas o mira el resumen de su periodo."
          href={`/resumen?cliente=${cliente.id}`}
          etiqueta="Ver el resumen del periodo"
        />
      )}
    </AppShell>
  );
}
