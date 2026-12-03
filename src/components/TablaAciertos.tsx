import { Fila, Tabla, Td, Th } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { NOMBRE_ORIGEN, type FilaAciertos } from "@/lib/aciertos";
import { nombreMes } from "@/lib/formato";

// T22 (RNF-06): qué tanto acierta la categoría propuesta.
export function TablaAciertos({ filas, clientes }: { filas: FilaAciertos[]; clientes: Map<string, string> }) {
  if (filas.length === 0) return null;
  return (
    <Tarjeta
      titulo="Categorías propuestas que se aprobaron sin corregir"
      descripcion="Por cliente y mes de las facturas aprobadas. El origen se calcula con las reglas que hay hoy."
      relleno={false}
    >
      <Tabla etiqueta="Aciertos de la categoría propuesta" minAncho={640}>
        <thead>
          <tr><Th>Cliente</Th><Th>Mes</Th><Th>Origen</Th><Th alinear="derecha">Sin corregir</Th><Th alinear="derecha">Porcentaje</Th></tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <Fila key={`${f.clienteId}|${f.mes}|${f.origen}`} interactiva={false}>
              <Td>{clientes.get(f.clienteId) ?? "—"}</Td>
              <Td className="whitespace-nowrap first-letter:uppercase">{nombreMes(f.mes)}</Td>
              <Td className={f.origen === "todas" ? "font-semibold" : ""}>{f.origen === "todas" ? "Todas" : (NOMBRE_ORIGEN[f.origen] ?? f.origen)}</Td>
              <Td alinear="derecha" numero>{f.sinCorregir} de {f.total}</Td>
              <Td alinear="derecha" numero>{f.porcentaje === null ? "Pocos datos" : `${f.porcentaje} %`}</Td>
            </Fila>
          ))}
        </tbody>
      </Tabla>
    </Tarjeta>
  );
}
