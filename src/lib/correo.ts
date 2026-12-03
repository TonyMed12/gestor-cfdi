// Recepción de facturas por correo (J2, RF-01, RF-03): cada cliente tiene una dirección propia y un servicio de
// correo entrante entrega cada mensaje, ya analizado, al webhook src/app/api/correo/entrante/route.ts.
// Aquí están las reglas, sin Next ni Supabase, para probarlas solas (pruebas/correo.test.mjs): la dirección de cada
// cliente, el secreto del webhook, el formato interno del correo, los adaptadores de cada proveedor, los límites y el
// recorrido de un correo. La parte que toca la base está en src/lib/correo-servidor.ts.
// Cómo activarlo con un proveedor: docs/42-correo-entrante.md.
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { extraerZip, MAX_BYTES } from "./archivos.ts";

// ---------- Configuración (variables de entorno) ----------
export type ConfigCorreo = { dominio: string; buzon: string; secreto: string };
export const LARGO_MINIMO_SECRETO = 24;
type Entorno = Record<string, string | undefined>;

// Dominio y buzón de las direcciones: facturas+<alias>@<dominio>. Sin dominio válido no hay direcciones.
export function buzonCorreo(env: Entorno = process.env): { dominio: string; buzon: string } | null {
  const dominio = (env.CORREO_ENTRANTE_DOMINIO ?? "").trim().toLowerCase();
  const buzon = (env.CORREO_ENTRANTE_BUZON ?? "").trim().toLowerCase() || "facturas";
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(dominio) || !/^[a-z0-9._-]{1,64}$/.test(buzon)) return null;
  return { dominio, buzon };
}

// Configuración completa del webhook. null: la recepción por correo no está activada (falta el dominio o el secreto,
// o el secreto es demasiado corto para ser seguro).
export function configCorreo(env: Entorno = process.env): ConfigCorreo | null {
  const buzon = buzonCorreo(env);
  const secreto = (env.CORREO_ENTRANTE_SECRETO ?? "").trim();
  if (!buzon || secreto.length < LARGO_MINIMO_SECRETO) return null;
  return { ...buzon, secreto };
}

// ---------- Dirección de cada cliente ----------
// El alias es lo único que identifica al cliente: 16 caracteres al azar (unos 79 bits), no adivinable.
// En minúsculas (el correo no distingue mayúsculas) y sin i, l, o, 0 ni 1, que se confunden al dictarlos.
const ALFABETO_ALIAS = "abcdefghjkmnpqrstuvwxyz23456789";
export const LARGO_ALIAS = 16;
const PATRON_ALIAS = "[a-hjkmnp-z2-9]{16}";

export const generarAlias = () =>
  Array.from({ length: LARGO_ALIAS }, () => ALFABETO_ALIAS[randomInt(ALFABETO_ALIAS.length)]).join("");

export const esAlias = (texto: string) => new RegExp(`^${PATRON_ALIAS}$`).test(texto);

export const direccionDeAlias = (alias: string, buzon: { dominio: string; buzon: string }) =>
  `${buzon.buzon}+${alias}@${buzon.dominio}`;

// Direcciones de correo dentro de un texto ("Nombre <a@b.mx>, c@d.mx"), en minúsculas.
export const direcciones = (texto: string): string[] =>
  (texto.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+/g) ?? []).map((d) => d.toLowerCase());

// Alias de los destinatarios que son direcciones de clientes de este sistema (buzón y dominio configurados).
// Lo demás (otras direcciones en copia, otro dominio, alias mal formado) se ignora.
export function aliasDeDestinatarios(destinatarios: string[], buzon: { dominio: string; buzon: string }): string[] {
  const prefijo = `${buzon.buzon}+`;
  const sufijo = `@${buzon.dominio}`;
  const alias = destinatarios.flatMap(direcciones).flatMap((d) => {
    if (!d.startsWith(prefijo) || !d.endsWith(sufijo)) return [];
    const medio = d.slice(prefijo.length, d.length - sufijo.length);
    return esAlias(medio) ? [medio] : [];
  });
  return [...new Set(alias)];
}

