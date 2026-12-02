// ZIP que se arma y se envía por partes (D5): la exportación de un cliente puede pesar cientos de MB, así que no se
// arma completa en memoria. Cada archivo se comprime y sale al flujo conforme se agrega; solo queda en memoria lo que
// el navegador aún no ha pedido (más el archivo en curso). Usa fflate, que el proyecto ya tiene.
// Sin dependencias de Next, para probarlo solo (pruebas/exportar-cliente.test.mjs).
import { Zip, ZipDeflate, ZipPassThrough, strToU8 } from "fflate";

export type EntradaZip = {
  escribir(parte: Uint8Array | string): Promise<void>;
  cerrar(): Promise<void>;
};

export type EscritorZip = {
  flujo: ReadableStream<Uint8Array>;
  // Un archivo completo. `comprimir: false` para lo que ya viene comprimido (PDF, imágenes, ZIP, xlsx).
  archivo(nombre: string, contenido: Uint8Array | string, opciones?: { comprimir?: boolean }): Promise<void>;
  // Un archivo que se escribe por partes (por ejemplo, un CSV que se lee de la base por lotes). Uno a la vez.
  abrir(nombre: string, opciones?: { comprimir?: boolean }): EntradaZip;
  terminar(): Promise<void>;
  fallar(error: unknown): void;
  bytesEscritos(): number;
};

const MEMORIA_MAXIMA = 8 * 1024 * 1024; // lo que puede esperar en cola antes de frenar al que escribe

export function crearZip(): EscritorZip {
  let control!: ReadableStreamDefaultController<Uint8Array>;
  let avisar: (() => void) | null = null;
  let cancelado = false;
  let escritos = 0;
  const nombres = new Set<string>();

  const flujo = new ReadableStream<Uint8Array>(
    {
      start(c) {
        control = c;
      },
      pull() {
        avisar?.();
        avisar = null;
      },
      cancel() {
        cancelado = true; // el navegador cerró la descarga
        avisar?.();
        avisar = null;
      },
    },
    { highWaterMark: MEMORIA_MAXIMA, size: (parte) => parte.byteLength },
  );

  const zip = new Zip((error, parte, final) => {
    if (cancelado) return;
    if (error) {
      control.error(error);
      cancelado = true;
      return;
    }
    escritos += parte.byteLength;
    control.enqueue(parte);
    if (final) control.close();
  });

  // Espera a que el navegador pida más antes de seguir escribiendo.
  const hayEspacio = async () => {
    if (cancelado) throw new Error("La descarga se canceló.");
    if ((control.desiredSize ?? 1) > 0) return;
    await new Promise<void>((listo) => {
      avisar = listo;
    });
    if (cancelado) throw new Error("La descarga se canceló.");
  };

  const abrir = (nombre: string, opciones: { comprimir?: boolean } = {}): EntradaZip => {
    if (nombres.has(nombre)) throw new Error(`Nombre repetido en el ZIP: ${nombre}`);
    nombres.add(nombre);
    const entrada = opciones.comprimir === false ? new ZipPassThrough(nombre) : new ZipDeflate(nombre, { level: 6 });
    zip.add(entrada);
    return {
      async escribir(parte) {
        await hayEspacio();
        entrada.push(typeof parte === "string" ? strToU8(parte) : parte, false);
      },
      async cerrar() {
        await hayEspacio();
        entrada.push(new Uint8Array(0), true);
      },
    };
  };

  return {
    flujo,
    abrir,
    async archivo(nombre, contenido, opciones) {
      const entrada = abrir(nombre, opciones);
      await entrada.escribir(contenido);
      await entrada.cerrar();
    },
    async terminar() {
      await hayEspacio();
      zip.end();
    },
    fallar(error) {
      if (cancelado) return;
      cancelado = true;
      try {
        control.error(error);
      } catch {
        // el flujo ya estaba cerrado
      }
      avisar?.();
    },
    bytesEscritos: () => escritos,
  };
}
