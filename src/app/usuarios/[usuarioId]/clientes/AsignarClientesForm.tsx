"use client";

import { useState } from "react";
import { IconoCarpeta } from "@/components/Iconos";
import { BandaResultado } from "@/components/ui/Aviso";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import { CampoTexto, Casilla } from "@/components/ui/Campo";
import { Insignia } from "@/components/ui/Insignia";
import { EstadoVacio } from "@/components/ui/Pagina";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { guardarClientesDeUsuario } from "../../acciones";

type Cliente = { id: string; razonSocial: string; rfc: string; activo: boolean };

const normal = (texto: string) => texto.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function AsignarClientesForm({ usuarioId, clientes, asignados }: { usuarioId: string; clientes: Cliente[]; asignados: string[] }) {
  const [marcados, setMarcados] = useState(() => new Set(asignados));
  const [guardados, setGuardados] = useState(() => new Set(asignados)); // lo último que quedó guardado
  const [busqueda, setBusqueda] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<{ texto: string; bien: boolean } | null>(null);

  function alternar(id: string, marcado: boolean) {
    setMensaje(null);
    setMarcados((previos) => {
      const nuevos = new Set(previos);
      if (marcado) nuevos.add(id);
      else nuevos.delete(id);
      return nuevos;
    });
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setMensaje(null);
    const enviados = [...marcados];
    const r = await guardarClientesDeUsuario(usuarioId, enviados);
    setGuardando(false);
    if (!r.error) setGuardados(new Set(enviados));
    setMensaje(
      r.error
        ? { texto: r.error, bien: false }
        : { texto: enviados.length === 1 ? "Se guardó la asignación: 1 cliente." : `Se guardó la asignación: ${enviados.length} clientes.`, bien: true },
    );
  }

  if (clientes.length === 0) {
    return (
      <Tarjeta etiqueta="Clientes del despacho">
        <EstadoVacio
          icono={<IconoCarpeta size={22} />}
          titulo="Aún no hay clientes en el despacho"
          descripcion="Primero debe darse de alta un cliente; después podrá asignarse aquí."
          accion={<BotonEnlace href="/clientes">Ir a clientes</BotonEnlace>}
        />
      </Tarjeta>
    );
  }

  const filtro = normal(busqueda.trim());
  const visibles = filtro ? clientes.filter((c) => normal(`${c.razonSocial} ${c.rfc}`).includes(filtro)) : clientes;
  const hayCambios = marcados.size !== guardados.size || [...marcados].some((id) => !guardados.has(id));

  // Con búsqueda, "marcar" y "quitar" actúan solo sobre lo que se ve.
  function marcarVisibles(marcar: boolean) {
    setMensaje(null);
    setMarcados((previos) => {
      const nuevos = new Set(previos);
      for (const c of visibles) {
        if (marcar) nuevos.add(c.id);
        else nuevos.delete(c.id);
      }
      return nuevos;
    });
  }

  return (
    <form onSubmit={guardar}>
      <Tarjeta
        titulo="Clientes del despacho"
        descripcion={`${marcados.size} de ${clientes.length} asignados`}
        relleno={false}
      >
        <div className="flex flex-wrap items-end gap-3 border-b border-border px-5 py-4">
          <CampoTexto
            id="buscar-cliente"
            type="search"
            etiqueta="Buscar cliente"
            placeholder="Nombre o RFC"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            // Intro en el buscador no debe guardar la asignación.
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
            claseCampo="min-w-[200px] flex-1 sm:max-w-[360px]"
          />
          <div className="flex flex-wrap gap-2">
            <Boton variante="secundario" onClick={() => marcarVisibles(true)} disabled={visibles.length === 0}>
              {filtro ? "Marcar los que se ven" : "Marcar todos"}
            </Boton>
            <Boton variante="sutil" onClick={() => marcarVisibles(false)} disabled={visibles.length === 0}>
              {filtro ? "Quitar los que se ven" : "Quitar todos"}
            </Boton>
          </div>
        </div>

        {visibles.length === 0 ? (
          <EstadoVacio
            compacto
            titulo="Ningún cliente coincide con la búsqueda"
            descripcion="Conviene verificar la escritura o borrar la búsqueda para ver a todos."
            accion={<Boton variante="secundario" onClick={() => setBusqueda("")}>Borrar la búsqueda</Boton>}
          />
        ) : (
          <ul aria-label="Clientes" className="m-0 flex list-none flex-col divide-y divide-border-row p-0">
            {visibles.map((c) => (
              <li key={c.id} className={`px-5 ${marcados.has(c.id) ? "bg-accent-tint" : ""}`}>
                <Casilla
                  checked={marcados.has(c.id)}
                  onChange={(e) => alternar(c.id, e.target.checked)}
                  className="py-1.5"
                  etiqueta={
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-body">
                      <span className="font-semibold">{c.razonSocial}</span>
                      <span className="font-mono text-sm text-text-muted">{c.rfc}</span>
                      {!c.activo && <Insignia tono="neutro">Desactivado</Insignia>}
                    </span>
                  }
                />
              </li>
            ))}
          </ul>
        )}

        {/* Barra de guardado: queda a la vista al pie aunque la lista sea larga. */}
        <div className="sticky bottom-0 flex flex-col gap-3 rounded-b-card border-t border-border bg-surface-muted px-5 py-3.5">
          <BandaResultado ok={mensaje?.bien ? mensaje.texto : undefined} error={mensaje && !mensaje.bien ? mensaje.texto : undefined} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-text-muted" aria-live="polite">
              {hayCambios ? "Hay cambios sin guardar." : mensaje?.bien ? "" : "Sin cambios por guardar."}
            </span>
            <div className="flex flex-wrap gap-2">
              <BotonEnlace href="/usuarios" variante="secundario">Volver a usuarios</BotonEnlace>
              <Boton type="submit" cargando={guardando} textoCargando="Guardando…">
                Guardar asignación
              </Boton>
            </div>
          </div>
        </div>
      </Tarjeta>
    </form>
  );
}