// ---------- Secreto del webhook ----------
// Comparación en tiempo constante: se comparan los resúmenes SHA-256 (mismo largo siempre), no los textos.
export function secretoCoincide(recibido: string | null | undefined, esperado: string): boolean {
  if (!recibido || !esperado) return false;
  const resumen = (t: string) => createHash("sha256").update(t, "utf8").digest();
  return timingSafeEqual(resumen(recibido), resumen(esperado));
}

// Dónde puede venir el secreto, según lo que permita el proveedor: cabecera X-Correo-Secreto, Authorization
// (Bearer, o Basic si la URL del webhook lleva usuario:secreto@) o el parámetro ?secreto= de la URL.
export function secretoDeLaPeticion(encabezados: { get(nombre: string): string | null }, url: string): string | null {
  const propio = encabezados.get("x-correo-secreto")?.trim();
  if (propio) return propio;
  const autorizacion = encabezados.get("authorization")?.trim() ?? "";
  const portador = /^Bearer\s+(.+)$/i.exec(autorizacion);
  if (portador) return portador[1].trim();
  const basica = /^Basic\s+([A-Za-z0-9+/=]+)$/i.exec(autorizacion);
  if (basica) {
    const texto = Buffer.from(basica[1], "base64").toString("utf8");
    const dosPuntos = texto.indexOf(":");
    if (dosPuntos >= 0 && dosPuntos < texto.length - 1) return texto.slice(dosPuntos + 1);
  }
  try {
    return new URL(url).searchParams.get("secreto");
  } catch {
    return null;
  }
}

// ---------- Formato interno del correo ----------
// Todos los adaptadores entregan esto. `enLinea`: el adjunto es una imagen del cuerpo del mensaje (logotipo de la
// firma), no un archivo que la persona adjuntó.
export type AdjuntoCorreo = { nombre: string; tipo: string; bytes: Uint8Array; enLinea?: boolean };
export type CorreoEntrante = {
  mensajeId: string | null; // identificador del mensaje (Message-ID o el del proveedor); con él un reintento no duplica
  remitente: string;
  destinatarios: string[]; // todas las direcciones a las que se entregó (para, copia y sobre)
  asunto: string;
  adjuntos: AdjuntoCorreo[];
};
export type Proveedor = "generico" | "postmark" | "sendgrid" | "mailgun";
export const PROVEEDORES: readonly Proveedor[] = ["generico", "postmark", "sendgrid", "mailgun"];
type Leido = CorreoEntrante | { error: string };

const texto = (v: unknown): string => (typeof v === "string" ? v : "");
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const objeto = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const deBase64 = (v: unknown) => new Uint8Array(Buffer.from(texto(v).replace(/\s+/g, ""), "base64"));
const deJson = (v: unknown): unknown => {
  try {
    return JSON.parse(texto(v));
  } catch {
    return null;
  }
};

// Formato genérico (el "normalizado" que acepta el webhook de cualquier servicio o de un programa propio):
//   { "mensajeId": "...", "remitente": "a@b.mx", "destinatarios": ["facturas+alias@dominio"], "asunto": "...",
//     "adjuntos": [{ "nombre": "factura.xml", "tipo": "application/xml", "contenidoBase64": "...", "enLinea": false }] }
export function correoGenerico(json: unknown): Leido {
  const j = objeto(json);
  const destinatarios = (typeof j.destinatarios === "string" ? [j.destinatarios] : lista(j.destinatarios)).map(texto).filter(Boolean);
  if (destinatarios.length === 0) return { error: "Falta la lista de destinatarios" };
  if (j.adjuntos !== undefined && !Array.isArray(j.adjuntos)) return { error: "Los adjuntos deben venir en una lista" };
  return {
    mensajeId: texto(j.mensajeId) || null,
    remitente: texto(j.remitente),
    destinatarios,
    asunto: texto(j.asunto),
    adjuntos: lista(j.adjuntos).map((a) => {
      const adjunto = objeto(a);
      return {
        nombre: texto(adjunto.nombre), tipo: texto(adjunto.tipo),
        bytes: deBase64(adjunto.contenidoBase64), enLinea: adjunto.enLinea === true,
      };
    }),
  };
}

