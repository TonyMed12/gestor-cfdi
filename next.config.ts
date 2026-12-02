import type { NextConfig } from "next";

const enProduccion = process.env.NODE_ENV === "production";

// Origen del proyecto de Supabase (API, autenticación y archivos). Si la variable falta al compilar,
// se permite cualquier proyecto de supabase.co para no dejar la aplicación sin conexión.
function origenSupabase(): { https: string; wss: string } {
  try {
    const { host } = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
    if (host) return { https: `https://${host}`, wss: `wss://${host}` };
  } catch {}
  return { https: "https://*.supabase.co", wss: "wss://*.supabase.co" };
}

// L1. Política de contenido (CSP): qué puede cargar el navegador y de dónde. Ver docs/44-despliegue-https.md.
//   - script-src y style-src llevan 'unsafe-inline' porque Next.js inserta scripts y estilos en línea al hidratar;
//     quitarlo exige un nonce por solicitud desde src/proxy.ts (pendiente, anotado en la guía).
//   - Supabase: el navegador llama a su API y sube archivos directo al almacenamiento (connect-src), y los PDF e
//     imágenes se abren con URL firmadas de su almacenamiento (img-src, frame-src, object-src).
//   - Las fuentes de next/font se sirven desde el propio sitio (font-src 'self').
//   - En desarrollo, webpack necesita 'unsafe-eval' y un WebSocket local para recargar en caliente.
function politicaDeContenido(): string {
  const supabase = origenSupabase();
  const reglas = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${enProduccion ? "" : " 'unsafe-eval'"}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${supabase.https}`,
    "font-src 'self' data:",
    `connect-src 'self' ${supabase.https} ${supabase.wss}${enProduccion ? "" : " ws://localhost:* ws://127.0.0.1:*"}`,
    `frame-src 'self' blob: ${supabase.https}`,
    `object-src 'self' blob: ${supabase.https}`,
    "worker-src 'self' blob:",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  if (enProduccion) reglas.push("upgrade-insecure-requests");
  return reglas.join("; ");
}

const cabeceras = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Content-Security-Policy", value: politicaDeContenido() },
  // L1. HSTS: el navegador recuerda dos años que este sitio solo se visita por HTTPS. Solo en producción, para no
  // dejar "pegado" a HTTPS el localhost de quien desarrolla. Sin "preload": eso es un compromiso aparte del dominio.
  ...(enProduccion ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // OCR y lectura de PDF corren en el servidor, con sus propios archivos (modelo en español, wasm).
  // xmllint-wasm (E1) arranca un worker desde su propia carpeta: tampoco se empaqueta.
  // @napi-rs/canvas (E5) es nativo: convierte la página del PDF escaneado en imagen para el OCR.
  serverExternalPackages: ["tesseract.js", "pdfjs-dist", "xmllint-wasm", "@napi-rs/canvas"],
  // En Vercel cada función solo lleva los archivos que Next detecta. Estos se leen del disco por ruta
  // (process.cwd()), así que se incluyen a mano: los XSD del SAT (validación E1) y el modelo de OCR en español.
  outputFileTracingIncludes: {
    "/**": ["./esquemas/cfdi/**/*", "./node_modules/xmllint-wasm/**/*","./node_modules/@tesseract.js-data/spa/**/*", "./node_modules/pdfjs-dist/standard_fonts/**/*"],
  },
  // El envío por enlace sube hasta 20 XML en una sola acción; el límite por defecto (1 MB) es menor.
  experimental: { serverActions: { bodySizeLimit: "25mb" } },
  // Cabeceras de seguridad para todas las rutas.
  async headers() {
    return [{ source: "/(.*)", headers: cabeceras }];
  },
};

export default nextConfig;
