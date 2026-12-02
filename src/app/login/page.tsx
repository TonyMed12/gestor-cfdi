import { MarcoPublico } from "@/components/ui/MarcoPublico";
import { Tarjeta } from "@/components/ui/Tarjeta";
import { NOMBRE_APP } from "@/lib/config";
import { LoginForm } from "./LoginForm";

export const metadata = { title: `Iniciar sesión · ${NOMBRE_APP}` };

export default function LoginPage() {
  return (
    <MarcoPublico
      titulo="Iniciar sesión"
      descripcion="Entra con el correo y la contraseña que te dio tu despacho."
      centrado
    >
      <Tarjeta etiqueta="Datos para entrar">
        <LoginForm />
      </Tarjeta>
      <p className="m-0 text-small text-text-muted">
        ¿No puedes entrar? Pide al administrador de tu despacho que revise tu cuenta o te dé una contraseña nueva.
      </p>
    </MarcoPublico>
  );
}