// Postmark (Inbound webhook, JSON): From, FromFull, ToFull/CcFull/BccFull, OriginalRecipient, Subject, MessageID,
// Attachments[{ Name, Content (base64), ContentType, ContentID }].
export function correoPostmark(json: unknown): Leido {
  const j = objeto(json);
  const completos = [...lista(j.ToFull), ...lista(j.CcFull), ...lista(j.BccFull)].map((d) => texto(objeto(d).Email));
  const destinatarios = [texto(j.OriginalRecipient), ...completos, texto(j.To), texto(j.Cc), texto(j.Bcc)].filter(Boolean);
  if (destinatarios.length === 0) return { error: "Falta el destinatario" };
  return {
    mensajeId: texto(j.MessageID) || null,
    remitente: texto(objeto(j.FromFull).Email) || texto(j.From),
    destinatarios,
    asunto: texto(j.Subject),
    adjuntos: lista(j.Attachments).map((a) => {
      const adjunto = objeto(a);
      return {
        nombre: texto(adjunto.Name), tipo: texto(adjunto.ContentType),
        bytes: deBase64(adjunto.Content), enLinea: texto(adjunto.ContentID) !== "",
      };
    }),
  };
}

// Lee un cuerpo JSON. Sin `proveedor` se reconoce por sus campos: Postmark trae MessageID; lo demás es el genérico.
export function correoDeJson(json: unknown, proveedor?: string | null): Leido {
  if (!json || typeof json !== "object" || Array.isArray(json)) return { error: "El cuerpo no es un objeto JSON" };
  if (proveedor === "postmark") return correoPostmark(json);
  if (proveedor === "generico") return correoGenerico(json);
  if (proveedor) return { error: "Ese proveedor no envía JSON: debe usarse multipart/form-data" };
  return "MessageID" in json || "ToFull" in json ? correoPostmark(json) : correoGenerico(json);
}

const esArchivo = (v: unknown): v is File => typeof v === "object" && v !== null && typeof (v as File).arrayBuffer === "function";

async function archivosDelFormulario(form: FormData, patron: RegExp) {
  const archivos: { campo: string; archivo: File; bytes: Uint8Array }[] = [];
  for (const [campo, valor] of form.entries()) {
    if (patron.test(campo) && esArchivo(valor)) {
      archivos.push({ campo, archivo: valor, bytes: new Uint8Array(await valor.arrayBuffer()) });
    }
  }
  return archivos;
}

// SendGrid Inbound Parse (multipart/form-data, sin la opción "raw"): to, cc, from, subject, headers (texto),
// envelope (JSON con to[] y from), attachments (cuántos), attachment-info (JSON) y los archivos attachment1…N.
export async function correoSendgrid(form: FormData): Promise<Leido> {
  const sobre = objeto(deJson(form.get("envelope")));
  const destinatarios = [...lista(sobre.to).map(texto), texto(form.get("to")), texto(form.get("cc"))].filter(Boolean);
  if (destinatarios.length === 0) return { error: "Falta el destinatario" };
  const info = objeto(deJson(form.get("attachment-info")));
  const mensajeId = /^Message-ID:\s*(.+)$/im.exec(texto(form.get("headers")))?.[1]?.trim() ?? null;
  const archivos = await archivosDelFormulario(form, /^attachment\d+$/);
  return {
    mensajeId,
    remitente: texto(sobre.from) || texto(form.get("from")),
    destinatarios,
    asunto: texto(form.get("subject")),
    adjuntos: archivos.map(({ campo, archivo, bytes }) => {
      const datos = objeto(info[campo]);
      return {
        nombre: texto(datos.filename) || texto(datos.name) || archivo.name,
        tipo: texto(datos.type) || archivo.type,
        bytes,
        enLinea: texto(datos["content-id"]) !== "",
      };
    }),
  };
}

