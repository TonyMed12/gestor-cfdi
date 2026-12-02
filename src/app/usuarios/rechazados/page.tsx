import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { IconoEscudo } from "@/components/Iconos";
import { EncabezadoPagina, EstadoVacio } from "@/components/ui/Pagina";
import { Fila, Tabla, Td, Th } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { IconoArchivo } from "@/components/ui/TarjetaArchivo";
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
      <EncabezadoPagina
        migas={[{ etiqueta: "Usuarios", href: "/usuarios" }, { etiqueta: "Archivos rechazados" }]}
        titulo="Archivos rechazados por seguridad"
        descripcion="Consulta qué archivos detuvo la revisión de seguridad, de dónde llegaron y por qué. Esos archivos no se guardaron: solo queda su nombre, tamaño y motivo."
      />

      <Tarjeta
        titulo="Constancia de rechazos"
        descripcion={
          rechazados.length === 0
            ? "Cada archivo se revisa antes de guardarse."
            : `${rechazados.length === 1 ? "1 archivo" : `${rechazados.length} archivos`}, del más reciente al más antiguo.`
        }
        relleno={false}
      >
        {rechazados.length === 0 ? (
          <EstadoVacio
            icono={<IconoEscudo size={22} />}
            titulo="No se ha rechazado ningún archivo"
            descripcion="Cuando la revisión de seguridad detenga un archivo, aquí quedará la constancia. No tienes que hacer nada."
          />
        ) : (
          <Tabla etiqueta="Archivos rechazados por seguridad" minAncho={860}>
            <thead>
              <tr>
                <Th>Archivo</Th>
                <Th>Motivo</Th>
                <Th>Llegó por</Th>
                <Th>Cliente</Th>
                <Th>Quién lo subió</Th>
                <Th>Fecha</Th>
              </tr>
            </thead>
            <tbody>
              {rechazados.map((r) => (
                <Fila key={r.id}>
                  <Td>
                    <span className="flex items-center gap-3">
                      <IconoArchivo nombre={r.nombre} />
                      <span className="flex min-w-0 flex-col">
                        <span className="font-semibold break-all">{r.nombre}</span>
                        <span className="font-mono text-micro text-text-muted">{tamano(r.tamano)}</span>
                      </span>
                    </span>
                  </Td>
                  <Td className="text-sm">{r.motivo}</Td>
                  <Td className="text-sm">{ORIGEN[r.origen] ?? r.origen}</Td>
                  <Td className="text-sm" atenuada={!r.cliente}>{r.cliente ?? "Sin cliente"}</Td>
                  <Td className="text-sm" atenuada={!r.persona}>{r.persona ?? "Sin cuenta"}</Td>
                  <Td className="text-sm whitespace-nowrap">{fecha(r.fecha)}</Td>
                </Fila>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>
    </AppShell>
  );
}
