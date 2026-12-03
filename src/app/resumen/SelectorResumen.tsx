"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { IconoGirando } from "@/components/Iconos";
import { CampoSeleccion } from "@/components/ui/Campo";
import { nombreMes } from "@/lib/formato";

const mayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

type ClienteOpcion ={ id: string; razonSocial: string; periodos: { mesAnio: string; estado: "abierto" | "cerrado" }[] };

// Selector de cliente y periodo del resumen (C6). La selección vive en la URL (?cliente=&periodo=):
// al cambiar cualquiera de los dos, la página se vuelve a calcular y el enlace se puede guardar o compartir.
// Al cambiar de cliente se abre su periodo más reciente.
export function SelectorResumen({
  clientes,
  clienteId,
  periodo,
}: {
  clientes: ClienteOpcion[];
  clienteId: string;
  periodo: string;
}) {
  const router = useRouter();
  const [cargando, iniciar] = useTransition();
  const actual = clientes.find((c) => c.id === clienteId);

  const ir = (cliente: string, mes: string) =>
    iniciar(() => router.push(mes ? `/resumen?cliente=${cliente}&periodo=${mes}` : `/resumen?cliente=${cliente}`));

  return (
    <form
      role="search"
      aria-label="Elegir cliente y periodo"
      onSubmit={(e) => e.preventDefault()}
      className="flex flex-wrap items-end gap-x-4 gap-y-3 rounded-card border border-border bg-surface px-5 py-4 shadow-card"
    >
      {actual ? (
        // Con un cliente elegido, solo se cambia el periodo; para otro cliente se vuelve a la lista.
        <div className="flex min-w-[240px] flex-1 flex-col gap-1">
          <span className="text-small font-medium">Cliente</span>
          <span className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-semibold">{actual.razonSocial}</span>
            <Link href="/resumen" className="text-sm">Cambiar de cliente</Link>
          </span>
        </div>
      ) : (
        <CampoSeleccion
          id="resumen-cliente"
          etiqueta="Cliente"
          claseCampo="min-w-[240px] flex-1"
          value={clienteId}
          disabled={cargando}
          onChange={(e) => {
            const elegido = clientes.find((c) => c.id === e.target.value);
            if (elegido) ir(elegido.id, elegido.periodos[0]?.mesAnio ?? "");
          }}
        >
          <option value="">Elegir un cliente</option>
          {clientes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.razonSocial}
            </option>
          ))}
        </CampoSeleccion>
      )}
      <CampoSeleccion
        id="resumen-periodo"
        etiqueta="Periodo"
        claseCampo="min-w-[200px] flex-1 sm:flex-none"
        value={periodo}
        disabled={cargando || !actual || actual.periodos.length === 0}
        onChange={(e) => actual && ir(actual.id, e.target.value)}
      >
        {!actual && <option value="">Primero debe elegirse un cliente</option>}
        {actual && actual.periodos.length === 0 && <option value="">Sin periodos</option>}
        {actual?.periodos.map((p) => (
          <option key={p.mesAnio} value={p.mesAnio}>
            {mayuscula(nombreMes(p.mesAnio))}
            {p.estado === "cerrado" ? " · cerrado" : ""}
          </option>
        ))}
      </CampoSeleccion>
      <span aria-live="polite" className="flex min-h-11 items-center gap-2 text-sm text-text-muted empty:hidden">
        {cargando && (
          <>
            <IconoGirando size={16} />
            Calculando el resumen…
          </>
        )}
      </span>
    </form>
  );
}
