// Antivirus ClamAV opcional (G3). Si existe CLAMAV_HOST, cada archivo se manda al servicio clamd por red con el
// protocolo INSTREAM antes de guardarse. Solo usa node:net: no agrega dependencias. Solo para el servidor.
//
// Variables de entorno:
//   CLAMAV_HOST        servidor de clamd (por ejemplo, "127.0.0.1"). Sin esta variable, ClamAV no se usa.
//   CLAMAV_PORT        puerto (3310 si no se indica).
//   CLAMAV_TIMEOUT_MS  espera máxima por archivo (15000 si no se indica).
//   CLAMAV_SI_FALLA    "rechazar" (por omisión): si clamd no responde, el archivo no se guarda. "permitir": se guarda
//                      con solo la revisión propia y el fallo queda en el registro del servidor.
import { connect } from "node:net";

export type ConfigClamAV = { host: string; puerto: number; esperaMs: number; siFalla: "rechazar" | "permitir" };
export type ResultadoClamAV =
  | { estado: "limpio" }
  | { estado: "infectado"; firma: string }
  | { estado: "fallo"; detalle: string };

export function configClamAV(env: Record<string, string | undefined> = process.env): ConfigClamAV | null {
  const host = env.CLAMAV_HOST?.trim();
  if (!host) return null;
  const puerto = Number(env.CLAMAV_PORT);
  const espera = Number(env.CLAMAV_TIMEOUT_MS);
  return {
    host,
    puerto: Number.isInteger(puerto) && puerto > 0 && puerto < 65536 ? puerto : 3310,
    esperaMs: Number.isFinite(espera) && espera > 0 ? espera : 15_000,
    siFalla: env.CLAMAV_SI_FALLA?.trim().toLowerCase() === "permitir" ? "permitir" : "rechazar",
  };
}

// Respuesta de clamd: "stream: OK", "stream: <firma> FOUND" o "<detalle> ERROR".
export function leerRespuestaClamAV(respuesta: string): ResultadoClamAV {
  const texto = respuesta.replace(/\0/g, "").trim();
  if (/^stream: OK$/.test(texto)) return { estado: "limpio" };
  const hallado = /^stream: (.+) FOUND$/.exec(texto);
  if (hallado) return { estado: "infectado", firma: hallado[1] };
  return { estado: "fallo", detalle: texto || "sin respuesta" };
}

const TROZO = 64 * 1024;

// Manda los bytes a clamd (zINSTREAM): cada trozo va con su tamaño en 4 bytes; un tamaño 0 termina el envío.
export function escanearConClamAV(bytes: Uint8Array, config: Pick<ConfigClamAV, "host" | "puerto" | "esperaMs">): Promise<ResultadoClamAV> {
  return new Promise((resolver) => {
    let respuesta = "";
    let terminado = false;
    const terminar = (r: ResultadoClamAV) => {
      if (terminado) return;
      terminado = true;
      socket.destroy();
      resolver(r);
    };
    const socket = connect({ host: config.host, port: config.puerto });
    socket.setTimeout(config.esperaMs, () => terminar({ estado: "fallo", detalle: "ClamAV no respondió a tiempo" }));
    socket.on("error", (e) => terminar({ estado: "fallo", detalle: `No se pudo conectar con el antivirus: ${e.message}` }));
    socket.on("data", (d) => {
      respuesta += d.toString("utf8");
      if (respuesta.includes("\0")) terminar(leerRespuestaClamAV(respuesta));
    });
    socket.on("close", () => terminar(leerRespuestaClamAV(respuesta)));
    socket.on("connect", () => {
      socket.write("zINSTREAM\0");
      for (let i = 0; i < bytes.length; i += TROZO) {
        const trozo = bytes.subarray(i, i + TROZO);
        const largo = Buffer.alloc(4);
        largo.writeUInt32BE(trozo.length);
        socket.write(largo);
        socket.write(trozo);
      }
      socket.write(Buffer.alloc(4)); // tamaño 0: fin
    });
  });
}
