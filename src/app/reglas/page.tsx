import { AppShell } from "@/components/AppShell";
import { IconoRegla } from "@/components/Iconos";
import { Aviso } from "@/components/ui/Aviso";
import { EncabezadoPagina, EstadoVacio } from "@/components/ui/Pagina";
import { Fila, Tabla, Td, Th, ThAcciones } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { NOMBRE_APP } from "@/lib/config";
import { getCategorias, getPerfil, getReglasEmisor } from "@/lib/datos";
import { getReglasDeMonto, getReglasDeUso, getReglasGuardadas } from "@/lib/reglas-propias-datos";
import { esCategoriaDeIngreso } from "@/lib/clasificacion/tablas";
import { Pestanas } from "@/components/ui/Pestanas";
import { ReglasPorMonto } from "./ReglasPorMonto";
import { ReglasPorUso } from "./ReglasPorUso";
import { BotonBorrarRegla, FormRegla } from "./FormRegla";
import { ReglasPropias } from "./ReglasPropias";
import { ReglasAprendidas } from "./ReglasAprendidas";
import { ReglasDeFabrica } from "./ReglasDeFabrica";
import { leerReglasDeFabrica } from "@/lib/reglas-de-fabrica-datos";
import { supabaseServidor } from "@/lib/supabase-servidor";
import { EmisoresConocidos } from "./EmisoresConocidos";
import { getEmisoresConocidos } from "@/lib/emisores-conocidos-datos";
import { getHistorialDeReglas } from "@/lib/reglas-aprendidas-datos";

export const metadata = { title: `Reglas · ${NOMBRE_APP}` };

export default async function ReglasPage({ searchParams }: { searchParams: Promise<{ fabrica?: string }> }) {
  const busqueda = (await searchParams).fabrica; // presente tras usar el buscador de «Del sistema»
  const buscar = (busqueda ?? "").trim().slice(0, 60);
  const fabrica = await leerReglasDeFabrica(await supabaseServidor());
  const perfil = await getPerfil();
  const [reglas, categorias, propias, historial, conocidos, usos, montos] = await Promise.all([
    getReglasEmisor(), getCategorias(), getReglasGuardadas(), getHistorialDeReglas(), getEmisoresConocidos(),
    getReglasDeUso(), getReglasDeMonto(),
  ]);
  const opciones = categorias.map((c) => ({ id: c.id, nombre: c.nombre }));
  const deGasto = opciones.filter((o) => !esCategoriaDeIngreso(o.nombre));
  const puedeEditar = perfil?.rol === "administrador" || perfil?.rol === "contador";

  return (
    <AppShell active="/reglas">
      <EncabezadoPagina
        contexto={perfil?.despacho || "Sin despacho"}
        titulo="Reglas de clasificación"
        descripcion="Reglas por emisor, por clave y palabras, por uso del CFDI, por monto y las que trae el sistema: deciden la categoría que se propone en cada concepto."
      />

      <Aviso tono="info" titulo="Cómo se aplica una regla">
        <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
          <li>Cada concepto de sus facturas que no tenga una clave asignada a mano va a la categoría de la regla.</li>
          <li>Si una clave ya tiene categoría asignada a mano en Claves del SAT, esa gana.</li>
          <li>
            En facturas recibidas el RFC es el del proveedor; en emitidas, el del cliente que recibe la factura.
          </li>
        </ul>
      </Aviso>

      <Pestanas
        etiqueta="Tipos de reglas"
        inicial={busqueda === undefined ? "emisor" : "fabrica"}
        pestanas={[
          { id: "emisor", etiqueta: "Emisor", cuenta: reglas.length, contenido: (
            <div className="flex flex-col gap-4">
              {puedeEditar ? (
                <Tarjeta titulo="Nueva regla">
                  <FormRegla opciones={opciones} />
                </Tarjeta>
              ) : null}

              <Tarjeta titulo={`Reglas del despacho (${reglas.length})`} relleno={false}>
                {reglas.length === 0 ? (
                  <EstadoVacio
                    icono={<IconoRegla size={22} />}
                    titulo="Aún no hay reglas"
                    descripcion={
                      puedeEditar
                        ? "Puede agregarse una en la parte superior para un proveedor habitual, por ejemplo la compañía de luz o de teléfono."
                        : "Las reglas que agreguen el administrador o el contador aparecerán aquí."
                    }
                  />
                ) : (
                  <Tabla etiqueta="Reglas por emisor" minAncho={320}>
                    <thead>
                      <tr>
                        <Th>RFC del emisor</Th>
                        <Th>Categoría</Th>
                        {puedeEditar && <ThAcciones texto="Acción" />}
                      </tr>
                    </thead>
                    <tbody>
                      {reglas.map((r) => (
                        <Fila key={r.rfc}>
                          <Td mono>{r.rfc}</Td>
                          <Td>{r.categoria}</Td>
                          {puedeEditar && (
                            <Td alinear="derecha">
                              <BotonBorrarRegla rfc={r.rfc} />
                            </Td>
                          )}
                        </Fila>
                      ))}
                    </tbody>
                  </Tabla>
                )}
              </Tarjeta>
              <ReglasAprendidas historial={historial} puedeEditar={puedeEditar} />
              <EmisoresConocidos emisores={conocidos} opciones={opciones} puedeEditar={puedeEditar} />
            </div>
          ) },
          { id: "palabras", etiqueta: "Clave y palabras", cuenta: propias.length, contenido: (
            <div className="flex flex-col gap-4">
              <ReglasPropias reglas={propias} opciones={opciones} puedeEditar={puedeEditar} />
            </div>
          ) },
          { id: "uso", etiqueta: "Uso del CFDI", cuenta: usos.length, contenido: (
            <div className="flex flex-col gap-4">
              <ReglasPorUso reglas={usos} opciones={deGasto} puedeEditar={puedeEditar} />
            </div>
          ) },
          { id: "monto", etiqueta: "Monto", cuenta: montos.length, contenido: (
            <div className="flex flex-col gap-4">
              <ReglasPorMonto reglas={montos} opciones={deGasto} puedeEditar={puedeEditar} />
            </div>
          ) },
          ...(fabrica ? [{ id: "fabrica", etiqueta: "Del sistema", contenido: (
            <ReglasDeFabrica reglas={fabrica} buscar={buscar} puedeEditar={puedeEditar} />
          ) }] : []),
        ]}
      />

      {!puedeEditar && (
        <Aviso tono="info" titulo="Solo consulta">
          El administrador o el contador pueden agregar y borrar reglas. Los demás roles solo las consultan.
        </Aviso>
      )}
    </AppShell>
  );
}
