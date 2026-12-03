"use client";

import { usePathname } from "next/navigation";
import { MENU } from "@/components/menu";

// Ícono de la pantalla actual, el mismo del menú: así cada título lleva su símbolo sin tocar cada página.
export function IconoDePantalla() {
  const ruta = usePathname();
  const enlace = MENU.flatMap((g) => g.enlaces)
    .filter((e) => ruta === e.href || ruta.startsWith(`${e.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
  if (!enlace) return null;
  const Icono = enlace.icono;
  return (
    <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-card bg-accent-soft text-accent-soft-text transition-transform duration-200 hover:rotate-3 hover:scale-105">
      <Icono size={24} />
    </span>
  );
}
