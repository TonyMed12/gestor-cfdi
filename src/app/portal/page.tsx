import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/Badge";
import { NOMBRE_APP } from "@/lib/config";
import { getPerfil } from "@/lib/datos";
import { getArchivosPortal, getClientePortal } from "@/lib/datos-usuarios";
import { resumenPortal, tipoParaCliente, vistaDeArchivo } from "@/lib/portal";
import { SubirPortal } from "./SubirPortal";

export const metadata = { title: `Mis facturas · ${NOMBRE_APP}` };

const fecha = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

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
        <h1 className="m-0 text-[30px] font-bold">Mis facturas</h1>
        <p role="alert" className="m-0 rounded-xl border border-border bg-surface p-6 text-[15px]">
          Tu cuenta no tiene acceso al portal en este momento. Comunícate con tu contador.
        </p>
      </AppShell>
    );
  }
  const archivos = await getArchivosPortal();
  const resumen = resumenPortal(archivos);

  return (
    <AppShell active="/portal">
      <header className="flex flex-col gap-1">
        <span className="text-sm text-text-muted">{cliente.razonSocial} · {cliente.rfc}</span>
        <h1 className="m-0 text-[30px] font-bold">Mis facturas</h1>
        <p className="m-0 text-[15px] text-text-muted">
          Envía aquí tus facturas (XML, PDF o foto) y revisa si ya las recibimos.
        </p>
      </header>

      {cliente.activo ? (
        <SubirPortal />
      ) : (
        <p role="alert" className="m-0 rounded-xl border border-border bg-surface p-6 text-[15px]">
          Tu cuenta ya no recibe facturas nuevas. Comunícate con tu contador.
        </p>
      )}

      <section className="flex flex-col rounded-xl border border-border bg-surface">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-border px-5 py-4">
          <h2 className="m-0 text-lg font-semibold">Archivos enviados ({resumen.total})</h2>
          <span className="text-sm text-text-muted">
            {resumen.listos} listos · {resumen.enProceso} en proceso · {resumen.conError} con error
          </span>
        </div>
        {archivos.length === 0 ? (
          <p className="m-0 px-5 py-8 text-center text-sm text-text-muted">Todavía no has enviado archivos.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-[15px]">
              <thead>
                <tr className="text-left text-[13px] text-text-muted">
                  <th className="px-5 py-3.5 font-semibold">Archivo</th>
                  <th className="px-3 py-3.5 font-semibold">Tipo</th>
                  <th className="px-3 py-3.5 font-semibold">Recibido</th>
                  <th className="px-3 py-3.5 font-semibold">Estado</th>
                  <th className="px-5 py-3.5 font-semibold">Detalle</th>
                </tr>
              </thead>
              <tbody>
                {archivos.map((a) => {
                  const vista = vistaDeArchivo(a.estado, a.motivo);
                  return (
                    <tr key={a.id} className="border-t border-[#EEF1F4] align-top">
                      <td className="px-5 py-3.5 font-semibold break-all">{a.nombre}</td>
                      <td className="px-3 py-3.5">{tipoParaCliente(a.tipo)}</td>
                      <td className="px-3 py-3.5 whitespace-nowrap">{fecha(a.recibido)}</td>
                      <td className="px-3 py-3.5"><Badge variant={vista.variante}>{vista.etiqueta}</Badge></td>
                      <td className="px-5 py-3.5 text-sm">{vista.detalle}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AppShell>
  );
}
