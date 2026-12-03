// Aviso al cliente (I2, RF-49): lista, en lenguaje claro, de lo que falta y de lo que no se pudo leer.
// Sin dependencias, para probarlo solo (pruebas/avisos.test.mjs).
// RN-08: el cliente no ve notas internas. El aviso solo usa Faltante.paraCliente y los textos de este archivo;
// nunca el motivo interno del error ni la clasificación.
import { esCancelada } from "./cancelada.ts";
import type { Faltante } from "./faltantes";

// Archivo del cliente, como está en public.archivo.
export type FilaArchivoAviso = {
  id: string;
  tipo: string; // xml | pdf | imagen | zip
  estado: string;
  motivo_error: string | null;
  ruta_original: string;
  recibido_en: string;
  tieneFactura: boolean;
};

export type Ilegible = { archivoId: string; nombre: string; recibidoEn: string; paraCliente: string };

// Errores que no son asunto del cliente: no van en el aviso.
const MOTIVOS_INTERNOS = [/reemplazado por el xml/i, /ya est[áa] en el repositorio/i, /ya est[áa] en la bandeja/i];

const nombreDe = (ruta: string) => ruta.split("/").pop() ?? ruta;
const dia = (fecha: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(fecha);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
};

// ¿Este archivo va en el aviso como ilegible? Devuelve el texto para el cliente, o null si no va.
//   - Archivo con error y sin factura (no se pudo leer), salvo los errores internos de arriba.
//   - PDF o foto guardados para revisión sin que se pudiera leer una factura de ellos.
export function ilegibleParaCliente(a: FilaArchivoAviso): Ilegible | null {
  if (a.tieneFactura) return null;
  let problema: string | null = null;
  // Una factura cancelada ante el SAT se leyó bien: no se le pide al cliente que la reenvíe (O-07).
  if (esCancelada(a.estado, a.motivo_error)) return null;
  if (a.estado === "error") {
    const motivo = a.motivo_error ?? "";
    if (MOTIVOS_INTERNOS.some((m) => m.test(motivo))) return null;
    if (/rfc del cliente/i.test(motivo)) problema = "el RFC de la factura no coincide con el tuyo (no eres el emisor ni el receptor)";
    else if (/no se pudo (abrir|subir)/i.test(motivo)) problema = "el archivo llegó dañado o incompleto";
    else problema = a.tipo === "xml" ? "no se pudo leer como factura (CFDI)" : "no se pudo leer";
  } else if (a.estado === "por_revisar" && (a.tipo === "pdf" || a.tipo === "imagen")) {
    problema = a.tipo === "pdf" ? "no pudimos leer los datos de la factura en el PDF" : "no pudimos leer los datos de la factura en la foto";
  }
  if (!problema) return null;
  const nombre = nombreDe(a.ruta_original);
  const recibido = dia(a.recibido_en);
  return {
    archivoId: a.id,
    nombre,
    recibidoEn: a.recibido_en,
    paraCliente: `Archivo "${nombre}"${recibido ? ` (recibido el ${recibido})` : ""}: ${problema}.`,
  };
}

export type Aviso = { asunto: string; texto: string; faltantes: number; ilegibles: number };

// Arma el aviso. Si no hay nada que pedir, devuelve null (no se manda un aviso vacío).
export function redactarAviso(datos: {
  despacho: string;
  cliente: string;
  faltantes: Faltante[];
  ilegibles: Ilegible[];
}): Aviso | null {
  const { faltantes, ilegibles } = datos;
  if (faltantes.length === 0 && ilegibles.length === 0) return null;
  const despacho = datos.despacho.trim() || "tu despacho contable";
  const lineas: string[] = [
    `Hola, ${datos.cliente.trim()}:`,
    "",
    `Te escribimos de ${despacho}. Al revisar tus facturas encontramos documentos que necesitamos para completar tu contabilidad.`,
  ];
  if (faltantes.length > 0) {
    lineas.push("", faltantes.length === 1 ? "Nos falta 1 factura:" : `Nos faltan ${faltantes.length} facturas:`);
    faltantes.forEach((f, i) => lineas.push(`${i + 1}. ${f.paraCliente}`));
  }
  if (ilegibles.length > 0) {
    lineas.push("", ilegibles.length === 1 ? "No pudimos leer 1 archivo que nos enviaste:" : `No pudimos leer ${ilegibles.length} archivos que nos enviaste:`);
    ilegibles.forEach((a, i) => lineas.push(`${i + 1}. ${a.paraCliente}`));
  }
  lineas.push(
    "",
    "¿Qué necesitamos? El archivo XML de cada factura (es el que te envía quien la emite, junto con el PDF). Puedes mandarlo por el medio de siempre.",
    "",
    "Gracias.",
    despacho,
  );
  const total = faltantes.length + ilegibles.length;
  return {
    asunto: `${despacho}: ${total === 1 ? "necesitamos 1 documento" : `necesitamos ${total} documentos`} de ${datos.cliente.trim()}`,
    texto: lineas.join("\n"),
    faltantes: faltantes.length,
    ilegibles: ilegibles.length,
  };
}

