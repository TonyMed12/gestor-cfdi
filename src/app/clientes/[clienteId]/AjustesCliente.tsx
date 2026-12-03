"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconoMas, IconoRecargar } from "@/components/Iconos";
import { BandaResultado } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { CampoTexto, Casilla } from "@/components/ui/Campo";
import { Insignia } from "@/components/ui/Insignia";
import { avisar } from "@/components/ui/Toast";
import { editarCategoria } from "@/app/categorias/acciones";
import { BorrarCategoria } from "@/app/categorias/BorrarCategoria";
import { nombreMes } from "@/lib/formato";
import { actualizarCliente, guardarCategoriaCliente, reconsultarPeriodo } from "./acciones";

export function EditarCliente({ clienteId, razonSocial, activo, correo, telefono }: {
  clienteId: string;
  razonSocial: string;
  activo: boolean;
  correo?: string | null;
  telefono?: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setEnviando(true);
    const resultado = await actualizarCliente(clienteId, new FormData(e.currentTarget));
    setEnviando(false);
    if (resultado.error) return setError(resultado.error);
    avisar("Se guardaron los datos del cliente.");
    router.refresh();
  }

  return (
    <form onSubmit={guardar} className="flex flex-col gap-4">
      <CampoTexto
        id="razon-social"
        name="razon_social"
        required
        maxLength={160}
        defaultValue={razonSocial}
        etiqueta="Razón social"
        ayuda="El RFC no se puede cambiar: con él se reconoce de quién es cada factura."
        claseCampo="w-full max-w-[520px]"
      />
      <CampoTexto
        id="correo-cliente"
        name="correo"
        type="email"
        maxLength={200}
        defaultValue={correo ?? ""}
        etiqueta="Correo (opcional)"
        ayuda="Para enviarle el aviso de documentos faltantes."
        claseCampo="w-full max-w-[520px]"
      />
      <CampoTexto
        id="telefono-cliente"
        name="telefono"
        inputMode="tel"
        maxLength={30}
        defaultValue={telefono ?? ""}
        etiqueta="Teléfono (opcional)"
        ayuda="De 10 a 15 dígitos. Con él, el aviso abre su chat de WhatsApp."
        claseCampo="w-full max-w-[520px]"
      />
      <Casilla
        name="activo"
        defaultChecked={activo}
        etiqueta="Cliente activo"
        ayuda="Si lo desmarcas deja de recibir facturas nuevas por la bandeja de entrada, por su enlace de envío y por correo. Lo ya recibido se conserva."
      />
      <div>
        <Boton type="submit" cargando={enviando} textoCargando="Guardando…">
          Guardar cambios
        </Boton>
      </div>
      <BandaResultado error={error} />
    </form>
  );
}

export function CategoriasDelCliente({ clienteId, categorias, delDespacho }: {
  clienteId: string;
  delDespacho: { id: string; nombre: string }[];
  categorias: { id: string; nombre: string; deducibleDefault: boolean }[];
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function agregar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const nombre = String(new FormData(form).get("nombre") ?? "").trim();
    setError("");
    setEnviando(true);
    const resultado = await guardarCategoriaCliente(clienteId, new FormData(form));
    setEnviando(false);
    if (resultado.error) return setError(resultado.error);
    form.reset();
    avisar(`Se agregó la categoría «${nombre}» a este cliente.`);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      {categorias.length === 0 ? (
        <p className="m-0 text-sm text-text-muted">
          Este cliente todavía no tiene categorías propias: usa las del despacho. Agrega una si necesita un grupo que los
          demás clientes no usan.
        </p>
      ) : (
        <ul aria-label="Categorías propias del cliente" className="m-0 flex list-none flex-col divide-y divide-border-row rounded-card border border-border p-0 text-body">
          {categorias.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
              <span className="font-semibold">{c.nombre}</span>
              <Insignia tono={c.deducibleDefault ? "exito" : "neutro"} icono={false}>
                {c.deducibleDefault ? "Deducible" : "No deducible"}
              </Insignia>
              <details className="w-full">
                <summary className="cursor-pointer text-sm font-semibold text-accent-soft-text">Editar o borrar</summary>
                <div className="mt-2 flex flex-col gap-3">
                  <EditarCategoriaDelCliente categoria={c} />
                  <BorrarCategoria id={c.id} nombre={c.nombre} destinos={[...categorias, ...delDespacho]} />
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={agregar} className="flex flex-wrap items-end gap-3">
        <CampoTexto
          id="categoria-nueva"
          name="nombre"
          required
          maxLength={60}
          placeholder="Nombre"
          etiqueta="Nueva categoría"
          claseCampo="min-w-[220px] flex-1 sm:max-w-[360px]"
        />
        <Casilla name="deducible" defaultChecked etiqueta="Deducible" />
        <Boton type="submit" variante="secundario" cargando={enviando} textoCargando="Guardando…" icono={<IconoMas size={16} />}>
          Agregar categoría
        </Boton>
      </form>
      <BandaResultado error={error} />
    </div>
  );
}

function EditarCategoriaDelCliente({ categoria }: { categoria: { id: string; nombre: string; deducibleDefault: boolean } }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setEnviando(true);
    const r = await editarCategoria(categoria.id, new FormData(e.currentTarget));
    setEnviando(false);
    if (r.error) return setError(r.error);
    avisar("Se guardó la categoría.");
    router.refresh();
  }

  return (
    <form onSubmit={guardar} className="flex flex-wrap items-end gap-3">
      <CampoTexto id={`nombre-${categoria.id}`} name="nombre" required maxLength={60} defaultValue={categoria.nombre}
        etiqueta="Nombre" claseCampo="min-w-[220px] flex-1 sm:max-w-[360px]" />
      <Casilla name="deducible" defaultChecked={categoria.deducibleDefault} etiqueta="Deducible" />
      <Boton type="submit" tamano="sm" cargando={enviando} textoCargando="Guardando…">Guardar cambios</Boton>
      <BandaResultado error={error} />
    </form>
  );
}

// Vuelve a consultar al SAT las facturas de un periodo abierto (C8) para detectar cancelaciones antes de cerrarlo.
// Se usa en la ficha del cliente, en el detalle del periodo y en el resumen.
export function ReconsultarPeriodo({ clienteId, mesAnio }: { clienteId: string; mesAnio: string }) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);

  async function reconsultar() {
    setEnviando(true);
    setResultado(null);
    const r = await reconsultarPeriodo(clienteId, mesAnio);
    setEnviando(false);
    setResultado(r);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <Boton
          variante="secundario"
          onClick={reconsultar}
          cargando={enviando}
          textoCargando="Consultando al SAT…"
          icono={<IconoRecargar size={16} />}
          className="whitespace-normal py-2 text-left"
        >
          Consultar al SAT las facturas de {nombreMes(mesAnio)}
        </Boton>
      </div>
      <BandaResultado ok={resultado?.ok ? resultado.texto : undefined} error={resultado && !resultado.ok ? resultado.texto : undefined} />
    </div>
  );
}
