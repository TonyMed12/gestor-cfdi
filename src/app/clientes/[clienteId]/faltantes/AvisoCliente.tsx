"use client";

import { useState } from "react";
import { enlaceMailto, enlaceWhatsapp, LARGO_MAXIMO_ENLACE, type MedioAviso } from "@/lib/avisos";
import { registrarAviso } from "./acciones";

const boton = "inline-flex h-11 items-center rounded-lg border border-[#C9D1DA] bg-surface px-3.5 text-sm font-semibold no-underline";

// I2: el aviso para el cliente, listo para copiar o abrir en el correo o en WhatsApp de quien lo manda.
// Cada salida queda en la bitácora. Aún no hay servicio de correo: el sistema no lo envía por sí mismo.
export function AvisoCliente({ clienteId, asunto, texto }: { clienteId: string; asunto: string; texto: string }) {
  const [estado, setEstado] = useState<{ ok: boolean; texto: string } | null>(null);
  const aviso = { asunto, texto };

  async function registrar(medio: MedioAviso, hecho: string) {
    setEstado(null);
    const r = await registrarAviso(clienteId, medio);
    setEstado(r.ok ? { ok: true, texto: `${hecho} ${r.texto}` } : r);
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(`${asunto}\n\n${texto}`);
    } catch {
      return setEstado({ ok: false, texto: "No se pudo copiar. Selecciona el texto y cópialo a mano." });
    }
    await registrar("copiar", "Texto copiado.");
  }

  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-6">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-lg font-semibold">Aviso para el cliente</h2>
        <p className="m-0 text-[15px] text-text-muted">
          Es el texto que se le manda al cliente: no lleva notas internas ni clasificaciones. Aún no hay servicio de
          correo, así que lo mandas tú: cópialo o ábrelo en tu correo o en WhatsApp.
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold">Asunto</span>
        <span className="text-[15px]">{asunto}</span>
      </div>
      <pre className="m-0 max-h-[420px] overflow-auto rounded-lg border border-[#EEF1F4] bg-[#F8FAFB] p-4 font-sans text-[14px] whitespace-pre-wrap">{texto}</pre>
      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={copiar}
          className="h-11 rounded-lg bg-accent px-3.5 text-sm font-semibold text-white hover:bg-accent-hover"
        >
          Copiar el texto
        </button>
        <a href={enlaceMailto(aviso)} onClick={() => registrar("correo", "Se abrió tu programa de correo.")} className={boton}>
          Abrir en el correo
        </a>
        <a
          href={enlaceWhatsapp(aviso)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => registrar("whatsapp", "Se abrió WhatsApp.")}
          className={boton}
        >
          Abrir en WhatsApp
        </a>
      </div>
      {texto.length > LARGO_MAXIMO_ENLACE && (
        <p className="m-0 text-[13px] text-text-muted">
          El aviso es largo: en el correo y en WhatsApp se abre recortado. Para mandarlo completo, usa «Copiar el texto».
        </p>
      )}
      {estado && (
        <p role={estado.ok ? "status" : "alert"} className={`m-0 text-sm ${estado.ok ? "text-accent-soft-text" : "text-[#B42318]"}`}>
          {estado.texto}
        </p>
      )}
    </section>
  );
}
