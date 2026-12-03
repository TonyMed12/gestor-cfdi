// J2 (RF-01, RF-03). Webhook de correo entrante: POST /api/correo/entrante.
// Un servicio de correo entrante (Postmark, SendGrid Inbound Parse, Mailgun o cualquiera que mande el formato
// genérico) entrega aquí cada mensaje ya analizado. La dirección del destinatario dice de qué cliente es
// (facturas+<alias>@<dominio>) y los adjuntos siguen el mismo camino que una subida normal.
// No pide sesión (src/proxy.ts lo deja fuera): lo protege el secreto compartido CORREO_ENTRANTE_SECRETO, que se
// compara en tiempo constante. Cómo activarlo: docs/42-correo-entrante.md. Reglas: src/lib/correo.ts.
//
// Respuestas: 503 sin configurar · 401 secreto incorrecto · 413 demasiado grande · 400 no se entiende el cuerpo ·
// 200 en todo lo demás, con el mismo cuerpo se haya recibido, repetido, rechazado o la dirección no exista (no se
// revela nada) · 500 si falló la base, para que el servicio de correo reintente.
import { guardarAdjuntoDeCorreo } from "@/app/clientes/[clienteId]/acciones";
import {
  configCorreo, correoDeFormulario, correoDeJson, MAX_CUERPO_PETICION, PROVEEDORES, recibirCorreo,
  secretoCoincide, secretoDeLaPeticion, type Proveedor,
} from "@/lib/correo";
import { depsCorreo } from "@/lib/correo-servidor";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60; // leer varios adjuntos y consultar al SAT toma más que una petición normal

const SIN_CACHE = { "Cache-Control": "no-store, max-age=0" };
const responder = (estado: number, cuerpo: Record<string, unknown>) =>
  Response.json(cuerpo, { status: estado, headers: SIN_CACHE });

export async function POST(request: Request) {
  const config = configCorreo();
  if (!config) return responder(503, { error: "La recepción por correo no está activada." });
  if (!secretoCoincide(secretoDeLaPeticion(request.headers, request.url), config.secreto)) {
    return responder(401, { error: "No autorizado." });
  }
  if (Number(request.headers.get("content-length") ?? 0) > MAX_CUERPO_PETICION) {
    return responder(413, { error: "El correo es demasiado grande." });
  }

  // ?proveedor=postmark|sendgrid|mailgun|generico; sin él, el formato se reconoce por sus campos.
  const pedido = new URL(request.url).searchParams.get("proveedor")?.toLowerCase() ?? null;
  if (pedido && !PROVEEDORES.includes(pedido as Proveedor)) return responder(400, { error: "Proveedor desconocido." });

  let correo;
  try {
    const tipo = request.headers.get("content-type") ?? "";
    if (/multipart\/form-data|application\/x-www-form-urlencoded/i.test(tipo)) {
      correo = await correoDeFormulario(await request.formData(), pedido);
    } else {
      const cuerpo = await request.arrayBuffer();
      if (cuerpo.byteLength > MAX_CUERPO_PETICION) return responder(413, { error: "El correo es demasiado grande." });
      correo = correoDeJson(JSON.parse(new TextDecoder().decode(cuerpo)), pedido);
    }
  } catch {
    return responder(400, { error: "No se pudo leer el correo." });
  }
  if ("error" in correo) return responder(400, { error: correo.error });

  try {
    const admin = supabaseAdmin();
    const deps = depsCorreo(admin, (cliente, nombre, bytes) =>
      guardarAdjuntoDeCorreo(config.secreto, admin, cliente, nombre, bytes));
    const recepciones = await recibirCorreo(correo, config, deps);
    // Solo para el registro del servidor: cuántas direcciones y qué pasó, sin datos del correo.
    console.info("Correo entrante:", recepciones.map((r) => r.resultado).join(", ") || "sin dirección de cliente");
    return responder(200, { ok: true });
  } catch (error) {
    console.error("Correo entrante:", error);
    return responder(500, { error: "No se pudo procesar el correo. Es necesario volver a intentarlo." });
  }
}