// Los enlaces mailto: y de WhatsApp tienen un largo práctico: si el aviso no cabe, se recorta y se avisa.
export const LARGO_MAXIMO_ENLACE = 1800;
const NOTA_RECORTE = "\n…\n(La lista completa va en un mensaje aparte.)";
export const recortarParaEnlace = (texto: string, maximo = LARGO_MAXIMO_ENLACE) =>
  texto.length <= maximo ? texto : `${texto.slice(0, texto.lastIndexOf("\n", maximo - NOTA_RECORTE.length))}${NOTA_RECORTE}`;

// Abre el programa de correo con el aviso escrito. Sin correo del cliente, queda en blanco para escribirlo.
export function enlaceMailto(aviso: Pick<Aviso, "asunto" | "texto">, correo?: string | null): string {
  const para = correo && /^[^\s@,;?&]+@[^\s@,;?&]+\.[^\s@,;?&]+$/.test(correo.trim()) ? correo.trim() : "";
  return `mailto:${para}?subject=${encodeURIComponent(aviso.asunto)}&body=${encodeURIComponent(recortarParaEnlace(aviso.texto))}`;
}

// Abre WhatsApp con el aviso escrito. Con teléfono (10 dígitos de México o con lada de país), va directo al chat;
// sin teléfono, WhatsApp deja elegir el contacto.
export function enlaceWhatsapp(aviso: Pick<Aviso, "texto">, telefono?: string | null): string {
  const digitos = (telefono ?? "").replace(/\D/g, "");
  const numero = digitos.length === 10 ? `52${digitos}` : digitos.length >= 11 && digitos.length <= 15 ? digitos : "";
  return `https://wa.me/${numero}?text=${encodeURIComponent(recortarParaEnlace(aviso.texto))}`;
}

// --- Envío ---------------------------------------------------------------------------------------------------------
// Hoy no hay servicio de correo saliente: el aviso se copia o se abre en el programa de correo o en WhatsApp de quien
// lo manda. `enviarAviso` es el punto único para conectar un proveedor después: basta pasarle un ProveedorCorreo
// (por ejemplo, desde src/app/clientes/[clienteId]/faltantes/acciones.ts) sin tocar las pantallas.
export type MedioAviso = "copiar" | "correo" | "whatsapp";
export const MEDIOS_AVISO: MedioAviso[] = ["copiar", "correo", "whatsapp"];
export type DestinoAviso = { correo?: string | null; telefono?: string | null };

export interface ProveedorCorreo {
  enviar(mensaje: { para: string; asunto: string; texto: string }): Promise<{ ok: boolean; error?: string }>;
}

export type ResultadoAviso = {
  enviado: boolean; // true solo si un proveedor lo mandó; sin proveedor, lo manda la persona con los enlaces
  medio: "proveedor" | "manual";
  mailto: string;
  whatsapp: string;
  error?: string;
};

export async function enviarAviso(aviso: Aviso, destino: DestinoAviso = {}, proveedor?: ProveedorCorreo): Promise<ResultadoAviso> {
  const manual = { mailto: enlaceMailto(aviso, destino.correo), whatsapp: enlaceWhatsapp(aviso, destino.telefono) };
  if (!proveedor) return { enviado: false, medio: "manual", ...manual };
  if (!destino.correo) return { enviado: false, medio: "manual", ...manual, error: "El cliente no tiene correo registrado." };
  try {
    const r = await proveedor.enviar({ para: destino.correo, asunto: aviso.asunto, texto: aviso.texto });
    return r.ok ? { enviado: true, medio: "proveedor", ...manual } : { enviado: false, medio: "manual", ...manual, error: r.error ?? "El proveedor de correo no pudo enviar el aviso." };
  } catch {
    return { enviado: false, medio: "manual", ...manual, error: "El proveedor de correo no respondió." };
  }
}
