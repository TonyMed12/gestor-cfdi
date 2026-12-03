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
      return setEstado({ ok: false, texto: "No se pudo copiar. El texto del paso anterior puede seleccionarse y copiarse a mano." });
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
            El aviso se preparó por {medios.map((m) => NOMBRE_MEDIO[m]).join(" y ")}
            {hora ? `, hoy a las ${hora}` : ""}. El sistema no lo envía por sí mismo: debe enviarse desde el correo o desde WhatsApp.
          </span>
          <span>
            Cuando el cliente envíe los documentos, se cargan en &quot;Recibir facturas&quot;: los faltantes salen solos de esta lista.
          </span>
        </Aviso>
      }
      pasos={[
        {
          id: "lista",
          titulo: "Qué se le pide",
          encabezado: "Revisión de lo que se va a solicitar",
          contenido: (
            <div className="flex flex-col gap-2 text-sm">
              <p className="m-0 text-body">
                El aviso para {destinatario} incluye {partes.length > 0 ? partes.join(" y ") : "lo que aparece en esta página"}.
              </p>
              <p className="m-0 text-text-muted">
                Es la misma lista superior, redactada para el cliente, sin notas internas ni clasificaciones. Lo que ya haya llegado debe cargarse antes de avisar.
              </p>
            </div>
          ),
        },
        {
          id: "mensaje",
          titulo: "El mensaje",
          encabezado: "Lectura del mensaje antes de enviarlo",
          descripcion: "Así lo recibirá el cliente. No se puede editar aquí: para cambiarlo, puede copiarse y ajustarse en el correo.",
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
          encabezado: "Forma de envío",
          descripcion:
            "El sistema no envía el aviso por sí mismo: el texto puede copiarse o abrirse en el correo o en WhatsApp para enviarlo desde ahí. Cada salida queda registrada en la bitácora.",
          puedeSeguir: medios.length > 0,
          motivoBloqueo: "Para continuar, copiar el texto o abrirlo en el correo o en WhatsApp.",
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
                    onClick={() => registrar("correo", "Se abrió el programa de correo.")}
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
                    Este cliente no tiene correo registrado: puede copiarse el texto y enviarse por el medio habitual, o agregarse su correo en los ajustes de su ficha.
                  </>
                )}
              </p>
              {texto.length > LARGO_MAXIMO_ENLACE && (
                <Aviso tono="aviso" compacto>
                  El aviso es largo: en el correo y en WhatsApp se abre recortado. Para enviarlo completo se usa &quot;Copiar el texto&quot;.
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
