import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Insignia } from "@/components/ui/Insignia";
import { EncabezadoPagina } from "@/components/ui/Pagina";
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
      <EncabezadoPagina
        migas={[{ etiqueta: "Usuarios", href: "/usuarios" }, { etiqueta: usuario.nombre }, { etiqueta: "Clientes asignados" }]}
        titulo={`Clientes de ${usuario.nombre}`}
        descripcion="Selección de los clientes que atiende esta persona. Solo tendrá acceso a ellos y a sus facturas, archivos, periodos y resúmenes."
      >
        <Insignia tono="neutro" icono={false}>{usuario.rol === "contador" ? "Contador" : "Auxiliar"}</Insignia>
        <span>
          Lo que es de todo el despacho (categorías, claves, reglas por emisor y la bandeja &quot;sin cliente&quot;) lo sigue viendo.
        </span>
      </EncabezadoPagina>
      <AsignarClientesForm usuarioId={usuarioId} clientes={clientes} asignados={asignados} />
    </AppShell>
  );
}
