"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { IconoMas, IconoSubir } from "@/components/Iconos";
import { Asistente } from "@/components/ui/Asistente";
import { Aviso } from "@/components/ui/Aviso";
import { AyudaTermino } from "@/components/ui/Ayuda";
import { Boton, BotonEnlace } from "@/components/ui/Boton";
import { CampoTexto } from "@/components/ui/Campo";
import { TEXTO_CONSENTIMIENTO, VERSION_AVISO } from "@/lib/aviso-privacidad";
import { supabase } from "@/lib/supabase";

// El mismo formato que pedía el campo del formulario anterior: RFC de 12 o 13 caracteres.
const FORMATO_RFC = /^[A-Za-zÑñ&]{3,4}[0-9]{6}[A-Za-z0-9]{3}$/;

type Creado = { razon: string; rfc: string; id: string | null };

// Alta de un cliente en tres pasos: sus datos → el aviso de privacidad → qué sigue.
// Cerrado muestra solo el botón «Agregar cliente»; `abiertoAlEntrar` lo abre de inicio (cuando aún no hay clientes).
export function NuevoClienteForm({ abiertoAlEntrar = false }: { abiertoAlEntrar?: boolean }) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(abiertoAlEntrar);
  const [vuelta, setVuelta] = useState(0); // cambia para empezar un alta nueva desde el paso 1
  const [razon, setRazon] = useState("");
  const [rfc, setRfc] = useState("");
  const [aviso, setAviso] = useState(false);
  const [errores, setErrores] = useState<{ razon?: string; rfc?: string }>({});
  const [creado, setCreado] = useState<Creado | null>(null);

  function revisarDatos() {
    const nuevos: { razon?: string; rfc?: string } = {};
    if (!razon.trim()) nuevos.razon = "Escribe la razón social o el nombre del cliente.";
    if (!rfc.trim()) nuevos.rfc = "Escribe el RFC del cliente.";
    else if (!FORMATO_RFC.test(rfc.trim())) nuevos.rfc = "El RFC debe tener 12 o 13 caracteres, sin espacios ni guiones.";
    setErrores(nuevos);
    return Object.keys(nuevos).length === 0;
  }

  async function crear(): Promise<string | true> {
    // L4: sin la aceptación del aviso de privacidad no se da de alta (la casilla también es obligatoria en el navegador).
    if (!aviso) return "Marca que el cliente conoce y aceptó el aviso de privacidad.";
    const razonSocial = razon.trim();
    const rfcCliente = rfc.trim().toUpperCase();
    // Se manda solo la versión aceptada: la fecha y quién lo registró los pone la base (supabase/40-privacidad-y-arco.sql).
    const { error } = await supabase.from("clientes").insert({
      razon_social: razonSocial,
      rfc: rfcCliente,
      aviso_version: VERSION_AVISO,
    });
    if (error) {
      return error.code === "23505"
        ? "Ya tienes un cliente con ese RFC. Búscalo en la lista de abajo."
        : error.code === "42501"
          ? "Solo el administrador o el contador pueden dar de alta clientes."
          : error.code === "PGRST204" || error.code === "42703"
            ? "Falta instalar el aviso de privacidad en la base (supabase/40-privacidad-y-arco.sql). Avisa al administrador."
            : "No se pudo guardar el cliente. Vuelve a intentarlo.";
    }
    // Solo para ofrecer el enlace a su ficha: si esta lectura falla, el cliente ya quedó dado de alta y está en la lista.
    const { data } = await supabase.from("clientes").select("id").eq("rfc", rfcCliente).maybeSingle();
    setCreado({ razon: razonSocial, rfc: rfcCliente, id: (data?.id as string | undefined) ?? null });
    router.refresh();
    return true;
  }

  function empezarOtro() {
    setRazon("");
    setRfc("");
    setAviso(false);
    setErrores({});
    setCreado(null);
    setVuelta((v) => v + 1);
  }

  if (!abierto) {
    return (
      <div>
        <Boton icono={<IconoMas size={16} />} onClick={() => setAbierto(true)}>
          Agregar cliente
        </Boton>
      </div>
    );
  }

  return (
    <Asistente
      key={vuelta}
      titulo="Agregar un cliente"
      textoTerminar="Agregar cliente"
      alTerminar={crear}
      alCancelar={() => {
        empezarOtro();
        setAbierto(false);
      }}
      resumen={
        creado && (
          <>
            <Aviso tono="exito" resultado titulo={`Se agregó a ${creado.razon}`}>
              <span>
                Ya tiene su propio repositorio, separado del de los demás clientes. Su RFC es{" "}
                <span className="font-mono">{creado.rfc}</span>. La aceptación del aviso de privacidad (versión{" "}
                {VERSION_AVISO}) quedó registrada con tu nombre y la fecha.
              </span>
            </Aviso>
            <div className="flex flex-col gap-1.5 text-sm">
              <p className="m-0 font-semibold">Qué sigue</p>
              <ol className="m-0 flex list-decimal flex-col gap-1 pl-5 text-text-muted">
                <li>Sube sus facturas (XML, PDF, fotos o un ZIP) desde su ficha.</li>
                <li>O dale un enlace de envío o una dirección de correo para que él las mande: están en «Recibir facturas».</li>
                <li>También puedes subirlas sin elegir cliente en la bandeja de entrada: llegan solas a su repositorio por el RFC.</li>
              </ol>
            </div>
            <div className="flex flex-wrap gap-2">
              {creado.id ? (
                <BotonEnlace href={`/clientes/${creado.id}?vista=recibir`} icono={<IconoSubir size={16} />}>
                  Subir sus facturas
                </BotonEnlace>
              ) : (
                <span className="text-sm text-text-muted">Ábrelo desde la lista de abajo para subir sus facturas.</span>
              )}
              <Boton variante="secundario" icono={<IconoMas size={16} />} onClick={empezarOtro}>
                Agregar otro cliente
              </Boton>
            </div>
          </>
        )
      }
      pasos={[
        {
          id: "datos",
          titulo: "Datos",
          encabezado: "Escribe los datos del cliente",
          descripcion: "Con el RFC se reconoce de quién es cada factura que llega.",
          alSiguiente: revisarDatos,
          contenido: (
            <div className="flex flex-wrap items-start gap-4">
              <CampoTexto
                id="razon"
                name="razon"
                required
                etiqueta="Razón social"
                placeholder="Nombre del cliente"
                ayuda="Como aparece en sus facturas."
                value={razon}
                onChange={(e) => setRazon(e.target.value)}
                error={errores.razon}
                autoComplete="off"
                claseCampo="min-w-[240px] flex-1"
              />
              <CampoTexto
                id="rfc"
                name="rfc"
                required
                etiqueta="RFC"
                extra={<AyudaTermino termino="rfc" />}
                placeholder="RFC del cliente"
                ayuda="12 o 13 caracteres, sin espacios."
                value={rfc}
                onChange={(e) => setRfc(e.target.value)}
                error={errores.rfc}
                maxLength={13}
                autoComplete="off"
                className="font-mono uppercase"
                claseCampo="w-full sm:w-[240px]"
              />
            </div>
          ),
        },
        {
          id: "aviso",
          titulo: "Aviso de privacidad",
          encabezado: "Confirma el aviso de privacidad",
          descripcion: "Sin esta aceptación no se puede dar de alta al cliente.",
          puedeSeguir: aviso,
          motivoBloqueo: "Marca la casilla para continuar.",
          contenido: (
            <>
              <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-card border border-border bg-surface-muted px-4 py-3 text-sm">
                <dt className="text-text-muted">Cliente</dt>
                <dd className="m-0 font-semibold break-words">{razon.trim()}</dd>
                <dt className="text-text-muted">RFC</dt>
                <dd className="m-0 font-mono uppercase">{rfc.trim()}</dd>
              </dl>
              {/* L4: aceptación del aviso de privacidad. Se guarda quién la registró, cuándo y qué versión. */}
              <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-body">
                <input
                  type="checkbox"
                  name="aviso"
                  required
                  checked={aviso}
                  onChange={(e) => setAviso(e.target.checked)}
                  className="mt-1 h-[18px] w-[18px] shrink-0"
                />
                <span>
                  {TEXTO_CONSENTIMIENTO}{" "}
                  <a href="/privacidad" target="_blank" rel="noreferrer">
                    Ver el aviso de privacidad
                  </a>
                  <span className="block text-sm text-text-muted">
                    Versión {VERSION_AVISO}. Queda registrado con tu nombre y la fecha.
                  </span>
                </span>
              </label>
            </>
          ),
        },
      ]}
    />
  );
}
