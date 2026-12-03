import { NOMBRE_APP } from "@/lib/config";
import { EscenaLogin } from "./EscenaLogin";
import { PanelLogin } from "./PanelLogin";

export const metadata = { title: `Iniciar sesión · ${NOMBRE_APP}` };

// Con la pantalla ancha, a la izquierda la escena animada y a la derecha el formulario; en las angostas, solo el formulario.
// La textura de puntos del fondo es una cuadrícula tenue que se desvanece hacia los bordes.
const PUNTOS = {
  backgroundImage: "radial-gradient(circle, rgb(14 124 102 / 0.14) 1.2px, transparent 1.5px)",
  backgroundSize: "22px 22px",
};

export default function LoginPage() {
  return (
    <div className="relative grid min-h-screen w-full bg-bg lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <EscenaLogin />
      <main id="contenido" className="relative flex items-center justify-center overflow-hidden px-4 py-10 sm:px-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_at_center,transparent_35%,black_100%)]"
          style={PUNTOS}
        />
        <div className="relative flex w-full justify-center">
          <PanelLogin />
        </div>
      </main>
    </div>
  );
}
