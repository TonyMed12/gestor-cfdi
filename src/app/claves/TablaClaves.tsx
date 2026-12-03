"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ClaveEnUso } from "@/lib/datos";
import { guardarClavesCategoria } from "./acciones";
import { SelectorCategoria } from "./SelectorCategoria";
import { IconoAlerta, IconoClave } from "@/components/Iconos";
import { BandaResultado } from "@/components/ui/Aviso";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import { clasesControl } from "@/components/ui/Campo";
import { Insignia } from "@/components/ui/Insignia";
import { EstadoVacio } from "@/components/ui/Pagina";
import { Fila, Tabla, Td, Th } from "@/components/ui/Tabla";

type Opcion = { id: string; nombre: string };

// Tabla de Claves del SAT. Quien puede editar elige cada clave con su selector o marca varias
// y les asigna una categoría en un solo paso (A4).
export function TablaClaves({
  claves,
  categorias,
  puedeEditar,
}: {
  claves: ClaveEnUso[];
  categorias: Opcion[];
  puedeEditar: boolean;
}) {
  const router = useRouter();
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const [categoriaLote, setCategoriaLote] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [resultado, setResultado] = useState<{ ok?: string; error?: string }>({});

  const todas = claves.length > 0 && seleccion.size === claves.length;
  const alternar = (clave: string) =>
    setSeleccion((s) => {
      const nueva = new Set(s);
      if (nueva.has(clave)) nueva.delete(clave);
      else nueva.add(clave);
      return nueva;
    });

  async function asignar() {
    setResultado({});
    setGuardando(true);
    const r = await guardarClavesCategoria([...seleccion], categoriaLote);
    setGuardando(false);
    if (r.error) return setResultado({ error: r.error });
    const nombre = categorias.find((k) => k.id === categoriaLote)?.nombre ?? "";
    setResultado({
      ok: `Se asignó "${nombre}" a ${r.asignadas === 1 ? "1 clave" : `${r.asignadas} claves`}. Las facturas pendientes con esas claves ya se actualizaron.`,
    });
    setSeleccion(new Set());
    setCategoriaLote("");
    router.refresh();
  }

  if (claves.length === 0) {
    return (
      <section className="rounded-card border border-border bg-surface shadow-card">
        <EstadoVacio
          icono={<IconoClave size={22} />}
          titulo="Aún no hay claves"
          descripcion="Las claves aparecen cuando se leen facturas con conceptos. Se comienza al cargar los XML de un cliente."
          accion={<BotonEnlace href="/entrada">Subir facturas</BotonEnlace>}
        />
      </section>
    );
  }

  return (
    <section className="flex flex-col rounded-card border border-border bg-surface shadow-card">
      {puedeEditar && (
        <div
          role="group"
          aria-label="Asignar categoría a varias claves"
          className={`flex flex-col gap-2 rounded-t-card border-b border-border px-5 py-3.5 ${seleccion.size > 0 ? "bg-accent-tint" : "bg-surface-muted"}`}
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="text-sm font-semibold">
              {seleccion.size === 0
                ? "Selección de varias claves para asignarles la misma categoría"
                : seleccion.size === 1
                  ? "1 clave seleccionada"
                  : `${seleccion.size} claves seleccionadas`}
            </span>
            <select
              aria-label="Categoría para las claves seleccionadas"
              value={categoriaLote}
              disabled={guardando || seleccion.size === 0}
              onChange={(e) => setCategoriaLote(e.target.value)}
              className={clasesControl({ compacto: true, className: "w-auto min-w-[240px] px-2.5" })}
            >
              <option value="">Elegir una categoría</option>
              {categorias.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nombre}
                </option>
              ))}
            </select>
            <Boton
              tamano="sm"
              onClick={asignar}
              disabled={seleccion.size === 0 || categoriaLote === ""}
              cargando={guardando}
              textoCargando="Guardando…"
            >
              Asignar a las seleccionadas
            </Boton>
            {seleccion.size > 0 && !guardando && (
              <Boton variante="sutil" tamano="sm" onClick={() => setSeleccion(new Set())}>
                Quitar selección
              </Boton>
            )}
          </div>
          <BandaResultado ok={resultado.ok} error={resultado.error} />
        </div>
      )}

      <Tabla etiqueta="Claves del SAT en uso" minAncho={puedeEditar ? 980 : 860}>
        <thead>
          <tr>
            {puedeEditar && (
              <Th className="w-12">
                {/* La etiqueta agranda la zona de clic de la casilla a 40 px. */}
                <label className="-my-2 flex h-10 w-10 cursor-pointer items-center justify-center">
                  <input
                    type="checkbox"
                    aria-label="Seleccionar todas las claves de esta página"
                    checked={todas}
                    disabled={guardando}
                    onChange={() => setSeleccion(todas ? new Set() : new Set(claves.map((c) => c.clave)))}
                    className="h-[18px] w-[18px]"
                  />
                </label>
              </Th>
            )}
            <Th>Clave</Th>
            <Th>Descripción del SAT</Th>
            <Th>Aparece en</Th>
            <Th alinear="derecha">
              <abbr title="Facturas por revisar o por confirmar: se actualizan si cambias la categoría" className="no-underline">
                Pendientes
              </abbr>
            </Th>
            <Th alinear="derecha">
              <abbr title="Facturas aprobadas: conservan su categoría aunque cambies la clave" className="no-underline">
                Aprobadas
              </abbr>
            </Th>
            <Th>Categoría</Th>
          </tr>
        </thead>
        <tbody>
          {claves.map((c) => (
            <Fila key={c.clave} seleccionada={seleccion.has(c.clave)}>
              {puedeEditar && (
                <Td>
                  <label className="-my-2 flex h-10 w-10 cursor-pointer items-center justify-center">
                    <input
                      type="checkbox"
                      aria-label={`Seleccionar la clave ${c.clave}`}
                      checked={seleccion.has(c.clave)}
                      disabled={guardando}
                      onChange={() => alternar(c.clave)}
                      className="h-[18px] w-[18px]"
                    />
                  </label>
                </Td>
              )}
              <Td mono>{c.clave}</Td>
              <Td>{c.descripcion}</Td>
              <Td atenuada className="text-sm">
                {c.recibidas > 0 && <div>{c.recibidas} {c.recibidas === 1 ? "recibida" : "recibidas"}</div>}
                {c.emitidas > 0 && <div>{c.emitidas} {c.emitidas === 1 ? "emitida" : "emitidas"}</div>}
              </Td>
              <Td alinear="derecha" numero className="font-medium">
                {c.pendientes}
              </Td>
              <Td alinear="derecha" numero atenuada>
                {c.aprobadas}
              </Td>
              <Td>
                {puedeEditar ? (
                  // La key cambia cuando cambia la categoría guardada: así el selector toma el valor nuevo
                  // después de asignar en lote.
                  <SelectorCategoria
                    key={`${c.clave}-${c.categoriaId ?? ""}-${c.porDefecto}`}
                    clave={c.clave}
                    categoriaId={c.categoriaId}
                    sugerida={c.porDefecto}
                    aviso={c.aviso}
                    opciones={categorias}
                  />
                ) : (
                  <div className="flex flex-col items-start gap-1">
                    {c.categoriaId === null ? (
                      <Insignia tono="aviso">Sin categoría</Insignia>
                    ) : (
                      <span>{categorias.find((k) => k.id === c.categoriaId)?.nombre ?? "Sin categoría"}</span>
                    )}
                    {c.porDefecto && <span className="text-small text-text-muted">Sugerida automáticamente</span>}
                    {c.aviso && (
                      <span className="flex items-start gap-1 text-small font-medium text-warn-text">
                        <span className="mt-0.5">
                          <IconoAlerta size={14} />
                        </span>
                        {c.aviso}
                      </span>
                    )}
                  </div>
                )}
              </Td>
            </Fila>
          ))}
        </tbody>
      </Tabla>
    </section>
  );
}