// Mailgun (ruta con forward() a una URL, multipart/form-data): recipient, sender, from, subject, Message-Id, To, Cc,
// attachment-count, content-id-map (JSON) y los archivos attachment-1…N.
export async function correoMailgun(form: FormData): Promise<Leido> {
  const destinatarios = [texto(form.get("recipient")), texto(form.get("To")), texto(form.get("Cc"))].filter(Boolean);
  if (destinatarios.length === 0) return { error: "Falta el destinatario" };
  const enLinea = new Set(Object.values(objeto(deJson(form.get("content-id-map")))).map(texto));
  const archivos = await archivosDelFormulario(form, /^attachment-\d+$/);
  return {
    mensajeId: texto(form.get("Message-Id")) || null,
    remitente: texto(form.get("sender")) || texto(form.get("from")),
    destinatarios,
    asunto: texto(form.get("subject")),
    adjuntos: archivos.map(({ campo, archivo, bytes }) => ({
      nombre: archivo.name, tipo: archivo.type, bytes, enLinea: enLinea.has(campo),
    })),
  };
}

// Lee un cuerpo multipart. Sin `proveedor` se reconoce por sus campos: SendGrid trae "envelope"; Mailgun, "recipient".
export async function correoDeFormulario(form: FormData, proveedor?: string | null): Promise<Leido> {
  if (proveedor === "sendgrid") return correoSendgrid(form);
  if (proveedor === "mailgun") return correoMailgun(form);
  if (proveedor) return { error: "Ese proveedor no envía multipart/form-data: debe usarse JSON" };
  if (form.has("envelope") || form.has("attachment-info")) return correoSendgrid(form);
  if (form.has("recipient")) return correoMailgun(form);
  return { error: "No se reconoce el formato del correo" };
}

// ---------- Límites ----------
export const MAX_ADJUNTOS_CORREO = 20; // adjuntos por correo (un ZIP cuenta como uno)
export const MAX_BYTES_CORREO = 30 * 1024 * 1024; // suma de los adjuntos de un correo
export const MAX_ARCHIVOS_CORREO = 100; // archivos que se procesan de un correo, contando lo que traen los ZIP
export const MAX_CUERPO_PETICION = 45 * 1024 * 1024; // la petición completa (los adjuntos crecen un tercio en base64)
const MAX_CLIENTES_POR_CORREO = 5; // un mismo correo dirigido a varias direcciones de clientes

// Motivo por el que el correo entero se rechaza por sus límites, o null si cabe.
export function excedeLimites(correo: CorreoEntrante): string | null {
  if (correo.adjuntos.length > MAX_ADJUNTOS_CORREO) {
    return `El correo trae ${correo.adjuntos.length} adjuntos; el máximo es ${MAX_ADJUNTOS_CORREO}`;
  }
  const total = correo.adjuntos.reduce((suma, a) => suma + a.bytes.length, 0);
  if (total > MAX_BYTES_CORREO) return `Los adjuntos pasan de ${MAX_BYTES_CORREO / 1024 / 1024} MB en total`;
  return null;
}

// Identificador con el que un reintento del proveedor se reconoce como el mismo correo. Si el mensaje no trae uno,
// se calcula de su contenido (remitente, asunto y adjuntos).
export function idDeMensaje(correo: CorreoEntrante): string {
  const dado = (correo.mensajeId ?? "").trim().replace(/^<|>$/g, "");
  if (dado) return dado.length <= 200 ? dado : `sha256:${createHash("sha256").update(dado).digest("hex")}`;
  const resumen = createHash("sha256").update(`${correo.remitente}\n${correo.asunto}\n`);
  for (const a of correo.adjuntos) resumen.update(`${a.nombre}\n`).update(createHash("sha256").update(a.bytes).digest());
  return `sin-id:${resumen.digest("hex")}`;
}

// ---------- Recorrido de un correo ----------
export type ClienteCorreo = { id: string; despachoId: string; rfc: string; razonSocial: string; activo: boolean };
export type ResultadoAdjunto = { nombre: string; texto: string; bien: boolean };
export type EstadoCorreo = "recibido" | "parcial" | "rechazado";
export type DatosRegistro = { mensajeId: string; remitente: string; asunto: string; destinatario: string };

