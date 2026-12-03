"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { aprobarFacturasEnLote, type ResultadoLote } from "@/app/revision/[facturaId]/acciones";
import { Aviso } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { DialogoConfirmacion } from "@/components/ui/Dialogo";
import { Tarjeta } from "@/components/ui/Tarjeta";

type Props = {
  children: ReactNode; // la tabla (dibujada en el servidor) y su paginación
  activo: boolean; // false: sin permiso para aprobar o sin facturas; muestra la tarjeta sin la barra
  titulo: ReactNode;
  descripcion?: ReactNode;
  acciones?: ReactNode;
};

const cuantas = (n: number) => (n === 1 ? "1 factura" : `${n} facturas`);

// Tarjeta de la bandeja con la aprobación en lote (A6). Envuelve la tabla, que se dibuja en el servidor:
// cada fila trae una casilla name="factura" y el encabezado una name="todas".
// Sin permiso para aprobar (activo = false) muestra la tarjeta con la tabla tal cual.
export function AprobacionEnLote({ children, activo, titulo, descripcion, acciones }: Props) {
  if (!activo) {
    return (
      <Tarjeta titulo={titulo} descripcion={descripcion} acciones={acciones} relleno={false}>
        {children}
      </Tarjeta>
    );
  }
  return (
    <Formulario titulo={titulo} descripcion={descripcion} acciones={acciones}>
      {children}
    </Formulario>
  );
}

function Formulario({ children, titulo, descripcion, acciones }: Omit<Props, "activo">) {
  const router = useRouter();
  const formulario = useRef<HTMLFormElement>(null);
  const [seleccionadas, setSeleccionadas] = useState(0);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoLote | null>(null);

  const casillas = () =>
    [...(formulario.current?.querySelectorAll<HTMLInputElement>('input[name="factura"]') ?? [])];

  function alCambiar(e: React.ChangeEvent<HTMLFormElement>) {
    const objetivo = e.target as unknown as HTMLInputElement;
    // Solo cuentan las casillas de la tabla (el formulario también recibe cambios de otros controles).
    if (objetivo.name !== "todas" && objetivo.name !== "factura") return;
    if (objetivo.name === "todas") casillas().forEach((c) => (c.checked = objetivo.checked));
    const marcadas = casillas().filter((c) => c.checked).length;
    const todas = formulario.current?.querySelector<HTMLInputElement>('input[name="todas"]');
    if (todas) todas.checked = marcadas > 0 && marcadas === casillas().length;
    setSeleccionadas(marcadas);
  }

  function limpiar() {
    casillas().forEach((c) => (c.checked = false));
    const todas = formulario.current?.querySelector<HTMLInputElement>('input[name="todas"]');
    if (todas) todas.checked = false;
    setSeleccionadas(0);
  }

  async function aprobar() {
    const ids = casillas().filter((c) => c.checked).map((c) => c.value);
    setEnviando(true);
    setResultado(null);
    const r = await aprobarFacturasEnLote(ids);
    setEnviando(false);
    setConfirmando(false);
    setResultado(r);
    if (!r.error) limpiar();
    router.refresh();
  }

  return (
    <form ref={formulario} onChange={alCambiar} onSubmit={(e) => e.preventDefault()}>
      <Tarjeta titulo={titulo} descripcion={descripcion} acciones={acciones} relleno={false}>
        <div
          role="group"
          aria-label="Aprobar varias facturas a la vez"
          className={`flex flex-col gap-3 border-b border-border px-5 py-3.5 ${seleccionadas > 0 ? "bg-accent-tint" : "bg-surface-muted"}`}
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span aria-live="polite" className="text-sm font-semibold">
              {seleccionadas === 0
                ? "Selección de varias facturas para aprobarlas juntas"
                : seleccionadas === 1
                  ? "1 factura seleccionada"
                  : `${seleccionadas} facturas seleccionadas`}
            </span>
            <Boton
              tamano="sm"
              disabled={seleccionadas === 0}
              cargando={enviando}
              textoCargando="Aprobando…"
              onClick={() => setConfirmando(true)}
            >
              Aprobar seleccionadas
            </Boton>
            {seleccionadas > 0 && !enviando && (
              <Boton variante="sutil" tamano="sm" onClick={limpiar}>
                Quitar selección
              </Boton>
            )}
          </div>

          {/* Resultado del lote: siempre montado para que el lector de pantalla lo anuncie. */}
          <div aria-live="polite" className="flex flex-col gap-2 empty:hidden">
            {resultado?.error && (
              <Aviso tono="error" compacto>
                {resultado.error} Conviene revisar la selección y volver a intentarlo.
              </Aviso>
            )}
            {resultado && !resultado.error && resultado.aprobadas.length > 0 && (
              <Aviso
                tono="exito"
                compacto
                resultado
                titulo={
                  resultado.aprobadas.length === 1 ? "Se aprobó 1 factura." : `Se aprobaron ${resultado.aprobadas.length} facturas.`
                }
              >
                Cada aprobación quedó en la bitácora. Ya cuentan en el resumen de su periodo.
              </Aviso>
            )}
            {resultado && !resultado.error && resultado.noAprobadas.length > 0 && (
              <Aviso
                tono="aviso"
                compacto
                resultado
                titulo={
                  resultado.noAprobadas.length === 1
                    ? "1 factura no se aprobó. Debe abrirse para resolverla:"
                    : `${resultado.noAprobadas.length} facturas no se aprobaron. Cada una debe abrirse para resolverla:`
                }
              >
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                  {resultado.noAprobadas.map((n) => (
                    <li key={n.id} className="flex flex-col gap-0.5">
                      <Link href={`/revision/${n.id}`} className="font-semibold">
                        {n.descripcion}
                      </Link>
                      <span className="text-text-muted">{n.motivo}</span>
                    </li>
                  ))}
                </ul>
              </Aviso>
            )}
          </div>
        </div>
        {children}
      </Tarjeta>

      <DialogoConfirmacion
        abierto={confirmando}
        titulo={`¿Aprobar ${cuantas(seleccionadas)} con la categoría propuesta?`}
        textoConfirmar={seleccionadas === 1 ? "Sí, aprobar la factura" : `Sí, aprobar las ${seleccionadas} facturas`}
        cargando={enviando}
        alConfirmar={aprobar}
        alCancelar={() => setConfirmando(false)}
      >
        <ul className="m-0 flex flex-col gap-1 pl-5">
          <li>Cada una queda aprobada con la categoría que se ve en la tabla y entra al resumen de su periodo.</li>
          <li>Las que tengan conceptos sin categoría, o sean de un periodo cerrado, no se aprueban y se indican al final.</li>
          <li>Una factura aprobada ya no se puede corregir.</li>
        </ul>
      </DialogoConfirmacion>
    </form>
  );
}
