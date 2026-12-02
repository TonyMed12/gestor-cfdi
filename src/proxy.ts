import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { esRutaPublica, nivelDeToken, redireccionPara, type SesionAcceso } from "@/lib/acceso";

// Protege las rutas. Las reglas están en src/lib/acceso.ts (probadas en pruebas/acceso.test.mjs):
//   - sin sesión solo se entra a /login y a las rutas públicas (enlace del cliente, webhook de correo, salud, privacidad);
//   - G2: si a la persona se le exige la verificación en dos pasos (o ya la activó) y la sesión no la ha pasado,
//     no sale de /verificacion;
//   - G8: el rol cliente solo ve /portal, y el personal del despacho no entra a /portal.
// Esto decide la pantalla; los datos los protege la base (RLS, scripts 33 a 35).
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookies) => {
          cookies.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookies.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // getUser() valida la sesión con Supabase en lugar de confiar solo en la cookie.
  const { data: { user } } = await supabase.auth.getUser();
  const ruta = request.nextUrl.pathname;

  // Al redirigir se copian las cookies que Supabase acaba de renovar; si se pierden, el navegador
  // conserva un token ya rotado y la sesión puede cerrarse en la siguiente renovación.
  const redirigir = (ruta: string) => {
    const redireccion = NextResponse.redirect(new URL(ruta, request.url));
    response.cookies.getAll().forEach((cookie) => redireccion.cookies.set(cookie));
    return redireccion;
  };

  // Las rutas públicas no dependen de quién esté en sesión: no se consulta nada más.
  if (esRutaPublica(ruta)) return response;

  let sesion: SesionAcceso | null = null;
  if (user) {
    // La propia fila de usuario se puede leer aun sin el segundo paso (política "ver usuarios del despacho").
    let { data: fila } = await supabase.from("usuario").select("rol, exigir_dos_pasos").eq("id", user.id).maybeSingle();
    if (!fila) {
      // Base sin el script 34 (no existe la columna): se sigue protegiendo por rol.
      const { data: basica } = await supabase.from("usuario").select("rol").eq("id", user.id).maybeSingle();
      fila = basica ? { rol: basica.rol, exigir_dos_pasos: false } : null;
    }
    // Nivel de la sesión ("aal1" o "aal2"): viene en el token, que getUser() acaba de validar con Supabase.
    // Los factores (la app de códigos dada de alta) vienen en el usuario que devolvió Supabase.
    const { data: { session } } = await supabase.auth.getSession();
    sesion = {
      rol: fila?.rol ?? null,
      exigeDosPasos: fila?.exigir_dos_pasos === true,
      tieneFactor: (user.factors ?? []).some((f) => f.status === "verified"),
      nivel: nivelDeToken(session?.access_token),
    };
  }

  const destino = redireccionPara(ruta, sesion);
  return destino ? redirigir(destino) : response;
}

export const config = {
  // api/salud queda fuera: es público y no debe depender de la sesión (lo consulta el monitor, L3).
  // api/correo/ también (J2): el webhook de correo entrante no tiene sesión; lo protege su secreto compartido.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/salud$|api/correo/|.*\\.(?:svg|png|jpg|jpeg|ico)$).*)"],
};
