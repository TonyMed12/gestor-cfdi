import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { IconoCheckCirculo, IconoReloj, IconoSubir } from "@/components/Iconos";
import { Aviso } from "@/components/ui/Aviso";
import { Insignia } from "@/components/ui/Insignia";
import { EncabezadoPagina, EstadoVacio } from "@/components/ui/Pagina";
import { RejillaCifras, Tarjeta, TarjetaCifra } from "@/components/ui/Tarjeta";
import { TarjetaArchivo } from "@/components/ui/TarjetaArchivo";
import { NOMBRE_APP } from "@/lib/config";
import { getPerfil } from "@/lib/datos";
import { getArchivosPortal, getClientePortal } from "@/lib/datos-usuarios";
import { estadoPortal, resumenPortal, tipoParaCliente, vistaDeArchivo } from "@/lib/portal";
import { SubirPortal } from "./SubirPortal";

export const metadata = { title: `Mis facturas · ${NOMBRE_APP}` };

const fecha = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

// Insignia del estado tal como lo ve el cliente. El texto lo da src/lib/portal.ts (vistaDeArchivo): aquí solo se
// elige el color y el ícono. No se usa InsigniaEstado porque sus nombres son los internos del despacho.
function InsigniaPortal({ estado, etiqueta }: { estado: string; etiqueta: string }) {
  const e = estadoPortal(estado);
  if (e === "error") return <Insignia tono="error">{etiqueta}</Insignia>;
  if (e === "listo") return <Insignia tono="exito">{etiqueta}</Insignia>;
  return <Insignia tono="info" icono={<IconoReloj size={14} />}>{etiqueta}</Insignia>;
}

// Portal del cliente (G8, RF-46, RN-08): sube archivos y ve el estado de los suyos. Nada más.
// Quién es lo responde la base (portal_cliente): si la cuenta no tiene rol cliente, aquí no hay nada que mostrar.
// Solo se leen las dos funciones del portal: no llegan clasificaciones, sugerencias, notas, importes ni otros clientes.
export default async function PortalPage() {
  const cliente = await getClientePortal();
  if (!cliente) {
    // Personal del despacho: a su inicio. Una cuenta de cliente sin acceso (desactivada, sin cliente o base sin el
    // script 35) se queda aquí con un aviso: mandarla a /dashboard la regresaría a /portal sin fin.
    const perfil = await getPerfil();
    if (perfil && perfil.rol !== "cliente") redirect("/dashboard");
    return (
      <AppShell active="/portal">
        <EncabezadoPagina titulo="Mis facturas" />
        <Aviso tono="aviso" titulo="Esta cuenta no tiene acceso al portal en este momento">
          Debe contactarse al contador para que revise la cuenta.
        </Aviso>
      </AppShell>
    );
  }
  const archivos = await getArchivosPortal();
  const resumen = resumenPortal(archivos);

  return (
    <AppShell active="/portal">
      <EncabezadoPagina
        contexto={cliente.razonSocial}
        titulo="Mis facturas"
        descripcion="Envío de facturas (XML, PDF o foto) y consulta de su recepción por el contador."
      >
        <span>
          RFC <span className="font-mono text-text">{cliente.rfc}</span>
        </span>
      </EncabezadoPagina>

      {resumen.conError > 0 && (
        <Aviso
          tono="aviso"
          titulo={
            resumen.conError === 1
              ? "1 archivo no se pudo procesar"
              : `${resumen.conError} archivos no se pudieron procesar`
          }
        >
          Aparecen abajo, en &quot;Archivos enviados&quot;, con lo ocurrido y los pasos a seguir.
        </Aviso>
      )}

      {cliente.activo ? (
        <SubirPortal />
      ) : (
        <Aviso tono="aviso" titulo="Esta cuenta ya no recibe facturas nuevas">
          Lo ya enviado puede seguir consultándose. Para enviar más, debe contactarse al contador.
        </Aviso>
      )}

      {archivos.length > 0 && (
        <RejillaCifras etiqueta="Resumen de los archivos">
          <TarjetaCifra
            etiqueta="Listos"
            valor={resumen.listos}
            tono={resumen.listos > 0 ? "exito" : "neutro"}
            nota="El contador ya los tiene"
            icono={<IconoCheckCirculo size={16} />}
          />
          <TarjetaCifra
            etiqueta="En proceso"
            valor={resumen.enProceso}
            tono={resumen.enProceso > 0 ? "info" : "neutro"}
            nota="Los estamos leyendo"
            icono={<IconoReloj size={16} />}
          />
          <TarjetaCifra
            etiqueta="Con error"
            valor={resumen.conError}
            tono={resumen.conError > 0 ? "error" : "neutro"}
            nota={resumen.conError > 0 ? "Cada uno indica lo ocurrido" : "Ninguno"}
          />
        </RejillaCifras>
      )}

      <Tarjeta
        titulo="Archivos enviados"
        descripcion={
          archivos.length === 0
            ? "Aquí aparecerá cada archivo enviado y su avance."
            : `${resumen.total === 1 ? "1 archivo" : `${resumen.total} archivos`}, del más reciente al más antiguo.`
        }
        relleno={false}
      >
        {archivos.length === 0 ? (
          <EstadoVacio
            icono={<IconoSubir size={22} />}
            titulo="Aún no hay archivos enviados"
            descripcion={
              cliente.activo
                ? "El envío comienza arriba, en \"Paso 1 de 3: elegir los archivos\". Después de enviarlos, aquí se indicará si ya se recibieron."
                : "Después de enviar archivos, aquí se indicará si ya se recibieron."
            }
          />
        ) : (
          <ul className="m-0 flex list-none flex-col divide-y divide-border-row p-0">
            {archivos.map((a) => {
              const vista = vistaDeArchivo(a.estado, a.motivo);
              const conError = estadoPortal(a.estado) === "error";
              return (
                <li key={a.id}>
                  <TarjetaArchivo
                    nombre={a.nombre}
                    tipo={a.tipo}
                    detalle={
                      <>
                        {tipoParaCliente(a.tipo)} · Enviado el {fecha(a.recibido)}
                        {!conError && <span className="block text-text">{vista.detalle}</span>}
                      </>
                    }
                    aviso={conError ? vista.detalle : undefined}
                    acciones={<InsigniaPortal estado={a.estado} etiqueta={vista.etiqueta} />}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </Tarjeta>
    </AppShell>
  );
}