// Lo que el recorrido necesita de fuera (base, almacenamiento, revisor). El webhook pone lo real
// (src/lib/correo-servidor.ts); las pruebas, una simulación en memoria.
export type DepsCorreo = {
  // Cliente dueño del alias, o null si el alias no existe.
  buscarCliente(alias: string): Promise<ClienteCorreo | null>;
  // Abre el registro del correo para ese cliente. Devuelve su id, o null si ese mensaje ya se había recibido.
  reservar(cliente: ClienteCorreo, datos: DatosRegistro): Promise<string | null>;
  // Revisor de seguridad (G3) para un ZIP completo, antes de abrirlo: motivo de rechazo, o null si puede abrirse.
  revisarZip?(cliente: ClienteCorreo, nombre: string, bytes: Uint8Array): Promise<string | null>;
  // Guarda y lee un archivo en el repositorio del cliente, por el mismo camino que una subida normal (que ya incluye
  // el revisor de seguridad de cada archivo y la regla del RFC).
  guardar(cliente: ClienteCorreo, nombre: string, bytes: Uint8Array): Promise<{ texto: string; bien: boolean }>;
  // Cierra el registro con su estado, el motivo si se rechazó y lo que pasó con cada adjunto.
  cerrar(registroId: string, estado: EstadoCorreo, motivo: string | null, adjuntos: ResultadoAdjunto[]): Promise<void>;
  // Bitácora (RF-47): un registro por archivo, con el remitente.
  bitacora(cliente: ClienteCorreo, detalle: Record<string, unknown>): Promise<void>;
};

export type Recepcion = {
  alias: string;
  resultado: "desconocido" | "repetido" | EstadoCorreo;
  clienteId?: string;
  motivo?: string | null;
  adjuntos?: ResultadoAdjunto[];
};

const esZip = (nombre: string) => /\.zip$/i.test(nombre);
const esImagenDelCuerpo = (a: AdjuntoCorreo) => a.enLinea === true && /\.(png|jpe?g|gif|bmp|webp)$/i.test(a.nombre);
export const remitenteDe = (correo: CorreoEntrante) => (direcciones(correo.remitente)[0] ?? correo.remitente.trim()).slice(0, 320);

// Procesa los adjuntos de un correo para un cliente. Cada archivo (suelto o dentro de un ZIP) pasa por la subida normal.
async function procesarAdjuntos(correo: CorreoEntrante, cliente: ClienteCorreo, deps: DepsCorreo): Promise<ResultadoAdjunto[]> {
  const resultados: ResultadoAdjunto[] = [];
  let procesados = 0;

  const uno = async (nombre: string, bytes: Uint8Array, etiqueta = nombre) => {
    if (procesados >= MAX_ARCHIVOS_CORREO) {
      // Un solo aviso: lo que pasa del límite no se procesa.
      if (procesados === MAX_ARCHIVOS_CORREO) {
        resultados.push({ nombre: etiqueta, texto: `El correo trae más de ${MAX_ARCHIVOS_CORREO} archivos: los demás no se procesaron`, bien: false });
      }
      procesados++;
      return;
    }
    procesados++;
    try {
      resultados.push({ nombre: etiqueta, ...(await deps.guardar(cliente, nombre, bytes)) });
    } catch (error) {
      console.error(`Correo entrante: ${nombre}:`, error);
      resultados.push({ nombre: etiqueta, texto: "No se pudo procesar el archivo", bien: false });
    }
  };

  for (const adjunto of correo.adjuntos) {
    const nombre = adjunto.nombre.trim() || "adjunto";
    if (esImagenDelCuerpo(adjunto)) continue; // logotipos de la firma: no son documentos
    if (!esZip(nombre)) {
      await uno(nombre, adjunto.bytes);
      continue;
    }
    // ZIP: el revisor ve primero el ZIP completo (bombas, programas) y después cada archivo que trae.
    let rechazo: string | null = null;
    try {
      rechazo = (await deps.revisarZip?.(cliente, nombre, adjunto.bytes)) ?? null;
    } catch (error) {
      console.error(`Correo entrante: ${nombre}:`, error);
      rechazo = "No se pudo revisar el ZIP";
    }
    const zip = rechazo ? { error: rechazo } : extraerZip(adjunto.bytes);
    if ("error" in zip) {
      resultados.push({ nombre, texto: zip.error, bien: false });
      continue;
    }
    if (zip.archivos.length === 0 && zip.rechazados.length === 0) {
      resultados.push({ nombre, texto: "El ZIP no trae archivos", bien: false });
    }
    for (const r of zip.rechazados) resultados.push({ nombre: `${nombre} → ${r.nombre}`, texto: r.motivo, bien: false });
    for (const a of zip.archivos) await uno(a.nombre, a.bytes, `${nombre} → ${a.nombre}`);
  }
  return resultados;
}

