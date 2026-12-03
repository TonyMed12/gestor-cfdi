import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { IconoEscudo } from "@/components/Iconos";
import { Aviso } from "@/components/ui/Aviso";
import { Ayuda } from "@/components/ui/Ayuda";
import { BotonEnlace } from "@/components/ui/Boton";
import { Insignia } from "@/components/ui/Insignia";
import { EncabezadoPagina } from "@/components/ui/Pagina";
import { Fila, Tabla, Td, Th, ThAcciones } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { NOMBRE_APP } from "@/lib/config";
import { getPerfil } from "@/lib/datos";
import { getClientesParaAsignar, getUsuariosAcceso } from "@/lib/datos-usuarios";
import { NOMBRE_ROL } from "@/lib/usuarios";
import { AccesoUsuario } from "./AccesoUsuario";
import { BotonEstadoUsuario } from "./BotonEstadoUsuario";
import { MenuUsuario } from "./MenuUsuario";
import { NuevoUsuarioForm } from "./NuevoUsuarioForm";

export const metadata = { title: `Usuarios · ${NOMBRE_APP}` };

export default async function UsuariosPage() {
  const perfil = await getPerfil();
  if (perfil?.rol !== "administrador") redirect("/dashboard");
  const [usuarios, clientes] = await Promise.all([getUsuariosAcceso(), getClientesParaAsignar()]);
  // Contadores y auxiliares activos sin ningún cliente: entran, pero no ven facturas.
  const sinClientes = usuarios.filter(
    (u) => u.activo && (u.rol === "contador" || u.rol === "auxiliar") && u.clientesAsignados === 0,
  );

  return (
    <AppShell active="/usuarios">
      <EncabezadoPagina
        contexto={perfil.despacho}
        titulo="Usuarios del despacho"
        descripcion="Decide quién entra a la aplicación, con qué rol, qué clientes atiende y si se le pide la verificación en dos pasos."
        acciones={
          <>
            <BotonEnlace href="/usuarios/rechazados" variante="secundario" icono={<IconoEscudo size={16} />}>
              Archivos rechazados
            </BotonEnlace>
            <BotonEnlace href="/verificacion" variante="sutil">
              Mi verificación en dos pasos
            </BotonEnlace>
          </>
        }
      />

      {sinClientes.length > 0 && (
        <Aviso
          tono="aviso"
          titulo={
            sinClientes.length === 1
              ? `${sinClientes[0].nombre} todavía no tiene clientes asignados`
              : `${sinClientes.length} personas todavía no tienen clientes asignados`
          }
        >
          Pueden entrar, pero no verán ninguna factura hasta que les asignes clientes. Hazlo en la columna «Clientes»
          de la lista.
        </Aviso>
      )}

      <NuevoUsuarioForm clientes={clientes.filter((c) => c.activo)} />

      <Tarjeta
        titulo="Personas con acceso"
        descripcion={usuarios.length === 1 ? "1 persona" : `${usuarios.length} personas`}
        relleno={false}
        acciones={
          <Ayuda titulo="Verificación en dos pasos" etiqueta="¿Qué es «dos pasos»?" alinear="derecha">
            Además de la contraseña, la persona escribe un código que le da una app de su teléfono. Si marcas
            «Exigida», no puede entrar sin configurarla. «Restablecer» quita su app actual (por ejemplo, si perdió el
            teléfono) para que dé de alta una nueva; no cambia su contraseña.
          </Ayuda>
        }
      >
        <Tabla etiqueta="Usuarios del despacho" minAncho={880}>
          <thead>
            <tr>
              <Th>Persona</Th>
              <Th>Rol</Th>
              <Th>Clientes</Th>
              <Th>Dos pasos</Th>
              <Th>Estado</Th>
              <ThAcciones />
            </tr>
          </thead>
          <tbody>
            {usuarios.map((u) => (
              <Fila key={u.id}>
                <Td>
                  <span className="block font-semibold">
                    {u.nombre}
                    {u.id === perfil.id && <span className="font-normal text-text-muted"> (tú)</span>}
                  </span>
                  <span className="block text-small break-all text-text-muted">{u.correo}</span>
                </Td>
                <Td>
                  <Insignia tono={u.rol === "cliente" ? "info" : "neutro"} icono={false}>
                    {NOMBRE_ROL[u.rol] ?? u.rol}
                  </Insignia>
                </Td>
                <Td>
                  {u.rol === "administrador" ? (
                    <span className="text-sm text-text-muted">Todos</span>
                  ) : u.rol === "cliente" ? (
                    <span className="text-sm">{u.clientePortal ?? "Sin cliente"}</span>
                  ) : (
                    <span className="flex flex-col items-start gap-0.5 text-sm">
                      {u.clientesAsignados === 0 ? (
                        <Insignia tono="aviso">Ninguno</Insignia>
                      ) : (
                        <span>
                          {u.clientesAsignados} de {clientes.length}
                        </span>
                      )}
                      <Link
                        href={`/usuarios/${u.id}/clientes`}
                        aria-label={`Clientes asignados a ${u.nombre}`}
                        className="inline-flex min-h-8 items-center font-semibold"
                      >
                        {u.clientesAsignados === 0 ? "Asignar clientes" : "Cambiar"}
                      </Link>
                    </span>
                  )}
                </Td>
                <Td>
                  <AccesoUsuario id={u.id} nombre={u.nombre} exigir={u.exigirDosPasos} soyYo={u.id === perfil.id} />
                </Td>
                <Td>
                  <Insignia tono={u.activo ? "exito" : "neutro"}>{u.activo ? "Activo" : "Inactivo"}</Insignia>
                </Td>
                <Td alinear="derecha">
                  {u.id === perfil.id ? (
                    <span className="text-sm text-text-muted">Tu cuenta</span>
                  ) : (
                    <div className="flex flex-col items-end gap-1">
                      <BotonEstadoUsuario id={u.id} activo={u.activo} nombre={u.nombre} />
                      <MenuUsuario
                        id={u.id}
                        nombre={u.nombre}
                        rol={u.rol}
                        clientes={clientes.filter((c) => c.activo)}
                      />
                    </div>
                  )}
                </Td>
              </Fila>
            ))}
          </tbody>
        </Tabla>
      </Tarjeta>
    </AppShell>
  );
}
