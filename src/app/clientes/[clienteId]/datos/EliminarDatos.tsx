"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { IconoDescargar, IconoRecargar } from "@/components/Iconos";
import { Asistente } from "@/components/ui/Asistente";
import { Aviso } from "@/components/ui/Aviso";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import { CampoArea, CampoTexto, Casilla } from "@/components/ui/Campo";
import { DialogoConfirmacion } from "@/components/ui/Dialogo";
import { MOTIVO_MAXIMO, MOTIVO_MINIMO, revisarConfirmacion } from "@/lib/eliminacion";
import { eliminarDatosCliente } from "./acciones";

// Eliminar los datos de un cliente (D5), por pasos: qué se borra → exportar antes → confirmar.
// Confirmación fuerte: escribir su RFC y, si hay facturas en retención (L5), declarar que el cliente lo pidió y por
// qué; al final, un diálogo que pide confirmarlo otra vez. El servidor y la base vuelven a revisarlo todo.
export function EliminarDatos({
  clienteId,
  razonSocial,
  rfc,
  facturasEnRetencion,
  puedeEliminar,
  diasVigencia,
  ultimaExportacion,
}: {
  clienteId: string;
  razonSocial: string;
  rfc: string;
  facturasEnRetencion: number;
  puedeEliminar: boolean; // hay una exportación completa y vigente
  diasVigencia?: number; // cuántos días vale una exportación (para los textos)
  ultimaExportacion?: string; // cuándo y quién hizo la última exportación completa (para los textos)
}) {
  const router = useRouter();
  const [rfcEscrito, setRfcEscrito] = useState("");
  const [aSolicitud, setASolicitud] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  const revisar = () =>
    revisarConfirmacion({ rfcEscrito, rfcCliente: rfc, aSolicitudDelCliente: aSolicitud, motivo, facturasEnRetencion });

  // Último paso del asistente: revisa lo escrito y, si está bien, abre el diálogo. No elimina nada todavía.
  function pedirConfirmacion(): string | false {
    if (!puedeEliminar) return "Primero debe descargarse la exportación completa (paso 2) y comprobarse de nuevo.";
    const revision = revisar();
    if (!revision.ok) return revision.error;
    setError("");
    setConfirmando(true);
    return false;
  }

  async function eliminar() {
    setError("");
    const revision = revisar();
    if (!revision.ok || !puedeEliminar) {
      setError(revision.ok ? "Primero debe descargarse la exportación completa y comprobarse de nuevo." : revision.error);
      return;
    }
    setEnviando(true);
    const r = await eliminarDatosCliente(clienteId, rfcEscrito, aSolicitud, motivo);
    setEnviando(false);
    if (r.error) {
      setError(r.error);
      return;
    }
    router.push("/clientes/eliminados");
    router.refresh();
  }

  const enRetencion =
    facturasEnRetencion === 1 ? "1 factura" : `${facturasEnRetencion.toLocaleString("es-MX")} facturas`;
  const vigencia = diasVigencia ? `de los últimos ${diasVigencia} días` : "reciente";

  return (
    <>
      <Asistente
        titulo="Eliminar los datos del cliente"
        textoTerminar="Eliminar los datos del cliente"
        peligro
        alTerminar={pedirConfirmacion}
        pasos={[
          {
            id: "que",
            titulo: "Qué se borra",
            encabezado: `Esto es lo que se va a borrar de ${razonSocial}`,
            textoSiguiente: "Entiendo, continuar",
            contenido: (
              <>
                <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-sm">
                  <li>El cliente y todos sus archivos originales (XML, PDF, imágenes y ZIP).</li>
                  <li>Sus facturas, con sus conceptos e impuestos.</li>
                  <li>Sus periodos, también los cerrados.</li>
                  <li>Sus categorías propias y sus reglas.</li>
                </ul>
                <Aviso tono="error" titulo="No se puede deshacer">
                  Después de eliminar solo quedan la exportación que descargues y la constancia en la bitácora: quién lo
                  hizo, cuándo, el motivo y cuánto se borró.
                </Aviso>
                {facturasEnRetencion > 0 && (
                  <Aviso tono="aviso" titulo={`Hay ${enRetencion} en retención de cinco años`}>
                    Solo pueden borrarse si el cliente lo pidió al terminar la relación con el despacho. En el último paso se requiere declararlo y escribir el motivo.
                  </Aviso>
                )}
              </>
            ),
          },
          {
            id: "exportar",
            titulo: "Exportar antes",
            encabezado: "Primero se descarga la exportación completa",
            descripcion: `Para eliminar hace falta una exportación completa ${vigencia}, sin archivos ni cambios posteriores. Es la copia que le queda al despacho o que se le entrega al cliente.`,
            puedeSeguir: puedeEliminar,
            motivoBloqueo: "Se requiere descargar la exportación completa y pulsar \"Ya la descargué\".",
            contenido: (
              <>
                {puedeEliminar ? (
                  <Aviso tono="exito" titulo="Hay una exportación completa vigente">
                    {ultimaExportacion ?? "Es posible continuar."}
                  </Aviso>
                ) : (
                  <Aviso tono="aviso" titulo="Falta una exportación completa vigente">
                    {ultimaExportacion ?? "Aún no hay una exportación completa de este cliente."}
                  </Aviso>
                )}
                <div className="flex flex-wrap gap-2">
                  <BotonEnlace
                    href={`/clientes/${clienteId}/datos/exportar`}
                    download
                    variante="secundario"
                    icono={<IconoDescargar size={16} />}
                  >
                    Descargar exportación completa (ZIP)
                  </BotonEnlace>
                  <Boton variante="sutil" icono={<IconoRecargar size={16} />} onClick={() => router.refresh()}>
                    Ya la descargué: comprobar de nuevo
                  </Boton>
                </div>
                <p className="m-0 text-small text-text-muted">
                  La descarga puede tardar varios minutos si hay muchos archivos. Debe terminar antes de comprobar.
                </p>
              </>
            ),
          },
          {
            id: "confirmar",
            titulo: "Confirmar",
            encabezado: "Confirmación de la eliminación de los datos",
            descripcion: "Al pulsar el botón rojo se solicitará una confirmación adicional.",
            puedeSeguir: puedeEliminar && rfcEscrito.trim() !== "",
            motivoBloqueo: puedeEliminar ? "Para confirmar se requiere el RFC del cliente." : "Falta la exportación completa (paso 2).",
            contenido: (
              <>
                <CampoTexto
                  id="rfc-confirmar"
                  value={rfcEscrito}
                  onChange={(e) => setRfcEscrito(e.target.value)}
                  autoComplete="off"
                  required
                  etiqueta={
                    <>
                      Para confirmar, se escribe el RFC del cliente (<span className="font-mono">{rfc}</span>)
                    </>
                  }
                  className="font-mono uppercase"
                  claseCampo="w-full max-w-[320px]"
                />
                <Casilla
                  checked={aSolicitud}
                  onChange={(e) => setASolicitud(e.target.checked)}
                  etiqueta="Declaro que el cliente pidió el borrado de sus datos al terminar la relación con el despacho."
                  ayuda={facturasEnRetencion > 0 ? `Obligatorio: hay ${enRetencion} en retención de cinco años.` : undefined}
                />
                <CampoArea
                  id="motivo-eliminar"
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  maxLength={MOTIVO_MAXIMO}
                  rows={3}
                  etiqueta={facturasEnRetencion > 0 ? `Motivo (mínimo ${MOTIVO_MINIMO} caracteres)` : "Motivo"}
                  opcional={facturasEnRetencion === 0}
                  placeholder="Por ejemplo: el cliente terminó el contrato y pidió por escrito el borrado el 3 de diciembre."
                  ayuda="Queda registrado en la bitácora con el nombre de la persona y la fecha."
                  claseCampo="w-full max-w-[640px]"
                />
              </>
            ),
          },
        ]}
      />

      <DialogoConfirmacion
        abierto={confirmando}
        titulo={`¿Eliminar todos los datos de ${razonSocial}?`}
        textoConfirmar="Sí, eliminar los datos"
        peligro
        cargando={enviando}
        error={error}
        alConfirmar={eliminar}
        alCancelar={() => {
          setConfirmando(false);
          setError("");
        }}
      >
        <p className="m-0">
          Se van a borrar el cliente, sus archivos, facturas, periodos, categorías propias y reglas. Esto no se puede
          deshacer.
        </p>
      </DialogoConfirmacion>
    </>
  );
}
