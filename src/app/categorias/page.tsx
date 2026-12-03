import { AppShell } from "@/components/AppShell";
import { IconoEtiqueta, IconoLapiz } from "@/components/Iconos";
import { Aviso } from "@/components/ui/Aviso";
import { AyudaTermino } from "@/components/ui/Ayuda";
import { Insignia } from "@/components/ui/Insignia";
import { EncabezadoPagina, EstadoVacio } from "@/components/ui/Pagina";
import { SiguientePaso } from "@/components/ui/Recorrido";
import { Fila, Tabla, Td, Th } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { NOMBRE_APP } from "@/lib/config";
import { getCategorias, getPerfil } from "@/lib/datos";
import { BorrarCategoria } from "./BorrarCategoria";
import { FormCategoria } from "./FormCategoria";

export const metadata = { title: `Categorías · ${NOMBRE_APP}` };

export default async function CategoriasPage() {
  const perfil = await getPerfil();
  const categorias = await getCategorias();
  const puedeEditar = perfil?.rol === "administrador" || perfil?.rol === "contador";

  return (
    <AppShell active="/categorias">
      <EncabezadoPagina
        contexto={perfil?.despacho || "Sin despacho"}
        titulo="Categorías"
        descripcion="Los grupos contables con los que se clasifican las facturas y se arma el resumen de cada periodo. La lista inicial es una propuesta: puedes editarla o agregar las que necesite tu despacho."
      />

      {puedeEditar ? (
        <Tarjeta
          titulo="Agregar categoría"
          descripcion="Aparecerá de inmediato en las listas para clasificar claves, reglas y facturas."
        >
          <FormCategoria />
        </Tarjeta>
      ) : (
        <Aviso tono="info" titulo="Solo consulta">
          El administrador o el contador pueden agregar y editar categorías. Tú puedes consultarlas.
        </Aviso>
      )}

      <Tarjeta
        titulo={`Categorías del despacho (${categorias.length})`}
        descripcion={puedeEditar ? "Elige «Editar» en una categoría para cambiar su nombre o si es deducible." : undefined}
        acciones={<AyudaTermino termino="deducible" etiqueta="¿Qué es deducible?" alinear="derecha" />}
        relleno={false}
      >
        {categorias.length === 0 ? (
          <EstadoVacio
            icono={<IconoEtiqueta size={22} />}
            titulo="Aún no hay categorías"
            descripcion={
              puedeEditar
                ? "Agrega la primera con el formulario de arriba. Si el despacho es nuevo, pide a quien administra la instalación que cargue la lista inicial."
                : "Pide al administrador o al contador que agregue las categorías del despacho."
            }
          />
        ) : (
          <Tabla etiqueta="Categorías del despacho" minAncho={560}>
            <thead>
              <tr>
                <Th>Categoría</Th>
                <Th>Deducible por defecto</Th>
              </tr>
            </thead>
            <tbody>
              {categorias.map((c) => (
                <Fila key={c.id}>
                  <Td className="font-semibold">
                    {puedeEditar ? (
                      <details className="group">
                        <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                          <span>{c.nombre}</span>
                          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent-soft-text">
                            <IconoLapiz size={14} />
                            <span className="group-open:hidden">Editar</span>
                            <span className="hidden group-open:inline">Cerrar</span>
                            <span className="sr-only"> {c.nombre}</span>
                          </span>
                        </summary>
                        <div className="mt-2 mb-1 rounded-card border border-border bg-surface-muted p-4 font-normal">
                          <FormCategoria categoria={c} />
                          <div className="mt-3">
                            <BorrarCategoria id={c.id} nombre={c.nombre} destinos={categorias} />
                          </div>
                        </div>
                      </details>
                    ) : (
                      c.nombre
                    )}
                  </Td>
                  <Td className="align-top">
                    <span className="flex min-h-10 items-center">
                      <Insignia tono={c.deducibleDefault ? "exito" : "neutro"}>
                        {c.deducibleDefault ? "Sí, deducible" : "No deducible"}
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
          texto="Asigna estas categorías a las claves del SAT de tus facturas"
          detalle="Así las facturas nuevas se clasifican solas."
          href="/claves"
          etiqueta="Ir a Claves del SAT"
        />
      )}
    </AppShell>
  );
}
