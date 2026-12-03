import { Logo } from "@/components/Logo";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { NOMBRE_APP } from "@/lib/config";
import { EscenaLogin } from "./EscenaLogin";
import { LoginForm } from "./LoginForm";

export const metadata = { title: `Iniciar sesión · ${NOMBRE_APP}` };

// En pantallas anchas, a la izquierda la escena animada y a la derecha el formulario; en las angostas, solo el formulario.
export default function LoginPage() {
  return (
    <div className="grid min-h-screen w-full bg-bg lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <EscenaLogin />
      <main id="contenido" className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="flex w-full max-w-[420px] animate-aparecer flex-col gap-6">
          <div className="flex items-center gap-2.5 lg:hidden">
            <Logo size={30} />
            <span className="text-subtitle font-bold tracking-tight">{NOMBRE_APP}</span>
          </div>
          <header className="flex flex-col gap-1.5">
            <h1 className="m-0 text-display leading-tight font-bold">Iniciar sesión</h1>
            <p className="m-0 text-body text-text-muted">Entra con el correo y la contraseña que te dio tu despacho.</p>
          </header>
          <Tarjeta etiqueta="Datos para entrar">
            <LoginForm />
          </Tarjeta>
          <p className="m-0 text-small text-text-muted">
            ¿No puedes entrar? Pide al administrador de tu despacho que revise tu cuenta o te dé una contraseña nueva.
          </p>
        </div>
      </main>
    </div>
  );
}
