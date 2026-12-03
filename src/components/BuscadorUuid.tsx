import Link from "next/link";
import { TablaFacturas } from "@/components/TablaFacturas";
import { IconoBuscar } from "@/components/Iconos";
import { clasesBoton } from "@/components/ui/Boton";
import { clasesControl, ErrorCampo } from "@/components/ui/Campo";
import { EstadoVacio } from "@/components/ui/Pagina";
import type { FacturaListado } from "@/lib/datos";

// Campo de búsqueda por folio fiscal (B1). Es un formulario GET: la búsqueda queda en la URL (?uuid=...).
export function BuscadorUuid({
  accion,
  valor,
  error,
}: {
  accion: string; // ruta de la página que busca
  valor: string;
  error?: string;
}) {
  return (
    <form role="search" action={accion} method="get" className="flex flex-col gap-1.5">
      <label htmlFor="buscar-uuid" className="text-sm font-semibold">
        Buscar por folio fiscal (UUID)
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id="buscar-uuid"
          name="uuid"
          type="search"
          defaultValue={valor}
          placeholder="Completo o una parte, por ejemplo 88149FA2"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "buscar-uuid-error" : undefined}
          className={clasesControl({
            invalido: Boolean(error),
            compacto: true,
            className: "min-w-[240px] flex-1 font-mono text-sm uppercase placeholder:font-sans placeholder:normal-case",
          })}
        />
        <button type="submit" className={clasesBoton({ tamano: "sm" })}>
          <IconoBuscar size={16} />
          Buscar
        </button>
        {valor && (
          <Link href={accion} className={clasesBoton({ variante: "sutil", tamano: "sm" })}>
            Limpiar
          </Link>
        )}
      </div>
      {error && <ErrorCampo id="buscar-uuid-error">{error}</ErrorCampo>}
    </form>
  );
}

// Resultados de la búsqueda. Cada fila lleva al detalle de la factura (pantalla de revisión).
export function ResultadosUuid({
  resultados,
  busqueda,
  limite,
  mostrarCliente = true,
}: {
  resultados: FacturaListado[];
  busqueda: string;
  limite: number;
  mostrarCliente?: boolean;
}) {
  return (
    <section
      aria-label="Resultados de la búsqueda"
      className="flex flex-col rounded-card border border-border bg-surface shadow-card"
    >
      <div className="border-b border-border px-5 py-4">
        <h2 className="m-0 text-subtitle font-semibold">
          Resultados para &quot;<span className="font-mono">{busqueda}</span>&quot;
        </h2>
        <p className="m-0 text-sm text-text-muted">
          {resultados.length === 0
            ? "Ninguna factura tiene ese folio fiscal."
            : resultados.length === 1
              ? "1 factura, en cualquier estado de revisión."
              : `${resultados.length} facturas, en cualquier estado de revisión.`}
          {resultados.length >= limite && ` Se muestran las primeras ${limite}; con más caracteres la búsqueda es más precisa.`}
        </p>
      </div>
      {resultados.length > 0 ? (
        <TablaFacturas facturas={resultados} mostrarCliente={mostrarCliente} />
      ) : (
        <EstadoVacio
          compacto
          icono={<IconoBuscar size={22} />}
          titulo="Sin resultados"
          descripcion="Conviene verificar el folio o intentar con menos caracteres: la búsqueda acepta una parte del folio."
        />
      )}
    </section>
  );
}
