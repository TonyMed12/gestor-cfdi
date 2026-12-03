"use client";

import { useState } from "react";
import { IconoAbrirExterno } from "@/components/Iconos";
import { Asistente } from "@/components/ui/Asistente";
import { Aviso, BandaResultado } from "@/components/ui/Aviso";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import { enlaceMailto, enlaceWhatsapp, LARGO_MAXIMO_ENLACE, type MedioAviso } from "@/lib/avisos";
import { registrarAviso } from "./acciones";

const NOMBRE_MEDIO: Record<MedioAviso, string> = {
  copiar: "copiando el texto",
  correo: "en tu programa de correo",
  whatsapp: "en WhatsApp",
};

const cuantos = (n: number, uno: string, varios: string) => (n === 1 ? `1 ${uno}` : `${n} ${varios}`);

// I2: el aviso para el cliente, listo para copiar o abrir en el correo o en WhatsApp de quien lo manda.
// Cada salida queda en la bitácora. Aún no hay servicio de correo: el sistema no lo envía por sí mismo.
// Va por pasos: qué se le pide → el mensaje → mandarlo.
export function AvisoCliente({
  clienteId,
  cliente,
  asunto,
  texto,
  faltantes,
  ilegibles,
  correo,
  telefono,
}: {
  correo?: string | null; // T8: destinatario del correo
  telefono?: string | null;
  clienteId: string;
  cliente?: string; // razón social, para los textos
  asunto: string;
  texto: string;
  faltantes?: number; // cuántos documentos se le piden
  ilegibles?: number; // cuántos archivos suyos no se pudieron leer
}) {
  const [estado, setEstado] = useState<{ ok: boolean; texto: string } | null>(null);
  // Por qué medios salió el aviso en esta visita y a qué hora salió el primero (para el resumen final).
  const [medios, setMedios] = useState<MedioAviso[]>([]);
  const [hora, setHora] = useState("");
  const aviso = { asunto, texto };
  const destinatario = cliente ?? "el cliente";

  async function registrar(medio: MedioAviso, hecho: string) {
    setEstado(null);
    const r = await registrarAviso(clienteId, medio);
    setEstado(r.ok ? { ok: true, texto: `${hecho} ${r.texto}` } : r);
    if (!r.ok) return; // no quedó en la bitácora: el paso no se da por hecho y el error dice qué pasó
    setMedios((m) => (m.includes(medio) ? m : [...m, medio]));
    setHora((h) => h || new Date().toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" }));
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(`${asunto}\n\n${texto}`);
    } catch {
      return setEstado({ ok: false, texto: "No se pudo copiar. Selecciona el texto del paso anterior y cópialo a mano." });
    }
    await registrar("copiar", "Texto copiado.");
  }

  const partes = [
    faltantes ? cuantos(faltantes, "documento que falta", "documentos que faltan") : "",
    ilegibles ? cuantos(ilegibles, "archivo que no se pudo leer", "archivos que no se pudieron leer") : "",
  ].filter(Boolean);

  return (
    <Asistente
      titulo="Avisar al cliente"
      textoTerminar="Ya lo mandé"
      resumen={
        <Aviso tono="exito" resultado titulo={`Aviso para ${destinatario} listo`}>
          <span>
            Lo sacaste {medios.map((m) => NOMBRE_MEDIO[m]).join(" y ")}
            {hora ? `, hoy a las ${hora}` : ""}. Recuerda que el sistema no lo envía por sí mismo: lo mandas tú desde tu
            correo o tu WhatsApp.
          </span>
          <span>
            Cuando el cliente mande los documentos, súbelos en &quot;Recibir facturas&quot;: los faltantes se quitan solos de esta
            lista.
          </span>
        </Aviso>
      }
      pasos={[
        {
          id: "lista",
          titulo: "Qué se le pide",
          encabezado: "Revisa qué se le va a pedir",
          contenido: (
            <div className="flex flex-col gap-2 text-sm">
              <p className="m-0 text-body">
                El aviso para {destinatario} incluye {partes.length > 0 ? partes.join(" y ") : "lo que aparece en esta página"}.
              </p>
              <p className="m-0 text-text-muted">
                Es la misma lista de arriba, redactada para el cliente: no lleva notas internas ni clasificaciones. Si algo
                de la lista ya llegó, súbelo antes de avisar para no pedirlo de más.
              </p>
            </div>
          ),
        },
        {
          id: "mensaje",
          titulo: "El mensaje",
          encabezado: "Lee el mensaje antes de mandarlo",
          descripcion: "Así lo va a recibir el cliente. No se puede editar aquí: si quieres cambiar algo, cópialo y ajústalo en tu correo.",
          contenido: (
            <>
              <div className="flex flex-col gap-1">
                <span className="text-sm font-semibold">Asunto</span>
                <span className="text-body">{asunto}</span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-sm font-semibold">Mensaje</span>
                <pre
                  tabIndex={0}
                  aria-label="Texto del aviso para el cliente"
                  className="m-0 max-h-[420px] overflow-auto rounded-card border border-border-row bg-surface-muted p-4 font-sans text-sm whitespace-pre-wrap"
                >
                  {texto}
                </pre>
              </div>
            </>
          ),
        },
        {
          id: "mandar",
          titulo: "Mandarlo",
          encabezado: "Elige cómo lo mandas",
          descripcion:
            "El sistema no lo envía solo: cópialo o ábrelo en tu correo o en WhatsApp y mándalo tú. Cada salida queda en la bitácora.",
          puedeSeguir: medios.length > 0,
          motivoBloqueo: "Copia el texto o ábrelo en tu correo o en WhatsApp para continuar.",
          contenido: (
            <>
              <div className="flex flex-wrap gap-2.5">
                <Boton onClick={copiar}>Copiar el texto</Boton>
                {correo && (
                  <BotonEnlace
                    href={enlaceMailto(aviso, correo)}
                    externo
                    target="_self"
                    variante="secundario"
                    onClick={() => registrar("correo", "Se abrió tu programa de correo.")}
                  >
                    Enviar por correo
                  </BotonEnlace>
                )}
                <BotonEnlace
                  href={enlaceWhatsapp(aviso, telefono)}
                  externo
                  variante="secundario"
                  iconoFinal={<IconoAbrirExterno size={16} />}
                  onClick={() => registrar("whatsapp", "Se abrió WhatsApp.")}
                >
                  Abrir en WhatsApp
                </BotonEnlace>
              </div>
              <p className="m-0 text-sm text-text-muted">
                {correo ? (
                  <>El correo se abre dirigido a <strong>{correo}</strong>.</>
                ) : (
                  <>
                    Este cliente no tiene correo registrado: copia el texto y mándalo por donde acostumbres, o agrega su
                    correo en los ajustes de su ficha.
                  </>
                )}
              </p>
              {texto.length > LARGO_MAXIMO_ENLACE && (
                <Aviso tono="aviso" compacto>
                  El aviso es largo: en el correo y en WhatsApp se abre recortado. Para mandarlo completo, usa &quot;Copiar el
                  texto&quot;.
                </Aviso>
              )}
              <BandaResultado ok={estado?.ok ? estado.texto : undefined} error={estado && !estado.ok ? estado.texto : undefined} />
            </>
          ),
        },
      ]}
    />
  );
}
