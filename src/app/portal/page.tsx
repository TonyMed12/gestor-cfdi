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
        <Aviso tono="aviso" titulo="Tu cuenta no tiene acceso al portal en este momento">
          Comunícate con tu contador para que revise tu cuenta.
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
        descripcion="Envía aquí tus facturas (XML, PDF o foto) y revisa si tu contador ya las recibió."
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
          Búscalos abajo, en &quot;Archivos enviados&quot;: junto a cada uno dice qué pasó y qué hacer.
        </Aviso>
      )}

      {cliente.activo ? (
        <SubirPortal />
      ) : (
        <Aviso tono="aviso" titulo="Tu cuenta ya no recibe facturas nuevas">
          Puedes seguir consultando lo que ya enviaste. Si necesitas enviar más, comunícate con tu contador.
        </Aviso>
      )}

      {archivos.length > 0 && (
        <RejillaCifras etiqueta="Resumen de tus archivos">
          <TarjetaCifra
            etiqueta="Listos"
            valor={resumen.listos}
            tono={resumen.listos > 0 ? "exito" : "neutro"}
            nota="Tu contador ya los tiene"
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
            nota={resumen.conError > 0 ? "Revisa qué pasó con cada uno" : "Ninguno"}
          />
        </RejillaCifras>
      )}

      <Tarjeta
        titulo="Archivos enviados"
        descripcion={
          archivos.length === 0
            ? "Aquí verás cada archivo que envíes y cómo va."
            : `${resumen.total === 1 ? "1 archivo" : `${resumen.total} archivos`}, del más reciente al más antiguo.`
        }
        relleno={false}
      >
        {archivos.length === 0 ? (
          <EstadoVacio
            icono={<IconoSubir size={22} />}
            titulo="Aún no has enviado archivos"
            descripcion={
              cliente.activo
                ? "Empieza arriba, en \"Paso 1 de 3: elige los archivos\". Cuando los envíes, aquí verás si ya los recibimos."
                : "Cuando envíes archivos, aquí verás si ya los recibimos."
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
