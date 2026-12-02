import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { NOMBRE_APP } from "@/lib/config";
import { getPerfil } from "@/lib/datos";
import { describirConteos, type ConteosEliminacion } from "@/lib/eliminacion";
import { supabaseServidor } from "@/lib/supabase-servidor";
import { ReintentarArchivos } from "./ReintentarArchivos";

export const metadata = { title: `Clientes eliminados · ${NOMBRE_APP}` };

const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City" });

type Eliminacion = {
  id: string;
  rfc: string;
  razon_social: string;
  a_solicitud_del_cliente: boolean;
  motivo: string | null;
  facturas_en_retencion: number;
  conteos: ConteosEliminacion | null;
  rutas_pendientes: string[] | null;
  estado: "en_curso" | "datos_borrados" | "terminada";
  iniciada_en: string;
  archivos_borrados: number | null;
  usuario: { nombre: string } | null;
};

// Registro de los clientes cuyos datos se eliminaron (D5, RF-50). Solo el administrador (también por RLS).
// La constancia de cada eliminación está además en la bitácora.
export default async function ClientesEliminadosPage() {
  const perfil = await getPerfil();
  if (perfil?.rol !== "administrador") {
    return (
      <AppShell active="/clientes">
        <h1 className="m-0 text-[30px] font-bold">Clientes eliminados</h1>
        <p className="m-0 text-[15px] text-text-muted">Solo el administrador puede consultar este registro.</p>
      </AppShell>
    );
  }
  const supabase = await supabaseServidor();
  const { data, error } = await supabase
    .from("eliminacion_cliente")
    .select("id, rfc, razon_social, a_solicitud_del_cliente, motivo, facturas_en_retencion, conteos, rutas_pendientes, estado, iniciada_en, archivos_borrados, usuario(nombre)")
    .order("iniciada_en", { ascending: false })
    .limit(200);
  const eliminaciones = (data ?? []) as unknown as Eliminacion[];

  return (
    <AppShell active="/clientes">
      <header className="flex flex-col gap-1">
        <span className="text-sm text-text-muted">
          <Link href="/clientes">Clientes</Link> / Eliminados
        </span>
        <h1 className="m-0 text-[30px] font-bold">Clientes eliminados</h1>
        <p className="m-0 text-[15px] text-text-muted">
          Clientes cuyos datos se borraron al terminar la relación. De ellos solo queda este registro y la bitácora.
        </p>
      </header>

      {error ? (
        <p role="alert" className="m-0 rounded-xl border border-border bg-surface p-6 text-[15px]">
          No se pudo leer el registro. Si es la primera vez, falta ejecutar supabase/39-eliminar-datos-y-retencion.sql.
        </p>
      ) : (
        <section className="flex flex-col rounded-xl border border-border bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-[15px]">
              <thead>
                <tr className="text-left text-[13px] text-text-muted">
                  <th className="px-5 py-3.5 font-semibold">Cliente</th>
                  <th className="px-3 py-3.5 font-semibold">Cuándo y quién</th>
                  <th className="px-3 py-3.5 font-semibold">Motivo</th>
                  <th className="px-3 py-3.5 font-semibold">Qué se borró</th>
                  <th className="px-5 py-3.5 font-semibold">Archivos originales</th>
                </tr>
              </thead>
              <tbody>
                {eliminaciones.map((e) => (
                  <tr key={e.id} className="border-t border-[#EEF1F4] align-top">
                    <td className="px-5 py-3">
                      <span className="block font-semibold">{e.razon_social}</span>
                      <span className="font-mono text-[13px] text-text-muted">{e.rfc}</span>
                    </td>
                    <td className="px-3 py-3">
                      <span className="block whitespace-nowrap">{fechaHora(e.iniciada_en)}</span>
                      <span className="text-[13px] text-text-muted">{e.usuario?.nombre ?? "—"}</span>
                    </td>
                    <td className="px-3 py-3 text-[14px]">
                      {e.a_solicitud_del_cliente ? "A solicitud del cliente. " : ""}
                      {e.motivo ?? (e.a_solicitud_del_cliente ? "" : "—")}
                      {e.facturas_en_retencion > 0 && (
                        <span className="block text-[13px] text-text-muted">
                          {e.facturas_en_retencion.toLocaleString("es-MX")} factura(s) estaban en retención de cinco años.
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-[14px]">{describirConteos(e.conteos)}</td>
                    <td className="px-5 py-3 text-[14px]">
                      {e.estado === "terminada" ? (
                        `${(e.archivos_borrados ?? 0).toLocaleString("es-MX")} borrados del almacenamiento`
                      ) : (
                        <span className="flex flex-col gap-2">
                          <span>Faltan {(e.rutas_pendientes?.length ?? 0).toLocaleString("es-MX")} por borrar del almacenamiento.</span>
                          <ReintentarArchivos eliminacionId={e.id} />
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {eliminaciones.length === 0 && (
            <p className="m-0 px-5 py-8 text-center text-sm text-text-muted">No se han eliminado clientes.</p>
          )}
        </section>
      )}
    </AppShell>
  );
}
