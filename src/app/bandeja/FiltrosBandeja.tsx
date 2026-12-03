import { PanelFiltros } from "@/components/PanelFiltros";
import { Boton } from "@/components/ui/Boton";
import { CampoSeleccion, CampoTexto, clasesControl, ErrorCampo } from "@/components/ui/Campo";
import { ESTADO_SAT_INSIGNIA } from "@/components/ui/Insignia";
import { ESTADOS_SAT, type FiltrosBandeja as Filtros, type Orden } from "@/lib/filtros";
import { nombreMes } from "@/lib/formato";
import { NIVELES, NOMBRE_DE_NIVEL } from "@/lib/clasificacion/confianza";

const ETIQUETA_ORDEN: Record<Orden, string> = {
  prioridad: "Prioridad (lo urgente primero)",
  fecha_desc: "Fecha: más recientes primero",
  fecha_asc: "Fecha: más antiguas primero",
  monto_desc: "Monto: mayor a menor",
  monto_asc: "Monto: menor a mayor",
};

// Los nombres de los estados ante el SAT salen del catálogo único (Insignia.tsx).
const textoSat = (estado: string) => ESTADO_SAT_INSIGNIA[estado]?.texto ?? estado;
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

// Lo aplicado, en palabras, para verlo con el panel cerrado. El tipo tiene sus propios botones.
function describirFiltrosBandeja(filtros: Filtros, clientes: { id: string; razonSocial: string }[]): string[] {
  const pesos = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN" });
  return [
    filtros.cliente && (clientes.find((c) => c.id === filtros.cliente)?.razonSocial ?? "Cliente"),
    filtros.periodo && mayuscula(nombreMes(filtros.periodo)),
    filtros.emisor && `Emisor: ${filtros.emisor}`,
    filtros.receptor && `Receptor: ${filtros.receptor}`,
    filtros.estadoSat && `SAT: ${textoSat(filtros.estadoSat)}`,
    filtros.montoMin !== undefined && filtros.montoMax !== undefined
      ? `${pesos(filtros.montoMin)} a ${pesos(filtros.montoMax)}`
      : filtros.montoMin !== undefined
        ? `Desde ${pesos(filtros.montoMin)}`
        : filtros.montoMax !== undefined && `Hasta ${pesos(filtros.montoMax)}`,
    filtros.confianza && NOMBRE_DE_NIVEL[filtros.confianza],
    filtros.orden !== "prioridad" && `Orden: ${ETIQUETA_ORDEN[filtros.orden].toLowerCase()}`,
  ].filter((a): a is string => Boolean(a));
}

// Filtros generales de la bandeja (B2): botón "Filtros" que despliega, debajo, un formulario GET; así los filtros
// quedan en la URL y se combinan con el tipo de comprobante y la paginación. Funciona sin JavaScript.
export function FiltrosBandeja({
  filtros,
  clientes,
  periodos,
  avisos,
}: {
  filtros: Filtros;
  clientes: { id: string; razonSocial: string }[];
  periodos: string[]; // AAAA-MM, del más reciente al más antiguo
  avisos: string[];
}) {
  return (
    <div className="flex flex-col gap-2">
      <PanelFiltros
        activos={describirFiltrosBandeja(filtros, clientes)}
        quitarHref={filtros.tipo ? `/bandeja?tipo=${filtros.tipo}` : "/bandeja"}
      >
        <form
          role="search"
          aria-label="Filtrar la bandeja"
          action="/bandeja"
          method="get"
          className="flex flex-col gap-4 rounded-card border border-border bg-surface px-5 py-4 shadow-card"
        >
          {/* El tipo se elige con los botones de abajo; aquí solo se conserva. */}
          {filtros.tipo && <input type="hidden" name="tipo" value={filtros.tipo} />}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-x-3 gap-y-4">
            <CampoSeleccion id="filtro-cliente" name="cliente" etiqueta="Cliente" defaultValue={filtros.cliente ?? ""}>
              <option value="">Todos los clientes</option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.razonSocial}
                </option>
              ))}
            </CampoSeleccion>
            <CampoSeleccion id="filtro-periodo" name="periodo" etiqueta="Periodo" defaultValue={filtros.periodo ?? ""}>
              <option value="">Todos los periodos</option>
              {periodos.map((p) => (
                <option key={p} value={p}>
                  {mayuscula(nombreMes(p))}
                </option>
              ))}
            </CampoSeleccion>
            <CampoTexto
              id="filtro-emisor"
              name="emisor"
              etiqueta="RFC o nombre del emisor"
              defaultValue={filtros.emisor ?? ""}
              placeholder="Por ejemplo HUGO ROJAS o ROTH84"
              ayuda="Completo o una parte; no importan las mayúsculas."
              autoComplete="off"
              spellCheck={false}
              className="uppercase placeholder:normal-case"
            />
            <CampoTexto
              id="filtro-receptor"
              name="receptor"
              etiqueta="RFC del receptor"
              defaultValue={filtros.receptor ?? ""}
              placeholder="Completo o una parte"
              autoComplete="off"
              spellCheck={false}
              className="font-mono uppercase placeholder:font-sans placeholder:normal-case"
            />
            <CampoSeleccion id="filtro-sat" name="sat" etiqueta="Estado ante el SAT" defaultValue={filtros.estadoSat ?? ""}>
              <option value="">Todos</option>
              {ESTADOS_SAT.map((valor) => (
                <option key={valor} value={valor}>
                  {textoSat(valor)}
                </option>
              ))}
            </CampoSeleccion>
            <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
              <legend className="mb-1.5 p-0 text-sm font-semibold">Monto total (MXN)</legend>
              <div className="flex items-center gap-2">
                <input
                  name="min"
                  inputMode="decimal"
                  defaultValue={filtros.montoMin ?? ""}
                  placeholder="Desde"
                  aria-label="Monto mínimo"
                  className={clasesControl({ className: "min-w-0 font-mono" })}
                />
                <span aria-hidden="true" className="text-text-muted">
                  –
                </span>
                <input
                  name="max"
                  inputMode="decimal"
                  defaultValue={filtros.montoMax ?? ""}
                  placeholder="Hasta"
                  aria-label="Monto máximo"
                  className={clasesControl({ className: "min-w-0 font-mono" })}
                />
              </div>
            </fieldset>
            <CampoSeleccion id="filtro-confianza" name="confianza" etiqueta="Confianza de la categoría" defaultValue={filtros.confianza ?? ""}>
              <option value="">Cualquiera</option>
              {NIVELES.map((n) => (
                <option key={n} value={n}>
                  {NOMBRE_DE_NIVEL[n]}
                </option>
              ))}
            </CampoSeleccion>
            <CampoSeleccion id="filtro-orden" name="orden" etiqueta="Ordenar por" defaultValue={filtros.orden}>
              {Object.entries(ETIQUETA_ORDEN).map(([valor, texto]) => (
                <option key={valor} value={valor}>
                  {texto}
                </option>
              ))}
            </CampoSeleccion>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Boton type="submit">Aplicar filtros</Boton>
          </div>
        </form>
      </PanelFiltros>
      {/* Fuera del panel: se ven aunque esté cerrado. */}
      {avisos.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {avisos.map((a) => (
            <li key={a}>
              <ErrorCampo>{a}</ErrorCampo>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
