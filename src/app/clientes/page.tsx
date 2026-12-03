import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { IconoCarpeta, IconoChevronDerecha } from "@/components/Iconos";
import { Aviso } from "@/components/ui/Aviso";
import { Insignia } from "@/components/ui/Insignia";
import { EncabezadoPagina, EstadoVacio } from "@/components/ui/Pagina";
import { SiguientePaso } from "@/components/ui/Recorrido";
import { NOMBRE_APP } from "@/lib/config";
import { getClientes, getPerfil } from "@/lib/datos";
import { NuevoClienteForm } from "./NuevoClienteForm";

export const metadata = { title: `Clientes · ${NOMBRE_APP}` };

const cuantos = (n: number, uno: string, varios: string) => (n === 1 ? `1 ${uno}` : `${n} ${varios}`);

export default async function ClientesPage() {
  const [clientes, perfil] = await Promise.all([getClientes(), getPerfil()]);
  // G7: solo el administrador y el contador dan de alta clientes (RLS, script 04).
  const puedeCrear = perfil?.rol === "administrador" || perfil?.rol === "contador";
  const conPendientes = clientes.filter((c) => c.sinLeer + c.porRevisar + c.conError > 0).length;

  return (
    <AppShell active="/clientes">
      <EncabezadoPagina
        contexto={perfil?.despacho || "Sin despacho"}
        titulo="Clientes y archivos"
        descripcion="Consulta de facturas, archivos y periodos de cada cliente. Cada cliente cuenta con un repositorio propio, separado de los demás."
      >
        {clientes.length > 0 && (
          <span>
            {cuantos(clientes.length, "cliente", "clientes")} ·{" "}
            {conPendientes === 0 ? "ninguno con pendientes" : `${conPendientes} con pendientes`}
          </span>
        )}
      </EncabezadoPagina>

      {puedeCrear ? (
        <NuevoClienteForm abiertoAlEntrar={clientes.length === 0} />
      ) : (
        <Aviso tono="info" titulo="Solo consulta">
          El administrador o el contador dan de alta a los clientes. Este rol consulta los que tiene asignados y carga sus facturas.
        </Aviso>
      )}

      {clientes.length === 0 ? (
        <section aria-label="Clientes" className="rounded-card border border-border bg-surface shadow-card">
          <EstadoVacio
            icono={<IconoCarpeta size={22} />}
            titulo="Aún no hay clientes"
            descripcion={
              puedeCrear
                ? "El primer cliente se agrega con el formulario superior: solo se requieren su razón social y su RFC."
                : "Los clientes aparecerán aquí cuando el administrador o el contador los den de alta y los asignen."
            }
          />
        </section>
      ) : (
        <ul aria-label="Clientes" className="m-0 grid list-none grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4 p-0">
          {clientes.map((c) => {
            const pendientes = c.sinLeer + c.porRevisar + c.conError;
            return (
              <li key={c.id}>
                <Link
                  href={`/clientes/${c.id}`}
                  className="flex h-full flex-col gap-2.5 rounded-card border border-border bg-surface p-5 text-text no-underline shadow-card hover:border-accent hover:text-text"
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="flex min-w-0 items-start gap-2.5">
                      <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-accent-soft text-accent">
                        <IconoCarpeta size={20} />
                      </span>
                      <span className="font-semibold break-words">{c.razonSocial}</span>
                    </span>
                    <span className="mt-0.5 shrink-0 text-text-muted">
                      <IconoChevronDerecha size={16} />
                    </span>
                  </span>
                  <span className="font-mono text-sm text-text-muted">{c.rfc}</span>
                  <span className="mt-auto flex flex-wrap gap-1.5">
                    {/* H2: un cliente desactivado ya no recibe facturas nuevas. */}
                    {c.activo === false && <Insignia tono="neutro">Inactivo</Insignia>}
                    {c.conError > 0 && <Insignia tono="error">{c.conError} con error</Insignia>}
                    {c.porRevisar > 0 && <Insignia tono="aviso">{c.porRevisar} por revisar o confirmar</Insignia>}
                    {c.sinLeer > 0 && <Insignia tono="info">{c.sinLeer} sin leer</Insignia>}
                    {pendientes === 0 && <Insignia tono="exito">Al día</Insignia>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {clientes.length > 0 && (
        <SiguientePaso
          texto="Carga de facturas sin elegir cliente"
          detalle="En la bandeja de entrada cada factura se lee y se envía al repositorio de su emisor o receptor."
          href="/entrada"
          etiqueta="Ir a la bandeja de entrada"
        />
      )}
    </AppShell>
  );
}
