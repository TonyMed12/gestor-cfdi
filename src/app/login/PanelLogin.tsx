"use client";

import { useState } from "react";
import { Logo } from "@/components/Logo";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { NOMBRE_APP } from "@/lib/config";
import { LoginForm } from "./LoginForm";
import { MascotaFactura } from "./MascotaFactura";

// Lado derecho del inicio de sesión. Es del navegador porque la mascota reacciona a "Mostrar la contraseña".
export function PanelLogin() {
  const [verContrasena, setVerContrasena] = useState(false);
  return (
    <div className="flex w-full max-w-[440px] animate-aparecer flex-col gap-6">
      <div className="flex items-center gap-2.5 lg:hidden">
        <Logo size={30} />
        <span className="text-subtitle font-bold tracking-tight">{NOMBRE_APP}</span>
      </div>
      <header className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <h1 className="m-0 text-display leading-tight font-bold">Iniciar sesión</h1>
          <p className="m-0 text-body text-text-muted">Acceso con el correo y la contraseña que entregó el despacho.</p>
        </div>
        <div className="-mb-1 shrink-0">
          <MascotaFactura tapandoOjos={verContrasena} />
        </div>
      </header>
      <Tarjeta
        etiqueta="Datos para entrar"
        className="border-t-4 border-t-accent shadow-pop [&>div]:p-7"
      >
        <LoginForm alVerContrasena={setVerContrasena} />
      </Tarjeta>
      <p className="m-0 text-small text-text-muted">
        Si no es posible entrar, el administrador del despacho puede revisar la cuenta o entregar una contraseña nueva.
      </p>
    </div>
  );
}
