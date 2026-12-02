import { AppShell } from "@/components/AppShell";
import { IconoEscudo, IconoReloj } from "@/components/Iconos";
import { Aviso } from "@/components/ui/Aviso";
import { Ayuda } from "@/components/ui/Ayuda";
import { BotonEnlace } from "@/components/ui/Boton";
import { Insignia, type Tono } from "@/components/ui/Insignia";
import { EncabezadoPagina, EstadoVacio } from "@/components/ui/Pagina";
import { Fila, Tabla, Td, Th } from "@/components/ui/Tabla";
import { RejillaCifras, Tarjeta, TarjetaCifra } from "@/components/ui/Tarjeta";
import { ESTADOS_ARCO, estaResuelta, plazoArco, TIPOS_ARCO, type EstadoArco, type TipoArco } from "@/lib/arco";
import { NOMBRE_APP } from "@/lib/config";
import { getClientes, getPerfil } from "@/lib/datos";
import { hoyEnMexico } from "@/lib/dias-habiles";
import { fechaLarga } from "@/lib/retencion";
import { supabaseServidor } from "@/lib/supabase-servidor";
import { ActualizarSolicitudArco, NuevaSolicitudArco } from "./FormulariosArco";

export const metadata = { title: `Solicitudes ARCO · ${NOMBRE_APP}` };

type Solicitud = {
  id: string;
  titular: string;
  contacto: string | null;
  tipo: TipoArco;
  descripcion: string;
  recibida_el: string;
  fecha_limite: string;
  estado: EstadoArco;
  resolucion: string | null;
  respondida_el: string | null;
  clientes: { razon_social: string } | null;
  usuario: { nombre: string } | null;
};

// Color de la insignia de cada estado; el texto sale de ESTADOS_ARCO (src/lib/arco.ts).
const TONO_ESTADO: Record<string, Tono> = {
  recibida: "info", en_proceso: "info", procedente: "exito", improcedente: "neutro",
};

function Dato({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-small text-text-muted">{etiqueta}</dt>
      <dd className="m-0 text-sm break-words">{children}</dd>
    </div>
  );
}

