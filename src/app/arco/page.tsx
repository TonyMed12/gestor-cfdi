import Link from "next/link";
import { AppShell } from "@/components/AppShell";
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

// Registro de solicitudes ARCO (L4, RNF-12): alta, estado, fecha límite de respuesta y resolución.
// Solo el administrador (también por RLS). El procedimiento completo está en docs/40-procedimiento-arco.md.
export default async function ArcoPage() {
  const perfil = await getPerfil();
  if (perfil?.rol !== "administrador") {
    return (
      <AppShell active="/arco">
        <h1 className="m-0 text-[30px] font-bold">Solicitudes ARCO</h1>
        <p className="m-0 text-[15px] text-text-muted">Solo el administrador puede consultar este registro.</p>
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
  const ordenadas = [...solicitudes.filter((s) => !estaResuelta(s.estado)), ...solicitudes.filter((s) => estaResuelta(s.estado)).reverse()];

  return (
    <AppShell active="/arco">
      <header className="flex flex-col gap-1">
        <span className="text-sm text-text-muted">{perfil.despacho}</span>
        <h1 className="m-0 text-[30px] font-bold">Solicitudes ARCO</h1>
        <p className="m-0 text-[15px] text-text-muted">
          Solicitudes de acceso, rectificación, cancelación y oposición de datos personales. Hay 20 días hábiles para
          responder cada una. <Link href="/privacidad">Ver el aviso de privacidad</Link>
        </p>
      </header>

      {error ? (
        <p role="alert" className="m-0 rounded-xl border border-border bg-surface p-6 text-[15px]">
          No se pudo leer el registro. Si es la primera vez, falta ejecutar supabase/40-privacidad-y-arco.sql.
        </p>
      ) : (
        <>
          <NuevaSolicitudArco clientes={clientes.map((c) => ({ id: c.id, nombre: c.razonSocial }))} hoy={hoy} />

          <section className="flex flex-col gap-4">
            {ordenadas.length === 0 && (
              <p className="m-0 rounded-xl border border-border bg-surface p-6 text-center text-sm text-text-muted">
                No hay solicitudes registradas.
              </p>
            )}
            {ordenadas.map((s) => {
              const plazo = plazoArco(s, hoy);
              return (
                <article key={s.id} className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="m-0 text-lg font-semibold">
                      {TIPOS_ARCO[s.tipo] ?? s.tipo} · {s.titular}
                    </h2>
                    <span className={`text-sm font-semibold ${plazo.alerta ? "text-warn-soft-text" : "text-text-muted"}`}>
                      {ESTADOS_ARCO[s.estado] ?? s.estado} · {plazo.texto}
                    </span>
                  </div>
                  <p className="m-0 text-sm text-text-muted">
                    Recibida el {fechaLarga(s.recibida_el)} · Responder a más tardar el {fechaLarga(s.fecha_limite)}
                    {s.contacto ? ` · Contacto: ${s.contacto}` : ""}
                    {s.clientes ? ` · Cliente: ${s.clientes.razon_social}` : ""}
                    {s.usuario ? ` · Registró: ${s.usuario.nombre}` : ""}
                  </p>
                  <p className="m-0 whitespace-pre-wrap text-[15px]">{s.descripcion}</p>
                  {estaResuelta(s.estado) ? (
                    <p className="m-0 whitespace-pre-wrap text-[15px]">
                      <strong>Resolución{s.respondida_el ? ` (${fechaLarga(s.respondida_el)})` : ""}:</strong> {s.resolucion}
                    </p>
                  ) : (
                    <ActualizarSolicitudArco id={s.id} estado={s.estado} resolucion={s.resolucion} hoy={hoy} />
                  )}
                </article>
              );
            })}
          </section>
        </>
      )}
    </AppShell>
  );
}
