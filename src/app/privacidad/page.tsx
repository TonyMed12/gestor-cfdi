import type { Metadata } from "next";
import { AVISO_ES_BORRADOR, responsableDe, seccionesAviso, VERSION_AVISO } from "@/lib/aviso-privacidad";

export const metadata: Metadata = { title: "Aviso de privacidad" };
// Los datos del despacho salen de la configuración del servidor al momento de pedir la página.
export const dynamic = "force-dynamic";

// Aviso de privacidad (L4, RNF-12). Página pública: no pide cuenta (excepción en src/proxy.ts), porque también la
// consultan los clientes desde su enlace de envío. El texto está en src/lib/aviso-privacidad.ts.
export default function PrivacidadPage() {
  const responsable = responsableDe(process.env);
  return (
    <main className="mx-auto flex min-h-screen max-w-[760px] flex-col gap-6 px-4 py-10">
      <header className="flex flex-col gap-2">
        <h1 className="m-0 text-[30px] font-bold">Aviso de privacidad</h1>
        <p className="m-0 text-sm text-text-muted">
          {responsable.nombre} · Versión {VERSION_AVISO}
        </p>
      </header>

      {(AVISO_ES_BORRADOR || !responsable.completo) && (
        <p role="note" className="m-0 rounded-xl border border-[#B54708] bg-surface p-4 text-[15px]">
          <strong>Borrador pendiente de revisión legal.</strong> Este texto todavía no ha sido revisado ni aprobado por
          el despacho con su asesor legal; no debe tomarse como el aviso definitivo.
          {!responsable.completo && " Faltan datos del despacho en la configuración (aparecen como «[PENDIENTE: …]»)."}
        </p>
      )}

      {seccionesAviso(responsable).map((s) => (
        <section key={s.titulo} className="flex flex-col gap-2">
          <h2 className="m-0 text-lg font-semibold">{s.titulo}</h2>
          {s.parrafos.map((p, i) => (
            <p key={i} className="m-0 text-[15px] leading-relaxed">{p}</p>
          ))}
          {s.lista && (
            <ul className="m-0 flex list-disc flex-col gap-1 pl-6 text-[15px] leading-relaxed">
              {s.lista.map((l) => <li key={l}>{l}</li>)}
            </ul>
          )}
        </section>
      ))}
    </main>
  );
}