// Recibe un correo ya normalizado: busca al cliente de cada dirección, evita repetir un mensaje, aplica los límites y
// pasa cada adjunto por la subida normal. Devuelve qué pasó con cada dirección de cliente.
// Una dirección que no existe da "desconocido" y no deja rastro: el webhook responde igual que si se hubiera recibido.
export async function recibirCorreo(
  correo: CorreoEntrante,
  buzon: { dominio: string; buzon: string },
  deps: DepsCorreo,
): Promise<Recepcion[]> {
  const recepciones: Recepcion[] = [];
  const limite = excedeLimites(correo);
  const mensajeId = idDeMensaje(correo);
  const remitente = remitenteDe(correo);

  for (const alias of aliasDeDestinatarios(correo.destinatarios, buzon).slice(0, MAX_CLIENTES_POR_CORREO)) {
    const cliente = await deps.buscarCliente(alias);
    if (!cliente) {
      recepciones.push({ alias, resultado: "desconocido" });
      continue;
    }
    const registroId = await deps.reservar(cliente, {
      mensajeId, remitente, asunto: correo.asunto.slice(0, 300), destinatario: direccionDeAlias(alias, buzon),
    });
    if (!registroId) {
      recepciones.push({ alias, clienteId: cliente.id, resultado: "repetido" });
      continue;
    }
    const cerrar = async (estado: EstadoCorreo, motivo: string | null, adjuntos: ResultadoAdjunto[] = []) => {
      await deps.cerrar(registroId, estado, motivo, adjuntos);
      recepciones.push({ alias, clienteId: cliente.id, resultado: estado, motivo, adjuntos });
    };

    // H2: un cliente desactivado no recibe facturas nuevas, tampoco por correo.
    if (!cliente.activo) {
      await cerrar("rechazado", "El cliente está desactivado: no recibe facturas nuevas");
      continue;
    }
    if (limite) {
      await cerrar("rechazado", limite);
      continue;
    }
    // Ningún archivo pasa del tamaño de una subida normal, salvo un ZIP (que se abre; el total ya está limitado).
    const grande = correo.adjuntos.find((a) => a.bytes.length > MAX_BYTES && !esZip(a.nombre));
    if (grande) {
      await cerrar("rechazado", `El adjunto ${grande.nombre} pasa de 20 MB`);
      continue;
    }

    const adjuntos = await procesarAdjuntos(correo, cliente, deps);
    if (adjuntos.length === 0) {
      await cerrar("rechazado", "El correo no trae archivos adjuntos");
      continue;
    }
    for (const a of adjuntos) {
      try {
        await deps.bitacora(cliente, {
          archivo: a.nombre, resultado: a.texto, origen: "correo", remitente, cliente_id: cliente.id,
        });
      } catch {
        // si no se puede registrar, el archivo ya quedó guardado; no se revierte
      }
    }
    const buenos = adjuntos.filter((a) => a.bien).length;
    if (buenos === adjuntos.length) await cerrar("recibido", null, adjuntos);
    else if (buenos > 0) await cerrar("parcial", null, adjuntos);
    else await cerrar("rechazado", "Ningún adjunto se pudo guardar", adjuntos);
  }
  return recepciones;
}
