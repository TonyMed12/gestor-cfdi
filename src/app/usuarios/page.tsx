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
        descripcion="Alta de las personas del despacho, con su rol y los clientes que atiende cada una."
        acciones={
          <>
            <BotonEnlace href="/usuarios/rechazados" variante="secundario" icono={<IconoEscudo size={16} />}>
              Archivos bloqueados al subir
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
          Pueden entrar, pero no verán ninguna factura hasta que tengan clientes asignados. La asignación se hace en la columna &quot;Clientes&quot;
          de la lista, con &quot;Asignar clientes&quot;.
        </Aviso>
      )}

      <NuevoUsuarioForm clientes={clientes.filter((c) => c.activo)} />

      <Tarjeta
        titulo="Personas con acceso"
        descripcion={usuarios.length === 1 ? "1 persona" : `${usuarios.length} personas`}
        relleno={false}
        acciones={
          <Ayuda titulo="Verificación en dos pasos" etiqueta="¿Qué son los dos pasos?" alinear="derecha">
            Además de la contraseña, la persona escribe un código que le da una app de su teléfono. Con
            &quot;Obligatorios&quot;, no puede entrar sin configurarla. En &quot;Acciones&quot; se puede quitar su app actual (por ejemplo,
            si perdió el teléfono) para que dé de alta una nueva; eso no cambia su contraseña.
          </Ayuda>
        }
      >
        <Tabla etiqueta="Usuarios del despacho" minAncho={720}>
          <thead>
            <tr>
              <Th>Persona</Th>
              <Th>Rol</Th>
              <Th>Clientes</Th>
              <Th>Dos pasos</Th>
              <ThAcciones />
            </tr>
          </thead>
          <tbody>
            {usuarios.map((u) => (
              <Fila key={u.id}>
                <Td>
                  <span className="block font-semibold">
                    {u.nombre}
                    {u.id === perfil.id && <span className="font-normal text-text-muted"> (cuenta actual)</span>}
                  </span>
                  <span className="block text-small break-all text-text-muted">{u.correo}</span>
                  {!u.activo && (
                    <Insignia tono="neutro" icono={false} className="mt-1">
                      Sin acceso
                    </Insignia>
                  )}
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
                  {u.exigirDosPasos ? (
                    <Insignia tono="exito" icono={<IconoEscudo size={14} />}>Obligatorios</Insignia>
                  ) : (
                    <Insignia tono="neutro" icono={false}>Opcionales</Insignia>
                  )}
                </Td>
                <Td alinear="derecha">
                  <MenuUsuario
                    id={u.id}
                    nombre={u.nombre}
                    rol={u.rol}
                    activo={u.activo}
                    exigirDosPasos={u.exigirDosPasos}
                    soyYo={u.id === perfil.id}
                    clientes={clientes.filter((c) => c.activo)}
                  />
                </Td>
              </Fila>
            ))}
          </tbody>
        </Tabla>
      </Tarjeta>
    </AppShell>
  );
}
