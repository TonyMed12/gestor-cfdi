import { AppShell } from "@/components/AppShell";
import { IconoCheckCirculo } from "@/components/Iconos";
import { SubidorXml } from "@/components/SubidorXml";
import { Aviso } from "@/components/ui/Aviso";
import { EncabezadoPagina, EstadoVacio } from "@/components/ui/Pagina";
import { RecorridoProceso, SiguientePaso } from "@/components/ui/Recorrido";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { TarjetaArchivo } from "@/components/ui/TarjetaArchivo";
import { NOMBRE_APP } from "@/lib/config";
import { getArchivosSinCliente, getClientes, getPerfil } from "@/lib/datos";
import { subirAEntrada } from "@/app/clientes/[clienteId]/acciones";
import { AccionesSinCliente } from "./ArchivoSinCliente";

export const metadata = { title: `Bandeja de entrada · ${NOMBRE_APP}` };

const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });

export default async function EntradaPage() {
  const [perfil, sinCliente, descartados, todos] = await Promise.all([
    getPerfil(), getArchivosSinCliente(), getArchivosSinCliente(true), getClientes(),
  ]);
  // T4: el auxiliar ve la lista, pero asignar y descartar es de administrador y contador.
  const decide = perfil?.rol === "administrador" || perfil?.rol === "contador";
  const clientes = todos.filter((c) => c.activo !== false);

  return (
    <AppShell active="/entrada">
      <EncabezadoPagina
        contexto={perfil?.despacho || "Sin despacho"}
        titulo="Bandeja de entrada"
        descripcion="Carga de facturas en XML, PDF o foto sin elegir cliente: cada una se lee y se envía al repositorio que le corresponde según su RFC."
      />

      <RecorridoProceso actual="recibir" />

      <SubidorXml
        enviar={subirAEntrada}
        etiqueta="Elegir archivos"
        pista="Puedes elegir varios archivos a la vez: XML, PDF, JPG o PNG."
        aceptar=".xml,.pdf,.jpg,.jpeg,.png,application/xml,text/xml,application/pdf,image/jpeg,image/png"
      />

      <Tarjeta
        id="sin-cliente"
        className="scroll-mt-6"
        titulo={`Sin cliente (${sinCliente.length})`}
        descripcion="Facturas recibidas cuyo emisor y receptor no son clientes del despacho."
        relleno={false}
      >
        {sinCliente.length === 0 ? (
          <EstadoVacio
            compacto
            icono={<IconoCheckCirculo size={22} />}
            titulo="No hay facturas sin cliente"
            descripcion="Todo lo recibido aquí llegó al repositorio de un cliente."
          />
        ) : (
          <>
            <div className="px-5 pt-4">
              <Aviso tono="aviso" compacto titulo="Estas facturas no llegaron a ningún repositorio">
                Junto a cada una está el motivo. Lo más común es que el RFC del emisor o del receptor no sea de un
                cliente dado de alta en Clientes y archivos.
              </Aviso>
            </div>
            <ul className="m-0 flex list-none flex-col divide-y divide-border-row p-0">
              {sinCliente.map((a) => (
                <li key={a.id}>
                  <TarjetaArchivo
                    nombre={a.nombre}
                    estado="sin_cliente"
                    detalle={`Recibido el ${fecha(a.recibido)}`}
                    aviso={a.motivo || undefined}
                    acciones={<AccionesSinCliente id={a.id} nombre={a.nombre} clientes={clientes} decide={decide} />}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </Tarjeta>

      {descartados.length > 0 && (
        <Tarjeta
          titulo={`Descartados (${descartados.length})`}
          descripcion="Archivos sin cliente que se descartaron. No se borran."
          relleno={false}
        >
          <details className="px-5 py-3">
            <summary className="cursor-pointer text-sm font-semibold">Ver los descartados</summary>
            <ul className="m-0 flex list-none flex-col divide-y divide-border-row p-0">
              {descartados.map((a) => (
                <li key={a.id}>
                  <TarjetaArchivo
                    nombre={a.nombre}
                    detalle={`Recibido el ${fecha(a.recibido)}`}
                    aviso={a.motivo ? `Descartado: ${a.motivo}` : undefined}
                    acciones={<AccionesSinCliente id={a.id} nombre={a.nombre} clientes={[]} decide={false} descartado />}
                  />
                </li>
              ))}
            </ul>
          </details>
        </Tarjeta>
      )}

      <SiguientePaso
        texto="Revisa las facturas que ya se leyeron"
        detalle="En la bandeja de revisión apruebas, corriges o rechazas cada una. Nada queda firme sin tu aprobación."
        href="/bandeja"
        etiqueta="Ir a la bandeja de revisión"
      />
    </AppShell>
  );
}
