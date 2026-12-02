"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { IconoMas } from "@/components/Iconos";
import { BandaResultado } from "@/components/ui/Aviso";
import { Boton } from "@/components/ui/Boton";
import { CampoArea, CampoSeleccion, CampoTexto } from "@/components/ui/Campo";
import { DialogoConfirmacion } from "@/components/ui/Dialogo";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { avisar } from "@/components/ui/Toast";
import { ESTADOS_ARCO, estaResuelta, TIPOS_ARCO } from "@/lib/arco";
import { actualizarSolicitudArco, registrarSolicitudArco } from "./acciones";

// Qué significa cada derecho, para elegirlo bien al registrar.
const AYUDA_DERECHO: Record<string, string> = {
  acceso: "Quiere saber qué datos suyos tiene el despacho.",
  rectificacion: "Pide corregir datos que están mal o incompletos.",
  cancelacion: "Pide que se borren sus datos.",
  oposicion: "Pide que sus datos dejen de usarse para algo.",
};

// Alta de una solicitud ARCO (L4).
export function NuevaSolicitudArco({ clientes, hoy }: { clientes: { id: string; nombre: string }[]; hoy: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [registrada, setRegistrada] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [tipo, setTipo] = useState("");

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const datos = new FormData(form);
    setError("");
    setRegistrada("");
    setEnviando(true);
    const r = await registrarSolicitudArco(datos);
    setEnviando(false);
    if (r.error) {
      setError(r.error);
      return;
    }
    setRegistrada(`Se registró la solicitud de ${String(datos.get("titular") ?? "").trim()}. Ya aparece en «Solicitudes por responder» con su fecha límite.`);
    form.reset();
    setTipo("");
    router.refresh();
  }

  return (
    <Tarjeta
      titulo="Registrar una solicitud"
      descripcion="Anótala el mismo día en que llega. La fecha límite de respuesta se calcula sola: 20 días hábiles después de la recepción."
    >
      <form onSubmit={enviar} className="flex flex-col gap-4">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,240px),1fr))] gap-4">
          <CampoTexto id="arco-titular" name="titular" etiqueta="Titular" ayuda="La persona que presenta la solicitud." required maxLength={200} />
          <CampoTexto
            id="arco-contacto"
            name="contacto"
            etiqueta="Medio para responderle"
            opcional
            maxLength={200}
            placeholder="Correo o teléfono"
          />
          <CampoSeleccion
            id="arco-tipo"
            name="tipo"
            etiqueta="Derecho que ejerce"
            ayuda={tipo ? AYUDA_DERECHO[tipo] : "Acceso, rectificación, cancelación u oposición."}
            required
            value={tipo}
            onChange={(e) => setTipo(e.target.value)}
          >
            <option value="" disabled>Elige uno</option>
            {Object.entries(TIPOS_ARCO).map(([clave, nombre]) => <option key={clave} value={clave}>{nombre}</option>)}
          </CampoSeleccion>
          <CampoTexto id="arco-recibida" name="recibida_el" type="date" etiqueta="Recibida el" required defaultValue={hoy} max={hoy} />
          <CampoSeleccion id="arco-cliente" name="cliente_id" etiqueta="Cliente relacionado" opcional defaultValue="">
            <option value="">Ninguno</option>
            {clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </CampoSeleccion>
        </div>
        <CampoArea
          id="arco-descripcion"
          name="descripcion"
          etiqueta="Qué pide"
          ayuda="Con sus palabras: qué datos y qué quiere que se haga con ellos."
          required
          maxLength={2000}
          rows={3}
        />
        <BandaResultado ok={registrada} error={error} />
        <Boton type="submit" cargando={enviando} textoCargando="Registrando…" icono={<IconoMas size={16} />}>
          Registrar solicitud
        </Boton>
      </form>
    </Tarjeta>
  );
}

