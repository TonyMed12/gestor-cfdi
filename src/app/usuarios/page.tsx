import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/Badge";
import { NOMBRE_APP } from "@/lib/config";
import { getPerfil } from "@/lib/datos";
import { getClientesParaAsignar, getUsuariosAcceso } from "@/lib/datos-usuarios";
import { AccesoUsuario } from "./AccesoUsuario";
import { BotonEstadoUsuario } from "./BotonEstadoUsuario";
import { NuevoUsuarioForm } from "./NuevoUsuarioForm";

export const metadata = { title: `Usuarios · ${NOMBRE_APP}` };

const NOMBRE_ROL: Record<string, string> = {
  administrador: "Administrador", contador: "Contador", auxiliar: "Auxiliar", cliente: "Cliente (portal)",
};

export default async function UsuariosPage() {
  const perfil = await getPerfil();
  if (perfil?.rol !== "administrador") redirect("/dashboard");
  const [usuarios, clientes] = await Promise.all([getUsuariosAcceso(), getClientesParaAsignar()]);

  return (
    <AppShell active="/usuarios">
      <header className="flex flex-col gap-1">
        <h1 className="m-0 text-[30px] font-bold">Usuarios del despacho</h1>
        <p className="m-0 text-[15px] text-text-muted">
          Personas que pueden entrar a la aplicación, su rol, los clientes que atienden y si se les exige la
          verificación en dos pasos.
        </p>
        <p className="m-0 text-sm">
          <Link href="/usuarios/rechazados" className="font-semibold text-accent hover:underline">
            Archivos rechazados por seguridad
          </Link>
          {" · "}
          <Link href="/verificacion" className="font-semibold text-accent hover:underline">
            Mi verificación en dos pasos
          </Link>
        </p>
      </header>

      <NuevoUsuarioForm clientes={clientes.filter((c) => c.activo)} />

      <section className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full min-w-[860px] border-collapse text-[15px]">
          <thead>
            <tr className="text-left text-[13px] text-text-muted">
              <th className="px-5 py-3.5 font-semibold">Nombre</th>
              <th className="px-3 py-3.5 font-semibold">Correo</th>
              <th className="px-3 py-3.5 font-semibold">Rol</th>
              <th className="px-3 py-3.5 font-semibold">Clientes</th>
              <th className="px-3 py-3.5 font-semibold">Dos pasos</th>
              <th className="px-3 py-3.5 font-semibold">Estado</th>
              <th className="px-5 py-3.5">
                <span className="sr-only">Acción</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {usuarios.map((u) => (
              <tr key={u.id} className="border-t border-[#EEF1F4] align-top">
                <td className="px-5 py-3.5 font-semibold">{u.nombre}</td>
                <td className="px-3 py-3.5">{u.correo}</td>
                <td className="px-3 py-3.5">{NOMBRE_ROL[u.rol] ?? u.rol}</td>
                <td className="px-3 py-3.5">
                  {u.rol === "administrador" ? (
                    <span className="text-sm text-text-muted">Todos</span>
                  ) : u.rol === "cliente" ? (
                    <span className="text-sm">{u.clientePortal ?? "Sin cliente"}</span>
                  ) : (
                    <Link
                      href={`/usuarios/${u.id}/clientes`}
                      aria-label={`Clientes asignados a ${u.nombre}`}
                      className="text-sm font-semibold text-accent hover:underline"
                    >
                      {u.clientesAsignados === 0
                        ? "Ninguno · asignar"
                        : `${u.clientesAsignados} de ${clientes.length} · cambiar`}
                    </Link>
                  )}
                </td>
                <td className="px-3 py-3.5">
                  <AccesoUsuario id={u.id} nombre={u.nombre} exigir={u.exigirDosPasos} soyYo={u.id === perfil.id} />
                </td>
                <td className="px-3 py-3.5">
                  <Badge variant={u.activo ? "success" : "neutral"}>
                    {u.activo ? "Activo" : "Inactivo"}
                  </Badge>
                </td>
                <td className="px-5 py-3.5 text-right">
                  {u.id === perfil.id ? (
                    <span className="text-sm text-text-muted">Tú</span>
                  ) : (
                    <BotonEstadoUsuario id={u.id} activo={u.activo} nombre={u.nombre} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </AppShell>
  );
}
