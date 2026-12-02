import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { NOMBRE_APP } from "@/lib/config";
import { getPerfil } from "@/lib/datos";
import { getArchivosRechazados } from "@/lib/datos-usuarios";

export const metadata = { title: `Archivos rechazados · ${NOMBRE_APP}` };

const ORIGEN: Record<string, string> = {
  ficha: "Ficha del cliente", entrada: "Bandeja de entrada", enlace: "Enlace del cliente", portal: "Portal del cliente", correo: "Correo",
};
const fecha = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const tamano = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

// G3 (RNF-10): constancia de los archivos que la revisión de seguridad rechazó. El archivo no se guardó.
export default async function RechazadosPage() {
  const perfil = await getPerfil();
  if (perfil?.rol !== "administrador") redirect("/dashboard");
  const rechazados = await getArchivosRechazados();

  return (
    <AppShell active="/usuarios">
      <header className="flex flex-col gap-1">
        <Link href="/usuarios" className="text-sm font-semibold text-accent hover:underline">← Usuarios</Link>
        <h1 className="m-0 text-[30px] font-bold">Archivos rechazados por seguridad</h1>
        <p className="m-0 text-[15px] text-text-muted">
          Cada archivo se revisa antes de guardarse. Los que aparecen aquí no se guardaron: solo queda su nombre,
          tamaño y el motivo.
        </p>
      </header>

      <section className="overflow-x-auto rounded-xl border border-border bg-surface">
        {rechazados.length === 0 ? (
          <p className="m-0 px-5 py-8 text-center text-sm text-text-muted">No se ha rechazado ningún archivo.</p>
        ) : (
          <table className="w-full min-w-[820px] border-collapse text-[15px]">
            <thead>
              <tr className="text-left text-[13px] text-text-muted">
                <th className="px-5 py-3.5 font-semibold">Fecha</th>
                <th className="px-3 py-3.5 font-semibold">Archivo</th>
                <th className="px-3 py-3.5 font-semibold">Llegó por</th>
                <th className="px-3 py-3.5 font-semibold">Cliente</th>
                <th className="px-3 py-3.5 font-semibold">Quién</th>
                <th className="px-5 py-3.5 font-semibold">Motivo</th>
              </tr>
            </thead>
            <tbody>
              {rechazados.map((r) => (
                <tr key={r.id} className="border-t border-[#EEF1F4] align-top">
                  <td className="px-5 py-3.5 whitespace-nowrap">{fecha(r.fecha)}</td>
                  <td className="px-3 py-3.5">
                    <span className="font-semibold break-all">{r.nombre}</span>
                    <span className="block text-[13px] text-text-muted">{tamano(r.tamano)}</span>
                  </td>
                  <td className="px-3 py-3.5">{ORIGEN[r.origen] ?? r.origen}</td>
                  <td className="px-3 py-3.5">{r.cliente ?? "—"}</td>
                  <td className="px-3 py-3.5">{r.persona ?? "—"}</td>
                  <td className="px-5 py-3.5">{r.motivo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </AppShell>
  );
}
