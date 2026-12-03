import { AppShell } from "@/components/AppShell";
import { CentroAyuda } from "@/components/ayuda/CentroAyuda";
import { IconoAyuda } from "@/components/Iconos";
import { EncabezadoPagina } from "@/components/ui/Pagina";
import { NOMBRE_APP } from "@/lib/config";
import { getPerfil } from "@/lib/datos";

export const metadata = { title: `Ayuda · ${NOMBRE_APP}` };

// Ayuda del sistema: explicación de cada pantalla del menú, con ilustraciones animadas, y preguntas frecuentes.
// La ven todos los roles; cada uno solo ve lo que su menú incluye.
export default async function AyudaPage() {
  const perfil = await getPerfil();
  return (
    <AppShell active="/ayuda">
      <EncabezadoPagina
        contexto={perfil?.despacho || NOMBRE_APP}
        titulo="Ayuda"
        icono={<IconoAyuda size={26} />}
        descripcion="Explicación de cada pantalla del sistema y respuestas a las preguntas más frecuentes."
      />
      <CentroAyuda rol={perfil?.rol ?? ""} />
    </AppShell>
  );
}
