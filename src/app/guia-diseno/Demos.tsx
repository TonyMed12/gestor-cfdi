"use client";

import { useState } from "react";
import { Asistente } from "@/components/ui/Asistente";
import { Aviso } from "@/components/ui/Aviso";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import { CampoTexto, Casilla } from "@/components/ui/Campo";
import { DialogoConfirmacion } from "@/components/ui/Dialogo";
import { DialogoAviso, type TonoAviso } from "@/components/ui/DialogoAviso";
import { Pestanas } from "@/components/ui/Pestanas";
import { avisar } from "@/components/ui/Toast";
import { VistaPreviaArchivo } from "@/components/ui/VistaPreviaArchivo";

// Ejemplos que necesitan estado del navegador. Todo con datos inventados; no llama a ninguna acción real.

export function DemoDialogo() {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <Boton variante="peligro-sutil" onClick={() => setAbierto(true)}>
        Borrar la regla…
      </Boton>
      <DialogoConfirmacion
        abierto={abierto}
        titulo="¿Borrar la regla del RFC AAA010101AAA?"
        textoConfirmar="Sí, borrar la regla"
        peligro
        alConfirmar={() => {
          setAbierto(false);
          avisar("Se borró la regla del RFC AAA010101AAA.");
        }}
        alCancelar={() => setAbierto(false)}
      >
        <p className="m-0">Las facturas de este emisor volverán a clasificarse por la clave de cada concepto.</p>
      </DialogoConfirmacion>
    </>
  );
}

const EJEMPLOS_AVISO: Record<TonoAviso, { boton: string; titulo: string; mensaje: string; accion?: string }> = {
  aviso: {
    boton: "Aviso con acción",
    titulo: "Faltan 7 facturas por revisar",
    mensaje: "Para cerrar el periodo es necesario aprobar o rechazar todas las facturas pendientes.",
    accion: "Ver en la bandeja",
  },
  error: {
    boton: "Aviso de error",
    titulo: "No se pudo consultar el SAT",
    mensaje: "El servicio del SAT no respondió. Se puede volver a intentar en unos minutos.",
    accion: "Reintentar",
  },
  info: {
    boton: "Aviso informativo",
    titulo: "La sesión está por vencer",
    mensaje: "Conviene guardar los cambios antes de continuar.",
  },
};

export function DemoDialogoAviso() {
  const [tono, setTono] = useState<TonoAviso>("aviso");
  const [abierto, setAbierto] = useState(false);
  const ejemplo = EJEMPLOS_AVISO[tono];
  return (
    <div className="flex flex-wrap gap-2">
      {(Object.keys(EJEMPLOS_AVISO) as TonoAviso[]).map((t) => (
        <Boton
          key={t}
          variante="secundario"
          onClick={() => {
            setTono(t);
            setAbierto(true);
          }}
        >
          {EJEMPLOS_AVISO[t].boton}
        </Boton>
      ))}
      <DialogoAviso
        abierto={abierto}
        tono={tono}
        titulo={ejemplo.titulo}
        accion={ejemplo.accion ? { etiqueta: ejemplo.accion, onClick: () => avisar(`Acción: ${ejemplo.accion}.`) } : undefined}
        alCerrar={() => setAbierto(false)}
      >
        <p className="m-0">{ejemplo.mensaje}</p>
      </DialogoAviso>
    </div>
  );
}

export function DemoAvisosBreves() {
  return (
    <div className="flex flex-wrap gap-2">
      <Boton variante="secundario" onClick={() => avisar("Se guardó la categoría «Papelería».")}>
        Aviso de éxito
      </Boton>
      <Boton variante="secundario" onClick={() => avisar("3 facturas siguen por confirmar.", "aviso")}>
        Aviso de atención
      </Boton>
      <Boton variante="secundario" onClick={() => avisar("No se pudo guardar. Vuelve a intentarlo.", "error")}>
        Aviso de error
      </Boton>
    </div>
  );
}

export function DemoPestanas() {
  return (
    <Pestanas
      etiqueta="Secciones de ejemplo"
      pestanas={[
        { id: "archivos", etiqueta: "Archivos", cuenta: 24, contenido: <p className="m-0 text-sm">Lista de archivos del cliente.</p> },
        { id: "periodos", etiqueta: "Periodos", cuenta: 6, contenido: <p className="m-0 text-sm">Un renglón por mes.</p> },
        { id: "ajustes", etiqueta: "Ajustes", contenido: <p className="m-0 text-sm">Datos del cliente y su enlace de envío.</p> },
      ]}
    />
  );
}