// Registro de solicitudes ARCO (L4, RNF-12): alta, estado, fecha límite de respuesta y resolución.
// Solo el administrador (también por RLS). El procedimiento completo está en docs/40-procedimiento-arco.md.
export default async function ArcoPage() {
  const perfil = await getPerfil();
  const encabezado = (
    <EncabezadoPagina
      contexto={perfil?.despacho}
      titulo="Solicitudes ARCO"
      descripcion="Registra y responde las solicitudes de las personas sobre sus datos personales. Hay 20 días hábiles para responder cada una."
      acciones={
        <BotonEnlace href="/privacidad" variante="secundario" externo>
          Ver el aviso de privacidad
        </BotonEnlace>
      }
    >
      <Ayuda titulo="Derechos ARCO" etiqueta="¿Qué son los derechos ARCO?">
        Toda persona puede pedir Acceso a sus datos personales, su Rectificación si están mal, su Cancelación (que se
        borren) u Oponerse a que se usen. El despacho debe responderle dentro del plazo y dejar constancia de lo que
        respondió.
      </Ayuda>
    </EncabezadoPagina>
  );

  if (perfil?.rol !== "administrador") {
    return (
      <AppShell active="/arco">
        {encabezado}
        <Aviso tono="info" titulo="Solo el administrador puede consultar este registro">
          Si recibiste una solicitud de una persona sobre sus datos, avísale al administrador de tu despacho para que la
          registre aquí.
        </Aviso>
      </AppShell>
    );
  }
  const supabase = await supabaseServidor();
  const [{ data, error }, clientes] = await Promise.all([
    supabase
      .from("solicitud_arco")
      .select("id, titular, contacto, tipo, descripcion, recibida_el, fecha_limite, estado, resolucion, respondida_el, clientes(razon_social), usuario(nombre)")
      .order("fecha_limite", { ascending: true })
      .limit(500),
    getClientes(),
  ]);
  const hoy = hoyEnMexico();
  const solicitudes = (data ?? []) as unknown as Solicitud[];
  // Primero las abiertas (por fecha límite), luego las resueltas.
  const abiertas = solicitudes.filter((s) => !estaResuelta(s.estado));
  const resueltas = solicitudes.filter((s) => estaResuelta(s.estado)).reverse();
  const urgentes = abiertas.filter((s) => plazoArco(s, hoy).alerta).length;

  return (
    <AppShell active="/arco">
      {encabezado}

      {error ? (
        <Aviso tono="error" titulo="No se pudo leer el registro">
          Vuelve a cargar la página. Si es la primera vez que se usa, falta ejecutar supabase/40-privacidad-y-arco.sql
          en la base de datos.
        </Aviso>
      ) : (
        <>
          {urgentes > 0 && (
            <Aviso
              tono="aviso"
              titulo={
                urgentes === 1
                  ? "1 solicitud está por vencer o ya venció"
                  : `${urgentes} solicitudes están por vencer o ya vencieron`
              }
            >
              Respóndelas primero: aparecen arriba en «Solicitudes por responder».
            </Aviso>
          )}

          <RejillaCifras etiqueta="Resumen de solicitudes">
            <TarjetaCifra
              etiqueta="Por responder"
              valor={abiertas.length}
              tono={abiertas.length > 0 ? "aviso" : "exito"}
              nota={abiertas.length > 0 ? "Recibidas o en proceso" : "No hay nada pendiente"}
            />
            <TarjetaCifra
              etiqueta="Por vencer o vencidas"
              valor={urgentes}
              tono={urgentes > 0 ? "error" : "neutro"}
              nota="Con 5 días hábiles o menos"
            />
            <TarjetaCifra etiqueta="Resueltas" valor={resueltas.length} nota="Con su respuesta registrada" />
          </RejillaCifras>

          <NuevaSolicitudArco clientes={clientes.map((c) => ({ id: c.id, nombre: c.razonSocial }))} hoy={hoy} />

          <section aria-labelledby="arco-abiertas" className="flex flex-col gap-4">
            <h2 id="arco-abiertas" className="m-0 text-title font-semibold">
              Solicitudes por responder ({abiertas.length})
            </h2>
            {abiertas.length === 0 ? (
              <Tarjeta etiqueta="Sin solicitudes por responder">
                <EstadoVacio
                  compacto
                  icono={<IconoEscudo size={22} />}
                  titulo={solicitudes.length === 0 ? "Aún no hay solicitudes registradas" : "No hay solicitudes por responder"}
                  descripcion="Cuando una persona pida algo sobre sus datos personales, regístrala en «Registrar una solicitud» para llevar el plazo."
                />
              </Tarjeta>
            ) : (
              abiertas.map((s) => {
                const plazo = plazoArco(s, hoy);
                return (
                  <Tarjeta
                    key={s.id}
                    nivelTitulo={3}
                    titulo={`${TIPOS_ARCO[s.tipo] ?? s.tipo} · ${s.titular}`}
                    acciones={
                      <>
                        <Insignia tono={TONO_ESTADO[s.estado] ?? "neutro"}>{ESTADOS_ARCO[s.estado] ?? s.estado}</Insignia>
                        <Insignia tono={plazo.alerta ? "aviso" : "neutro"} icono={<IconoReloj size={14} />}>
                          {plazo.texto}
                        </Insignia>
                      </>
                    }
                  >
                    <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(min(100%,180px),1fr))] gap-x-6 gap-y-3">
                      <Dato etiqueta="Recibida el">{fechaLarga(s.recibida_el)}</Dato>
                      <Dato etiqueta="Responder a más tardar el">
                        <strong className="font-semibold">{fechaLarga(s.fecha_limite)}</strong>
                      </Dato>
                      {s.contacto && <Dato etiqueta="Medio para responderle">{s.contacto}</Dato>}
                      {s.clientes && <Dato etiqueta="Cliente relacionado">{s.clientes.razon_social}</Dato>}
                      {s.usuario && <Dato etiqueta="La registró">{s.usuario.nombre}</Dato>}
                    </dl>
                    <div className="flex flex-col gap-1 rounded-control bg-surface-muted p-3.5">
                      <span className="text-small font-semibold text-text-muted">Qué pide</span>
                      <p className="m-0 text-body break-words whitespace-pre-wrap">{s.descripcion}</p>
                    </div>
                    <ActualizarSolicitudArco id={s.id} titular={s.titular} estado={s.estado} resolucion={s.resolucion} hoy={hoy} />
                  </Tarjeta>
                );
              })
            )}
          </section>

          {resueltas.length > 0 && (
            <Tarjeta
              titulo={`Solicitudes resueltas (${resueltas.length})`}
              descripcion="Constancia de lo que se respondió. Una solicitud resuelta ya no se puede cambiar."
              relleno={false}
            >
              <Tabla etiqueta="Solicitudes ARCO resueltas" minAncho={860}>
                <thead>
                  <tr>
                    <Th>Titular y solicitud</Th>
                    <Th>Derecho</Th>
                    <Th>Resultado</Th>
                    <Th>Resolución</Th>
                    <Th>Fechas</Th>
                  </tr>
                </thead>
                <tbody>
                  {resueltas.map((s) => {
                    const plazo = plazoArco(s, hoy);
                    return (
                      <Fila key={s.id} className="align-top">
                        <Td className="max-w-[280px] align-top">
                          <span className="block font-semibold break-words">{s.titular}</span>
                          <span className="block text-small break-words whitespace-pre-wrap text-text-muted">{s.descripcion}</span>
                          {(s.contacto || s.clientes) && (
                            <span className="block text-small break-words text-text-muted">
                              {[s.contacto ? `Contacto: ${s.contacto}` : "", s.clientes ? `Cliente: ${s.clientes.razon_social}` : ""].filter(Boolean).join(" · ")}
                            </span>
                          )}
                        </Td>
                        <Td className="align-top text-sm">{TIPOS_ARCO[s.tipo] ?? s.tipo}</Td>
                        <Td className="align-top">
                          <span className="flex flex-col items-start gap-1">
                            <Insignia tono={TONO_ESTADO[s.estado] ?? "neutro"}>{ESTADOS_ARCO[s.estado] ?? s.estado}</Insignia>
                            <Insignia tono={plazo.alerta ? "aviso" : "neutro"} icono={<IconoReloj size={14} />}>
                              {plazo.texto}
                            </Insignia>
                          </span>
                        </Td>
                        <Td className="max-w-[320px] align-top text-sm break-words whitespace-pre-wrap">{s.resolucion}</Td>
                        <Td className="align-top text-sm whitespace-nowrap">
                          <span className="block">Recibida: {fechaLarga(s.recibida_el)}</span>
                          <span className="block">Límite: {fechaLarga(s.fecha_limite)}</span>
                          {s.respondida_el && <span className="block">Respondida: {fechaLarga(s.respondida_el)}</span>}
                        </Td>
                      </Fila>
                    );
                  })}
                </tbody>
              </Tabla>
            </Tarjeta>
          )}
        </>
      )}
    </AppShell>
  );
}
