import type { Metadata } from "next";
import type { ReactNode } from "react";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import "./globals.css";
import { RegionAvisos } from "@/components/ui/Toast";
import { NOMBRE_APP } from "@/lib/config";

const fuenteSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--fuente-sans",
});
const fuenteMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--fuente-mono",
});

export const metadata: Metadata = {
  title: NOMBRE_APP,
  description:
    "Lector y clasificador de facturas CFDI para despachos contables",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="es-MX"
      className={`h-full antialiased ${fuenteSans.variable} ${fuenteMono.variable}`}
    >
      <body className="min-h-full flex flex-col bg-bg text-text">
        {children}
        {/* Avisos breves (toast) de toda la aplicación: avisar("…") desde cualquier componente del navegador. */}
        <RegionAvisos />
      </body>
    </html>
  );
}
