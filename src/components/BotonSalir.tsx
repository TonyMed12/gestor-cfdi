"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { olvidarDatosMenu } from "./datos-menu";
import { IconoSalir } from "./Iconos";
import { clasesBoton } from "./ui/Boton";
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
      className={clasesBoton({ variante: "neutro", tamano: "nav", completo: true, inicio: true })}
    >
      <IconoSalir size={18} />
      {saliendo ? "Saliendo…" : "Cerrar sesión"}
    </button>
  );
}
