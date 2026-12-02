export type EstadoSat = "vigente" | "cancelada" | "no_encontrada";

const URL_SAT = "https://consultaqr.facturaelectronica.sat.gob.mx/ConsultaCFDIService.svc";

type DatosConsulta = { uuid: string; rfcEmisor: string; rfcReceptor: string; total: string; sello: string | null };

const escapar = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Misma expresión que lleva el código QR de la factura: total con 10 enteros y 6 decimales,
// y los últimos 8 caracteres del sello.
export function expresionSat(d: DatosConsulta) {
  const [entero, decimales = ""] = d.total.split(".");
  const tt = `${entero.padStart(10, "0")}.${decimales.padEnd(6, "0").slice(0, 6)}`;
  const fe = d.sello ? `&fe=${d.sello.slice(-8)}` : "";
  return `?id=${d.uuid}&re=${d.rfcEmisor}&rr=${d.rfcReceptor}&tt=${tt}${fe}`;
}

// Devuelve el estado de la respuesta del SAT, o null si no se entiende.
export function interpretarEstado(respuesta: string): EstadoSat | null {
  const estado = respuesta.match(/<(?:\w+:)?Estado>([^<]*)<\/(?:\w+:)?Estado>/)?.[1]?.trim().toLowerCase();
  if (estado === "vigente") return "vigente";
  if (estado === "cancelado") return "cancelada";
  if (estado === "no encontrado") return "no_encontrada";
  return null;
}

// El mensaje que se le manda al SAT: una dirección, unos encabezados y un cuerpo en formato SOAP.
export function solicitudSat(datos: DatosConsulta) {
  const body =
    `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:tem="http://tempuri.org/">` +
    `<soapenv:Header/><soapenv:Body><tem:Consulta><tem:expresionImpresa>${escapar(expresionSat(datos))}</tem:expresionImpresa>` +
    `</tem:Consulta></soapenv:Body></soapenv:Envelope>`;
  return {
    url: URL_SAT,
    headers: {
      "Content-Type": "text/xml; charset=utf-8",
      SOAPAction: "http://tempuri.org/IConsultaCFDIService/Consulta",
    },
    body,
  };
}

// ¿La respuesta es del servicio del SAT? Una página de mantenimiento o un error del servidor no lo son.
const esRespuestaSat = (texto: string) => /<(?:\w+:)?(?:Estado|CodigoEstatus)[\s>/]/.test(texto);

// Para las pruebas con el SAT simulado (F1) y para ajustar sin tocar el código: SAT_URL_CONSULTA cambia la dirección.
export type OpcionesConsulta = {
  url?: string; // por defecto, la del SAT (o SAT_URL_CONSULTA)
  intentos?: number; // por defecto 3
  esperaMs?: number; // espera entre intentos: esperaMs, 2 × esperaMs… (por defecto 1500)
  tiempoMs?: number; // tiempo máximo de cada intento (por defecto 8000)
};

// null significa "no se pudo consultar" (sin respuesta, tiempo agotado o respuesta rara); no es lo mismo que "no encontrada".
// Hasta 3 intentos con espera creciente. Reintenta si el SAT no respondió, respondió con error o con algo que no es
// su respuesta (p. ej. una página de mantenimiento); no reintenta si respondió "no encontrada" o un código propio.
export async function consultarEstadoSat(datos: DatosConsulta, opciones: OpcionesConsulta = {}): Promise<EstadoSat | null> {
  const { headers, body } = solicitudSat(datos);
  const url = opciones.url ?? process.env.SAT_URL_CONSULTA ?? URL_SAT;
  const intentos = opciones.intentos ?? 3;
  const esperaMs = opciones.esperaMs ?? 1500;
  for (let intento = 1; intento <= intentos; intento++) {
    try {
      const respuesta = await fetch(url, { method: "POST", headers, body, signal: AbortSignal.timeout(opciones.tiempoMs ?? 8000) });
      if (respuesta.ok) {
        const texto = await respuesta.text();
        if (esRespuestaSat(texto)) return interpretarEstado(texto);
      }
    } catch {
      // sin respuesta: se intenta de nuevo
    }
    if (intento < intentos) await new Promise((r) => setTimeout(r, intento * esperaMs));
  }
  return null;
}

// Lo que se guarda en la factura tras consultar (F1): el estado con la fecha de la consulta; si el SAT no respondió,
// los dos quedan vacíos ("sin consultar") para que se pueda volver a consultar después.
export function camposSat(sat: EstadoSat | null, ahora: Date = new Date()) {
  return { estado_sat: sat, fecha_consulta_sat: sat ? ahora.toISOString() : null };
}
