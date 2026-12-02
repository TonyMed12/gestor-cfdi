import { Aviso } from "@/components/ui/Aviso";
import { Insignia, type Tono } from "@/components/ui/Insignia";
import { EstadoVacio } from "@/components/ui/Pagina";
import { Fila, Tabla, Td, Th } from "@/components/ui/Tabla";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { getCorreoCliente, type CorreoRecibido } from "@/lib/correo-servidor";
import { DireccionCorreo } from "./DireccionCorreo";

// J2: correo dedicado del cliente en su ficha: la dirección (para copiarla o regenerarla) y los últimos correos
// recibidos o rechazados con su motivo. Solo para administrador y contador: a un auxiliar no se le muestra nada
// (getCorreoCliente lo comprueba con la sesión, sin depender de la página).

const ESTADOS: Record<CorreoRecibido["estado"], { texto: string; tono: Tono }> = {
  procesando: { texto: "Procesando", tono: "info" },
  recibido: { texto: "Recibido", tono: "exito" },
  parcial: { texto: "Recibido en parte", tono: "aviso" },
  rechazado: { texto: "Rechazado", tono: "error" },
};

const fecha = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Mexico_City" });

export async function CorreoEntrante({ clienteId, clienteActivo }: { clienteId: string; clienteActivo: boolean }) {
  const correo = await getCorreoCliente(clienteId);
  if (!correo) return null;

  return (
    <Tarjeta
      titulo="Correo para facturas"
      descripcion="Las facturas (XML, PDF, imágenes o ZIP) que se envíen adjuntas a esta dirección llegan al repositorio de este cliente. Solo entran las facturas donde su RFC es el emisor o el receptor."
    >
      {correo.error ? (
        <Aviso tono="error">{correo.error}</Aviso>
      ) : (
        <>
          {!correo.dominioConfigurado && (
            <Aviso tono="info" compacto titulo="La recepción por correo aún no está activada">
              Falta configurar el dominio (CORREO_ENTRANTE_DOMINIO). Pídeselo a quien administra la instalación.
              {correo.tieneAlias && " La dirección de este cliente ya está reservada y se mostrará al configurarlo."}
            </Aviso>
          )}
          {correo.dominioConfigurado && !correo.webhookActivo && (
            <Aviso tono="aviso" compacto titulo="La dirección ya existe, pero todavía no recibe">
              Falta configurar el secreto del servicio de correo (CORREO_ENTRANTE_SECRETO). Pídeselo a quien administra la
              instalación.
            </Aviso>
          )}
          {!clienteActivo && (
            <Aviso tono="aviso" compacto titulo="Cliente desactivado">
              Los correos que lleguen a su dirección se rechazan.
            </Aviso>
          )}
          <DireccionCorreo
            clienteId={clienteId}
            direccionInicial={correo.direccion}
            puedeGenerar={correo.dominioConfigurado}
          />

          <div className="flex flex-col gap-2 border-t border-border-row pt-4">
            <h3 className="m-0 text-body font-semibold">Últimos correos</h3>
            {correo.correos.length === 0 ? (
              <EstadoVacio
                compacto
                titulo="Aún no ha llegado ningún correo a esta dirección"
                descripcion="Cuando llegue uno verás aquí quién lo mandó, qué adjuntos traía y si se recibieron."
              />
            ) : (
              <div className="rounded-card border border-border">
                <Tabla etiqueta="Últimos correos recibidos" minAncho={680}>
                  <thead>
                    <tr>
                      <Th>Recibido</Th>
                      <Th>Remitente y asunto</Th>
                      <Th>Estado</Th>
                      <Th>Adjuntos</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {correo.correos.map((c) => {
                      const estado = ESTADOS[c.estado] ?? { texto: c.estado, tono: "neutro" as const };
                      return (
                        <Fila key={c.id}>
                          <Td className="align-top whitespace-nowrap">{fecha(c.recibidoEn)}</Td>
                          <Td className="align-top">
                            <div className="font-semibold break-all">{c.remitente || "—"}</div>
                            <div className="text-small text-text-muted">{c.asunto || "(sin asunto)"}</div>
                          </Td>
                          <Td className="align-top">
                            <Insignia tono={estado.tono}>{estado.texto}</Insignia>
                            {c.motivo && <div className="mt-1 text-small font-medium text-warn-text">{c.motivo}</div>}
                          </Td>
                          <Td className="align-top text-small">
                            {c.adjuntos.length === 0 ? (
                              <span className="text-text-muted">Sin adjuntos</span>
                            ) : (
                              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                                {c.adjuntos.map((a, i) => (
                                  <li key={i}>
                                    <span className="font-semibold break-all">{a.nombre}</span>
                                    <span className={a.bien ? "text-text-muted" : "font-medium text-warn-text"}>
                                      {" "}· <span className="sr-only">{a.bien ? "Recibido: " : "No se recibió: "}</span>
                                      {a.texto}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </Td>
                        </Fila>
                      );
                    })}
                  </tbody>
                </Tabla>
              </div>
            )}
          </div>
        </>
      )}
    </Tarjeta>
  );
}
