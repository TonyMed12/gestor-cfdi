import { AppShell } from "@/components/AppShell";
import { IconoEtiqueta, IconoLapiz } from "@/components/Iconos";
import { Aviso } from "@/components/ui/Aviso";
import { AyudaTermino } from "@/components/ui/Ayuda";
import { Insignia } from "@/components/ui/Insignia";
import { EncabezadoPagina, EstadoVacio } from "@/components/ui/Pagina";
import { SiguientePaso } from "@/components/ui/Recorrido";
import { Fila, Tabla, Td, Th } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { IconoCategoria } from "@/components/IconoCategoria";
import { NOMBRE_APP } from "@/lib/config";
import { getCategorias, getPerfil } from "@/lib/datos";
import { enArbol } from "@/lib/categorias-en-arbol";
import { BorrarCategoria } from "./BorrarCategoria";
import { FormCategoria } from "./FormCategoria";

export const metadata = { title: `Categorías · ${NOMBRE_APP}` };

export default async function CategoriasPage() {
  const perfil = await getPerfil();
  const categorias = await getCategorias();
  const puedeEditar = perfil?.rol === "administrador" || perfil?.rol === "contador";
  const ordenadas = enArbol(categorias);

  return (
    <AppShell active="/categorias">
      <EncabezadoPagina
        contexto={perfil?.despacho || "Sin despacho"}
        titulo="Categorías"
        descripcion="Grupos contables con los que se clasifican las facturas y se arma el resumen de cada periodo. La lista inicial es una propuesta que puede modificarse."
      />

      {puedeEditar ? (
        <Tarjeta
          titulo="Agregar categoría"
          descripcion="Estará disponible de inmediato para clasificar claves, reglas y facturas."
        >
          <FormCategoria todas={categorias} />
        </Tarjeta>
      ) : (
        <Aviso tono="info" titulo="Solo consulta">
          El administrador o el contador pueden agregar y editar categorías. Los demás roles solo las consultan.
        </Aviso>
      )}

      <Tarjeta
        titulo={`Categorías del despacho (${categorias.length})`}
        descripcion={puedeEditar ? "Con \"Editar\" se cambia el nombre de una categoría o si es deducible." : undefined}
        acciones={<AyudaTermino termino="deducible" etiqueta="¿Qué es deducible?" alinear="derecha" />}
        relleno={false}
      >
        {categorias.length === 0 ? (
          <EstadoVacio
            icono={<IconoEtiqueta size={22} />}
            titulo="Aún no hay categorías"
            descripcion={
              puedeEditar
                ? "La primera se agrega con el formulario superior. En un despacho nuevo, la lista inicial la carga quien administra la instalación."
                : "El administrador o el contador pueden agregar las categorías del despacho."
            }
          />
        ) : (
          <Tabla etiqueta="Categorías del despacho" minAncho={680}>
            <thead>
              <tr>
                <Th>Categoría</Th>
                <Th>Grupo</Th>
                <Th>Deducible por defecto</Th>
              </tr>
            </thead>
            <tbody>
              {ordenadas.map((c) => (
                <Fila key={c.id}>
                  <Td className={c.padreId ? "pl-10" : "font-semibold"}>
                    {puedeEditar ? (
                      <details className="group">
                        <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                          <span className="inline-flex items-center gap-2">{c.padreId && <span aria-hidden="true">↳ </span>}<span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-control bg-accent-soft text-accent"><IconoCategoria nombre={c.nombre} size={16} /></span>{c.nombre}{c.padreId && <span className="sr-only"> (subcategoría)</span>}</span>
                          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent-soft-text">
                            <IconoLapiz size={14} />
                            <span className="group-open:hidden">Editar</span>
                            <span className="hidden group-open:inline">Cerrar</span>
                            <span className="sr-only"> {c.nombre}</span>
                          </span>
                        </summary>
                        <div className="mt-2 mb-1 rounded-card border border-border bg-surface-muted p-4 font-normal">
                          <FormCategoria categoria={c} todas={categorias} />
                          <div className="mt-3">
                            <BorrarCategoria id={c.id} nombre={c.nombre} destinos={categorias} />
                          </div>
                        </div>
                      </details>
                    ) : (
                      <span className="inline-flex items-center gap-2">{c.padreId && "↳ "}<span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-control bg-accent-soft text-accent"><IconoCategoria nombre={c.nombre} size={16} /></span>{c.nombre}</span>
                    )}
                  </Td>
                  <Td className="align-top">
                    <span className="flex min-h-10 items-center text-sm text-text-muted">
                      {c.grupo ?? "Sin grupo"}{c.esInversion ? " · inversión" : ""}
                    </span>
                  </Td>
                  <Td className="align-top">
                    <span className="flex min-h-10 items-center">
                      <Insignia tono={c.deducibleDefault ? "exito" : "neutro"}>
                        {!c.deducibleDefault ? "No deducible" : c.porcentajeDeducible != null && c.porcentajeDeducible < 100 ? `Deducible al ${c.porcentajeDeducible} %` : "Sí, deducible"}
                      </Insignia>
                    </span>
                  </Td>
                </Fila>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>

      {categorias.length > 0 && (
        <SiguientePaso
          texto="Asignación de estas categorías a las claves del SAT de las facturas"
          detalle="Así las facturas nuevas se clasifican solas."
          href="/claves"
          etiqueta="Ir a Claves del SAT"
        />
      )}
    </AppShell>
  );
}
