import { PanelFiltros } from "@/components/PanelFiltros";
import { Boton } from "@/components/ui/Boton";
import { CampoSeleccion } from "@/components/ui/Campo";
import { ESTADO_ARCHIVO } from "@/components/ui/Insignia";
import { ESTADOS_ARCHIVO, type FiltrosArchivos as Filtros } from "@/lib/datos";

const TIPOS: Record<string, string> = { xml: "XML", pdf: "PDF", imagen: "Imagen", zip: "ZIP" };

// Los nombres de los estados salen del catálogo único (Insignia.tsx), para que el filtro diga lo mismo que la insignia.
const nombreEstado = (estado: string) => (estado === "cancelada" ? "Cancelada ante el SAT" : (ESTADO_ARCHIVO[estado]?.texto ?? estado));

// Filtros de los archivos del cliente (B2): estado y tipo de archivo, y orden por fecha de recepción.
// En un panel plegable con botón "Filtros"; formulario GET, así quedan en la URL y se combinan con la paginación.
export function FiltrosArchivos({ clienteId, filtros }: { clienteId: string; filtros: Filtros }) {
  const activos = [
    filtros.estado && `Estado: ${nombreEstado(filtros.estado)}`,
    filtros.tipo && `Tipo: ${TIPOS[filtros.tipo]}`,
    filtros.antiguos && "Más antiguos primero",
  ].filter((a): a is string => Boolean(a));

  return (
    <PanelFiltros activos={activos} quitarHref={`/clientes/${clienteId}#archivos`}>
      <form
        aria-label="Filtrar archivos"
        action={`/clientes/${clienteId}#archivos`}
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-card border border-border bg-surface-muted px-4 py-4"
      >
        <CampoSeleccion id="filtro-estado" name="estado" etiqueta="Estado" defaultValue={filtros.estado ?? ""} claseCampo="min-w-[170px] flex-1">
          <option value="">Todos</option>
          {ESTADOS_ARCHIVO.map((v) => (
            <option key={v} value={v}>{nombreEstado(v)}</option>
          ))}
        </CampoSeleccion>
        <CampoSeleccion id="filtro-tipo" name="tipo" etiqueta="Tipo de archivo" defaultValue={filtros.tipo ?? ""} claseCampo="min-w-[170px] flex-1">
          <option value="">Todos</option>
          {Object.entries(TIPOS).map(([v, t]) => (
            <option key={v} value={v}>{t}</option>
          ))}
        </CampoSeleccion>
        <CampoSeleccion
          id="filtro-orden"
          name="orden"
          etiqueta="Ordenar por"
          defaultValue={filtros.antiguos ? "antiguos" : ""}
          claseCampo="min-w-[170px] flex-1"
        >
          <option value="">Recibidos más recientes primero</option>
          <option value="antiguos">Recibidos más antiguos primero</option>
        </CampoSeleccion>
        <Boton type="submit">Aplicar filtros</Boton>
      </form>
    </PanelFiltros>
  );
}
