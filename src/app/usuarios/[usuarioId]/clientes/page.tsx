import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { NOMBRE_APP } from "@/lib/config";
import { getPerfil } from "@/lib/datos";
import { getClientesDeUsuario, getClientesParaAsignar, getUsuariosAcceso } from "@/lib/datos-usuarios";
import { AsignarClientesForm } from "./AsignarClientesForm";

export const metadata = { title: `Clientes asignados · ${NOMBRE_APP}` };

// H1 (RF-45): el administrador elige qué clientes atiende un contador o auxiliar.
export default async function ClientesDeUsuarioPage({ params }: { params: Promise<{ usuarioId: string }> }) {
  const { usuarioId } = await params;
  const perfil = await getPerfil();
  if (perfil?.rol !== "administrador") redirect("/dashboard");
  if (!/^[0-9a-f-]{36}$/i.test(usuarioId)) notFound();

  const usuario = (await getUsuariosAcceso()).find((u) => u.id === usuarioId);
  if (!usuario) notFound();
  if (usuario.rol !== "contador" && usuario.rol !== "auxiliar") redirect("/usuarios");
  const [clientes, asignados] = await Promise.all([getClientesParaAsignar(), getClientesDeUsuario(usuarioId)]);

  return (
    <AppShell active="/usuarios">
      <header className="flex flex-col gap-1">
        <Link href="/usuarios" className="text-sm font-semibold text-accent hover:underline">← Usuarios</Link>
        <h1 className="m-0 text-[30px] font-bold">Clientes de {usuario.nombre}</h1>
        <p className="m-0 text-[15px] text-text-muted">
          Marca los clientes que atiende. Solo verá esos clientes y sus facturas, archivos, periodos y resúmenes.
          Lo que es de todo el despacho (categorías, claves, reglas por emisor y la bandeja «sin cliente») lo sigue viendo.
        </p>
      </header>
      <AsignarClientesForm usuarioId={usuarioId} clientes={clientes} asignados={asignados} />
    </AppShell>
  );
}
