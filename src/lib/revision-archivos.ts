// Revisión de seguridad antes de guardar un archivo (G3, RNF-10). Solo para el servidor.
// Uso, desde cualquier punto que reciba archivos (ficha del cliente, bandeja de entrada, enlace, portal, correo):
//
//   const revision = await revisarAntesDeGuardar(nombre, bytes);
//   if (!revision.ok) {
//     await registrarRechazo(admin, { nombre, bytes, revision, origen: "correo", clienteId, despachoId, usuarioId });
//     return { error: revision.motivo };   // el archivo NO se guarda
//   }
//
// Primero corre el revisor propio (src/lib/malware.ts); si no encuentra nada y hay ClamAV configurado (CLAMAV_HOST),
// el archivo pasa también por ClamAV (src/lib/clamav.ts). Para un ZIP, revisa el ZIP completo; cada archivo que se
// extraiga de él debe pasar otra vez por aquí.
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { configClamAV, escanearConClamAV, type ConfigClamAV } from "./clamav.ts";
import { revisarArchivo } from "./malware.ts";

export type Revision =
  | { ok: true; motor: "propio" | "propio+clamav" }
  | { ok: false; motivo: string; regla: string; motor: "propio" | "clamav" };

// Archivos (el mismo objeto de bytes) que ya pasaron la revisión en esta petición: las funciones que guardan vuelven a
// llamar a revisarAntesDeGuardar como última barrera, y así no se manda dos veces el mismo archivo a ClamAV.
const aprobados = new WeakMap<Uint8Array, Extract<Revision, { ok: true }>>();

export async function revisarAntesDeGuardar(
  nombre: string,
  bytes: Uint8Array,
  clamav: ConfigClamAV | null = configClamAV(),
): Promise<Revision> {
  const previa = aprobados.get(bytes);
  if (previa) return previa;
  const revision = await revisar(nombre, bytes, clamav);
  if (revision.ok) aprobados.set(bytes, revision);
  return revision;
}

async function revisar(nombre: string, bytes: Uint8Array, clamav: ConfigClamAV | null): Promise<Revision> {
  const hallazgo = revisarArchivo(nombre, bytes);
  if (hallazgo) return { ok: false, motivo: hallazgo.motivo, regla: hallazgo.regla, motor: "propio" };
  if (!clamav) return { ok: true, motor: "propio" };

  const r = await escanearConClamAV(bytes, clamav);
  if (r.estado === "infectado") {
    return { ok: false, motivo: `Rechazado por seguridad: el antivirus detectó ${r.firma}`, regla: `clamav:${r.firma}`, motor: "clamav" };
  }
  if (r.estado === "fallo") {
    console.error(`ClamAV (${nombre}):`, r.detalle);
    if (clamav.siFalla === "rechazar") {
      return {
        ok: false, regla: "clamav_sin_respuesta", motor: "clamav",
        motivo: "No se pudo revisar el archivo con el antivirus. Es necesario intentarlo de nuevo en unos minutos.",
      };
    }
    return { ok: true, motor: "propio" };
  }
  return { ok: true, motor: "propio+clamav" };
}

export type OrigenRechazo = "ficha" | "entrada" | "enlace" | "portal" | "correo";

// Deja constancia del archivo rechazado (tabla archivo_rechazado, script 34). El archivo no se guarda: solo su nombre,
// tamaño, huella y motivo. `admin` es el cliente con la clave de servicio: la tabla solo la escribe el servidor.
// Nunca lanza: si no se puede registrar, queda en el registro del servidor y el rechazo sigue en pie.
export async function registrarRechazo(
  admin: SupabaseClient,
  datos: {
    nombre: string;
    bytes: Uint8Array;
    revision: Extract<Revision, { ok: false }>;
    origen: OrigenRechazo;
    clienteId?: string | null;
    despachoId?: string | null;
    usuarioId?: string | null;
  },
) {
  console.warn(`Archivo rechazado (${datos.origen}): ${datos.nombre} · ${datos.revision.regla}`);
  try {
    const { error } = await admin.from("archivo_rechazado").insert({
      despacho_id: datos.despachoId ?? null,
      cliente_id: datos.clienteId ?? null,
      usuario_id: datos.usuarioId ?? null,
      origen: datos.origen,
      nombre: datos.nombre.slice(0, 300),
      tamano: datos.bytes.length,
      huella_sha256: createHash("sha256").update(datos.bytes).digest("hex"),
      regla: datos.revision.regla.slice(0, 200),
      motivo: datos.revision.motivo.slice(0, 500),
    });
    if (error) console.error("No se pudo registrar el archivo rechazado:", error.message);
  } catch (e) {
    console.error("No se pudo registrar el archivo rechazado:", e);
  }
}