export function DemoAsistente() {
  const [reconsultado, setReconsultado] = useState(false);
  const [exportado, setExportado] = useState(false);
  const [entiendo, setEntiendo] = useState(false);
  const [vuelta, setVuelta] = useState(0);

  return (
    <Asistente
      key={vuelta}
      titulo="Cerrar el periodo de octubre 2026"
      textoTerminar="Cerrar el periodo"
      alCancelar={() => setVuelta((v) => v + 1)}
      alTerminar={async () => {
        await new Promise((r) => setTimeout(r, 600));
      }}
      resumen={
        <>
          <Aviso tono="exito" resultado titulo="Octubre 2026 quedó cerrado">
            38 facturas en el resumen. Cualquier cambio posterior pedirá un motivo y quedará en la bitácora.
          </Aviso>
          <div className="flex flex-wrap gap-2">
            <BotonEnlace href="/resumen">Ver el resumen</BotonEnlace>
            <Boton variante="secundario" onClick={() => setVuelta((v) => v + 1)}>
              Repetir el ejemplo
            </Boton>
          </div>
        </>
      }
      pasos={[
        {
          id: "sat",
          titulo: "Consultar al SAT",
          encabezado: "Vuelve a consultar el estado ante el SAT",
          descripcion: "Una factura pudo cancelarse después de recibirla. Consulta antes de cerrar.",
          contenido: (
            <div className="flex flex-wrap items-center gap-3">
              <Boton variante="secundario" onClick={() => setReconsultado(true)}>
                Consultar las 38 facturas
              </Boton>
              {reconsultado && <span className="text-sm text-success-text">Listo: 38 vigentes, 0 canceladas.</span>}
            </div>
          ),
          puedeSeguir: reconsultado,
          motivoBloqueo: "Consulta al SAT para continuar.",
        },
        {
          id: "pendientes",
          titulo: "Resolver pendientes",
          encabezado: "Resuelve lo que falta",
          descripcion: "No se puede cerrar con facturas por revisar o por confirmar.",
          contenido: (
            <Aviso tono="exito" titulo="No hay pendientes">
              Todas las facturas del periodo están aprobadas o excluidas.
            </Aviso>
          ),
        },
        {
          id: "exportar",
          titulo: "Exportar",
          encabezado: "Exporta el resumen",
          descripcion: "Guarda una copia antes de cerrar. Puedes exportar de nuevo después.",
          contenido: (
            <div className="flex flex-wrap items-center gap-3">
              <Boton variante="secundario" onClick={() => setExportado(true)}>
                Descargar Excel
              </Boton>
              {exportado && <span className="text-sm text-success-text">Descargado.</span>}
            </div>
          ),
        },
        {
          id: "cerrar",
          titulo: "Cerrar",
          encabezado: "Confirma el cierre",
          descripcion: "Un periodo cerrado no se puede reabrir.",
          contenido: (
            <div className="flex flex-col gap-2">
              <CampoTexto id="demo-nota" etiqueta="Nota del cierre" opcional ayuda="Queda en la bitácora." />
              <Casilla
                checked={entiendo}
                onChange={(e) => setEntiendo(e.target.checked)}
                etiqueta="Entiendo que el resumen de octubre 2026 queda fijo"
              />
            </div>
          ),
          puedeSeguir: entiendo,
          motivoBloqueo: "Marca la casilla para cerrar.",
        },
      ]}
    />
  );
}

// Imagen de ejemplo: un SVG en línea, para no depender de ningún archivo guardado.
const IMAGEN_EJEMPLO =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="780" viewBox="0 0 600 780"><rect width="600" height="780" fill="#fffefb"/><rect x="40" y="40" width="520" height="60" fill="#e6f4f0"/><text x="56" y="78" font-family="monospace" font-size="22" fill="#0b6352">FACTURA A-1042 (foto de ejemplo)</text><g fill="#d5dbe2"><rect x="40" y="140" width="320" height="14"/><rect x="40" y="170" width="260" height="14"/><rect x="40" y="240" width="520" height="10"/><rect x="40" y="270" width="520" height="10"/><rect x="40" y="300" width="520" height="10"/><rect x="40" y="330" width="420" height="10"/></g><text x="380" y="700" font-family="monospace" font-size="26" fill="#111827">$4,640.00</text></svg>`,
  );

export function DemoVistasPrevias() {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <VistaPreviaArchivo tipo="xml" nombre="A-1042.xml" url="/guia-diseno/ejemplo-xml" alto={360} />
      <VistaPreviaArchivo tipo="imagen" nombre="foto-factura.png" url={IMAGEN_EJEMPLO} alto={360} />
      <VistaPreviaArchivo
        tipo="pdf"
        nombre="factura-que-falla.pdf"
        obtenerUrl={async () => ({ error: "El archivo ya no está en el almacenamiento (ejemplo de error)." })}
        alto={260}
      />
      <VistaPreviaArchivo tipo="pdf" nombre="se-carga-al-pedirla.pdf" obtenerUrl={async () => ({ error: "Ejemplo sin archivo real." })} cargarAlAbrir={false} alto={260} />
    </div>
  );
}