// Cambio de estado y resolución de una solicitud abierta.
export function ActualizarSolicitudArco({
  id, titular, estado, resolucion, hoy,
}: { id: string; titular?: string; estado: string; resolucion: string | null; hoy: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [errorResolucion, setErrorResolucion] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [elegido, setElegido] = useState(estado);
  const [porConfirmar, setPorConfirmar] = useState<FormData | null>(null); // resolver no se puede deshacer: se pregunta
  const resolver = estaResuelta(elegido);

  async function guardar(datos: FormData) {
    setError("");
    setEnviando(true);
    const r = await actualizarSolicitudArco(id, datos);
    setEnviando(false);
    setPorConfirmar(null);
    if (r.error) return setError(r.error);
    avisar(estaResuelta(String(datos.get("estado"))) ? "La solicitud quedó resuelta." : "Se guardó el avance de la solicitud.");
    router.refresh();
  }

  function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    setError("");
    setErrorResolucion("");
    if (!estaResuelta(String(datos.get("estado")))) return void guardar(datos);
    // El servidor lo vuelve a revisar; aquí solo se evita abrir la confirmación sin la respuesta escrita.
    if (String(datos.get("resolucion") ?? "").trim().length < 5) {
      return setErrorResolucion("Para resolver, escribe qué se respondió al titular.");
    }
    setPorConfirmar(datos);
  }

  return (
    <form onSubmit={enviar} aria-label={titular ? `Responder la solicitud de ${titular}` : "Responder la solicitud"} className="flex flex-col gap-4 border-t border-border-row pt-4">
      <div className="flex flex-col gap-0.5">
        <h4 className="m-0 text-body font-semibold">Avance y respuesta</h4>
        <p className="m-0 text-sm text-text-muted">
          Mientras la atiendes, déjala «En proceso». Cuando ya le respondiste al titular, elige si fue procedente o
          improcedente y escribe qué se le respondió.
        </p>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <CampoSeleccion
          id={`arco-estado-${id}`}
          name="estado"
          etiqueta="Estado"
          value={elegido}
          onChange={(e) => { setElegido(e.target.value); setErrorResolucion(""); }}
          claseCampo="w-full sm:w-[260px]"
        >
          {Object.entries(ESTADOS_ARCO).map(([clave, nombre]) => <option key={clave} value={clave}>{nombre}</option>)}
        </CampoSeleccion>
        {resolver && (
          <CampoTexto
            id={`arco-respondida-${id}`}
            name="respondida_el"
            type="date"
            etiqueta="Respondida el"
            ayuda="El día en que se le respondió al titular."
            defaultValue={hoy}
            max={hoy}
            claseCampo="w-full sm:w-[220px]"
          />
        )}
      </div>
      <CampoArea
        id={`arco-resolucion-${id}`}
        name="resolucion"
        etiqueta={resolver ? "Qué se respondió al titular" : "Notas de la respuesta"}
        opcional={!resolver}
        ayuda={resolver ? "Obligatoria para resolver. Queda como constancia y ya no se podrá cambiar." : "Puedes ir anotando lo que se le responderá."}
        error={errorResolucion || undefined}
        defaultValue={resolucion ?? ""}
        maxLength={2000}
        rows={2}
      />
      <BandaResultado error={error} />
      <Boton type="submit" variante="secundario" cargando={enviando && !porConfirmar} textoCargando="Guardando…">
        {resolver ? "Resolver la solicitud" : "Guardar avance"}
      </Boton>

      <DialogoConfirmacion
        abierto={porConfirmar !== null}
        titulo={`¿Resolver la solicitud${titular ? ` de ${titular}` : ""} como ${elegido === "procedente" ? "procedente" : "improcedente"}?`}
        textoConfirmar="Sí, resolver la solicitud"
        cargando={enviando}
        alConfirmar={() => { if (porConfirmar) void guardar(porConfirmar); }}
        alCancelar={() => setPorConfirmar(null)}
      >
        <p className="m-0">Una solicitud resuelta ya no se puede cambiar: su estado, la respuesta y la fecha quedan como constancia.</p>
      </DialogoConfirmacion>
    </form>
  );
}
