import type { ReactNode } from "react";
import { Logo } from "@/components/Logo";
import { NOMBRE_APP } from "@/lib/config";

const ANCHOS = {
  estrecho: "max-w-[420px]", // inicio de sesión
  medio: "max-w-[560px]", // verificación en dos pasos
  amplio: "max-w-[640px]", // enlace del cliente
  lectura: "max-w-[720px]",
  documento: "max-w-[1040px]", // aviso de privacidad, con índice al lado
};

// Marco de las páginas sin menú (inicio de sesión, verificación en dos pasos, enlace del cliente, aviso de
// privacidad): la marca arriba, el título de la página, el contenido en una columna y, al pie, un enlace
// discreto al aviso de privacidad. Las páginas con sesión usan <AppShell>.
export function MarcoPublico({
  titulo,
  descripcion,
  ancho = "estrecho",
  centrado = false,
  enlacePrivacidad = true,
  notaPie,
  children,
}: {
  titulo: ReactNode; // el <h1> de la página
  descripcion?: ReactNode; // una frase: para quién es o qué se hace aquí
  ancho?: keyof typeof ANCHOS;
  centrado?: boolean; // true: la columna queda a media altura (pantallas cortas como el inicio de sesión)
  enlacePrivacidad?: boolean; // false en la propia página del aviso
  notaPie?: ReactNode; // texto breve antes del enlace: para qué se usan los datos
  children: ReactNode;
}) {
  return (
    <div className={`flex min-h-screen w-full flex-col items-center bg-bg px-4 py-8 sm:py-12 ${centrado ? "justify-center" : ""}`}>
      <div className={`flex w-full flex-col gap-6 ${ANCHOS[ancho]}`}>
        <div className="flex items-center gap-2.5">
          <Logo size={30} />
          <span className="text-subtitle font-bold tracking-tight">{NOMBRE_APP}</span>
        </div>
        <main id="contenido" className="flex flex-col gap-5">
          <header className="flex flex-col gap-1.5">
            <h1 className="m-0 text-display leading-tight font-bold break-words">{titulo}</h1>
            {descripcion && <p className="m-0 text-body text-text-muted">{descripcion}</p>}
          </header>
          {children}
        </main>
        {(enlacePrivacidad || notaPie) && (
          <footer className="border-t border-border pt-4 text-small text-text-muted">
            <p className="m-0">
              {notaPie}
              {notaPie && enlacePrivacidad && " "}
              {enlacePrivacidad && (
                // Se abre aparte para no perder lo que la persona lleva escrito o elegido.
                <a href="/privacidad" target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center font-medium">
                  Aviso de privacidad
                  <span className="sr-only"> (se abre en otra pestaña)</span>
                </a>
              )}
            </p>
          </footer>
        )}
      </div>
    </div>
  );
}
