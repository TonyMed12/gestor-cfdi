import { getCorreoCliente, type CorreoRecibido } from "@/lib/correo-servidor";
import { DireccionCorreo } from "./DireccionCorreo";

// J2: correo dedicado del cliente en su ficha: la dirección (para copiarla o regenerarla) y los últimos correos
// recibidos o rechazados con su motivo. Solo para administrador y contador: a un auxiliar no se le muestra nada
// (getCorreoCliente lo comprueba con la sesión, sin depender de la página).

const ESTADOS: Record<CorreoRecibido["estado"], string> = {
  procesando: "Procesando",
  recibido: "Recibido",
  parcial: "Recibido en parte",
  rechazado: "Rechazado",
};

const fecha = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City" });

export async function CorreoEntrante({ clienteId, clienteActivo }: { clienteId: string; clienteActivo: boolean }) {
  const correo = await getCorreoCliente(clienteId);
  if (!correo) return null;

  return (
    <section className="flex flex-col gap-5 rounded-xl border border-border bg-surface p-6">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-lg font-semibold">Correo para facturas</h2>
        <p className="m-0 text-[15px] text-text-muted">
          Las facturas (XML, PDF, imágenes o ZIP) que se envíen adjuntas a esta dirección llegan al repositorio de este
          cliente. Solo entran las facturas donde su RFC es el emisor o el receptor.
        </p>
      </div>

      {correo.error ? (
        <p role="alert" className="m-0 text-sm text-warn-soft-text">{correo.error}</p>
      ) : (
        <>
          {!correo.dominioConfigurado && (
            <p role="note" className="m-0 text-sm text-text-muted">
              La recepción por correo aún no está activada: falta configurar el dominio (CORREO_ENTRANTE_DOMINIO).
              {correo.tieneAlias && " La dirección de este cliente ya está reservada y se mostrará al configurarlo."}
            </p>
          )}
          {correo.dominioConfigurado && !correo.webhookActivo && (
            <p role="note" className="m-0 text-sm text-text-muted">
              La dirección ya existe, pero todavía no recibe: falta configurar el secreto del servicio de correo
              (CORREO_ENTRANTE_SECRETO).
            </p>
          )}
          {!clienteActivo && (
            <p role="note" className="m-0 text-sm text-text-muted">
              Cliente desactivado: los correos que lleguen a su dirección se rechazan.
            </p>
          )}
          <DireccionCorreo
            clienteId={clienteId}
            direccionInicial={correo.direccion}
            puedeGenerar={correo.dominioConfigurado}
          />

          <div className="flex flex-col gap-2 border-t border-[#EEF1F4] pt-5">
            <h3 className="m-0 text-base font-semibold">Últimos correos</h3>
            {correo.correos.length === 0 ? (
              <p className="m-0 text-sm text-text-muted">Aún no ha llegado ningún correo a esta dirección.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] border-collapse text-[15px]">
                  <thead>
                    <tr className="text-left text-[13px] text-text-muted">
                      <th className="py-2 pr-3 font-semibold">Recibido</th>
                      <th className="py-2 pr-3 font-semibold">Remitente y asunto</th>
                      <th className="py-2 pr-3 font-semibold">Estado</th>
                      <th className="py-2 font-semibold">Adjuntos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {correo.correos.map((c) => (
                      <tr key={c.id} className="border-t border-[#EEF1F4] align-top">
                        <td className="py-2.5 pr-3 whitespace-nowrap">{fecha(c.recibidoEn)}</td>
                        <td className="py-2.5 pr-3">
                          <div className="break-all font-semibold">{c.remitente || "—"}</div>
                          <div className="text-[13px] text-text-muted">{c.asunto || "(sin asunto)"}</div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div>{ESTADOS[c.estado] ?? c.estado}</div>
                          {c.motivo && <div className="text-[13px] text-warn-soft-text">{c.motivo}</div>}
                        </td>
                        <td className="py-2.5 text-[13px]">
                          {c.adjuntos.length === 0 ? (
                            <span className="text-text-muted">—</span>
                          ) : (
                            <ul className="m-0 flex list-none flex-col gap-1 p-0">
                              {c.adjuntos.map((a, i) => (
                                <li key={i}>
                                  <span className="font-semibold">{a.nombre}</span>
                                  <span className={a.bien ? "text-text-muted" : "text-warn-soft-text"}> · {a.texto}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
