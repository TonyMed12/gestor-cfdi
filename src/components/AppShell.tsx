import type { ReactNode } from "react";
import { Sidebar } from "./Sidebar";

// Armazón de las pantallas con sesión: menú a la izquierda (arriba en móvil) y el contenido.
// `active` es la ruta del menú que debe quedar marcada ("/clientes" también para sus páginas hijas).
// Cada página pone dentro, en este orden: <EncabezadoPagina>, <RecorridoProceso> si es parte del flujo,
// avisos, contenido y <SiguientePaso>. Ver docs/20-guia-de-diseno.md.
export function AppShell({
  active,
  ancho = "normal",
  children,
}: {
  active: string;
  ancho?: "normal" | "completo"; // «completo» quita el ancho máximo (tablas muy anchas, revisión a dos columnas)
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen w-full flex-col md:flex-row">
      <a
        href="#contenido"
        className="sr-only z-50 rounded-control bg-surface px-4 py-2.5 font-semibold shadow-pop focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Saltar al contenido
      </a>
      <Sidebar active={active} />
      <main id="contenido" tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
        <div
          className={`mx-auto flex w-full flex-1 animate-aparecer flex-col gap-6 px-4 py-6 md:px-8 md:py-8 ${
            ancho === "completo" ? "" : "max-w-[1240px]"
          }`}
        >
          {children}
        </div>
      </main>
    </div>
  );
}
