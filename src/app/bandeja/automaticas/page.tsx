import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { IconoCheckCirculo } from "@/components/Iconos";
import { BotonEnlace } from "@/components/ui/Boton";
import { Insignia } from "@/components/ui/Insignia";
import { EncabezadoPagina, EstadoVacio } from "@/components/ui/Pagina";
import { Fila, Tabla, Td, Th, ThAcciones } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { getAutomaticas } from "@/lib/automaticas-datos";
import { NOMBRE_APP } from "@/lib/config";
import { dinero, fechaHoraMx } from "@/lib/formato";

export const metadata = { title: `Aprobadas automáticamente · ${NOMBRE_APP}` };

// O-17: facturas que el sistema aprobó solo, para revisarlas por muestreo. RLS limita a lo que ve cada persona.
export default async function AutomaticasPage({ searchParams }: { searchParams: Promise<{ cliente?: string }> }) {
  const { cliente } = await searchParams;
  const clienteId = /^[0-9a-f-]{36}$/i.test(cliente ?? "") ? cliente : undefined;
  const { facturas, total } = await getAutomaticas({ clienteId });

  return (
    <AppShell active="/bandeja">
      <EncabezadoPagina
        migas={[{ etiqueta: "Bandeja de revisión", href: "/bandeja" }, { etiqueta: "Aprobadas automáticamente" }]}
        titulo="Aprobadas automáticamente"
        descripcion="Facturas que el sistema aprobó por cumplir todas las condiciones, para revisarlas por muestreo."
        acciones={clienteId ? <BotonEnlace href="/bandeja/automaticas" variante="secundario">Ver todos los clientes</BotonEnlace> : undefined}
      />
      <Tarjeta
        titulo={total === 1 ? "1 factura" : `${total} facturas`}
        descripcion={total > facturas.length ? `Se muestran las ${facturas.length} más recientes.` : "La más reciente aparece primero."}
        relleno={false}
      >
        {facturas.length === 0 ? (
          <EstadoVacio
            icono={<IconoCheckCirculo size={22} />}
            titulo="No hay facturas aprobadas automáticamente"
            descripcion="La aprobación automática está apagada por omisión y se activa en Configuración."
          />
        ) : (
          <Tabla etiqueta="Facturas aprobadas automáticamente" minAncho={720}>
            <thead>
              <tr>
                <Th>Cliente</Th>
                <Th>Emisor</Th>
                <Th alinear="derecha">Total</Th>
                <Th>Aprobada el</Th>
                <ThAcciones />
              </tr>
            </thead>
            <tbody>
              {facturas.map((f) => (
                <Fila key={f.id}>
                  <Td>
                    <Link href={`/clientes/${f.clienteId}`} className="font-semibold">{f.cliente}</Link>
                  </Td>
                  <Td>
                    <span className="flex flex-col items-start gap-1">
                      {f.emisor}
                      <Insignia tono="info">Aprobada automáticamente</Insignia>
                    </span>
                  </Td>
                  <Td alinear="derecha" numero>{dinero(String(f.total), f.moneda)}</Td>
                  <Td>{fechaHoraMx(f.aprobadaEn)}</Td>
                  <Td alinear="derecha">
                    <BotonEnlace href={`/revision/${f.id}`} variante="secundario" tamano="sm" aria-label={`Revisar la factura de ${f.emisor}`}>
                      Revisar
                    </BotonEnlace>
                  </Td>
                </Fila>
              ))}
            </tbody>
          </Tabla>
        )}
      </Tarjeta>
    </AppShell>
  );
}
