"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { olvidarDatosMenu } from "./datos-menu";
import { IconoSalir } from "./Iconos";
import { supabase } from "@/lib/supabase";

export function BotonSalir() {
  const router = useRouter();
  const [saliendo, setSaliendo] = useState(false);

  async function salir() {
    setSaliendo(true);
    // "local": cierra la sesión de este navegador; las de otros dispositivos siguen abiertas.
    await supabase.auth.signOut({ scope: "local" });
    olvidarDatosMenu();
    router.push("/login");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={salir}
      disabled={saliendo}
      className="flex min-h-11 items-center gap-2.5 rounded-control px-2.5 text-left text-body text-text-soft enabled:hover:bg-surface-hover disabled:opacity-60"
    >
      <IconoSalir size={18} />
      {saliendo ? "Saliendo…" : "Cerrar sesión"}
    </button>
  );
}
