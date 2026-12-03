import { AppShell } from "@/components/AppShell";
import { Paginacion } from "@/components/Paginacion";
import { Aviso } from "@/components/ui/Aviso";
import { AyudaTermino } from "@/components/ui/Ayuda";
import { EncabezadoPagina } from "@/components/ui/Pagina";
import { SiguientePaso } from "@/components/ui/Recorrido";
import { RejillaCifras, TarjetaCifra } from "@/components/ui/Tarjeta";
import { NOMBRE_APP } from "@/lib/config";
import { getCategorias, getClavesEnUso, getPerfil } from "@/lib/datos";
import { leerPagina } from "@/lib/paginacion";
import { TablaClaves } from "./TablaClaves";

export const metadata = { title: `Claves del SAT · ${NOMBRE_APP}` };

export default async function ClavesPage({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const { pagina: paginaPedida } = await searchParams;
  const perfil = await getPerfil();
  // B4: de 10 en 10, en orden de clave.
  const [{ claves, pagina }, categorias] = await Promise.all([getClavesEnUso(leerPagina(paginaPedida)), getCategorias()]);
  const puedeEditar = perfil?.rol === "administrador" || perfil?.rol === "contador";
  const sinCategoria = claves.filter((c) => c.categoriaId === null).length;
  const porConfirmar = claves.filter((c) => c.porDefecto).length;
  const conAviso = claves.filter((c) => c.aviso).length;
  const variasPaginas = pagina.paginas > 1;
  const donde = variasPaginas ? "En esta página" : "En total";

  return (
    <AppShell active="/claves">
      <EncabezadoPagina
        contexto={perfil?.despacho || "Sin despacho"}
        titulo="Claves del SAT en las facturas"
        descripcion="Cada concepto de una factura incluye una clave del SAT. Al asignarle una categoría, las facturas con esa clave se clasifican automáticamente."
        acciones={<AyudaTermino termino="claveSat" etiqueta="¿Qué es una clave del SAT?" alinear="derecha" />}
      />

      {pagina.total > 0 && (
        <RejillaCifras etiqueta="Resumen de las claves">
          <TarjetaCifra etiqueta="Claves en uso" valor={pagina.total} nota="En las facturas del despacho" />
          <TarjetaCifra
            etiqueta="Sin categoría"
            valor={sinCategoria}
            tono={sinCategoria > 0 ? "aviso" : "exito"}
            nota={`${donde}. ${sinCategoria > 0 ? "La categoría se elige en la tabla." : "Nada pendiente."}`}
          />
          <TarjetaCifra
            etiqueta="Sugeridas sin confirmar"
            valor={porConfirmar}
            tono={porConfirmar > 0 ? "aviso" : "exito"}
            nota={`${donde}. ${porConfirmar > 0 ? "Pendientes de confirmar o cambiar." : "Nada pendiente."}`}
          />
          {conAviso > 0 && (
            <TarjetaCifra etiqueta="Con aviso" valor={conAviso} tono="aviso" nota={`${donde}. El aviso aparece junto a la categoría.`} />
          )}
        </RejillaCifras>
      )}

      <Aviso tono="info" titulo="Qué pasa al cambiar una categoría">
        <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
          <li>Las facturas nuevas con esa clave se clasifican solas.</li>
          <li>Las facturas pendientes de aprobar se actualizan al momento.</li>
          <li>Las facturas aprobadas conservan la categoría con la que se aprobaron.</li>
          <li>
            En facturas emitidas (ingresos) solo se usan categorías de ingreso, y en recibidas (gastos), solo de gasto.
          </li>
        </ul>
      </Aviso>

      {!puedeEditar && (
        <Aviso tono="info" titulo="Solo consulta">
          El administrador o el contador pueden asignar categorías a las claves. Los demás roles solo las consultan.
        </Aviso>
      )}

      <div className="flex flex-col">
        <TablaClaves
          claves={claves}
          categorias={categorias.map((k) => ({ id: k.id, nombre: k.nombre }))}
          puedeEditar={puedeEditar}
        />
        <Paginacion ruta="/claves" pagina={pagina} nombre="claves" />
      </div>

      {pagina.total > 0 && (
        <SiguientePaso
          texto="Revisión de las facturas ya clasificadas"
          detalle="En la bandeja de revisión se aprueba, corrige o rechaza cada factura."
          href="/bandeja"
          etiqueta="Ir a la bandeja de revisión"
        />
      )}
    </AppShell>
  );
}
