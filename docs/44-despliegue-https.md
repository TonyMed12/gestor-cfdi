# Despliegue con HTTPS (L1)

Tarea L1 de [14-lista-completa-de-tareas.md](14-lista-completa-de-tareas.md) (RNF-07, S4-08). Decisión del dueño: la aplicación corre en **Vercel** y la base, las cuentas y los archivos en **Supabase**.

**Criterio de aceptación:** el sistema responde solo por HTTPS y el certificado es válido.

## 1. Quién hace qué

| Parte | Quién la resuelve |
|---|---|
| Certificado válido y renovación automática | Vercel (Let's Encrypt), para `*.vercel.app` y para el dominio propio |
| Redirección de HTTP a HTTPS | Vercel, siempre (código 308). No hay forma de servir la aplicación sin cifrar |
| Que el navegador recuerde usar solo HTTPS (HSTS) | El repositorio: cabecera `Strict-Transport-Security` en `next.config.ts` |
| Política de contenido (CSP) y demás cabeceras | El repositorio: `next.config.ts` |
| Conexión cifrada entre la aplicación y Supabase | Supabase solo atiende por HTTPS |
| Comprobación continua | `/api/salud` y `.github/workflows/monitoreo-salud.yml` ([46-disponibilidad-y-monitoreo.md](46-disponibilidad-y-monitoreo.md)) |

## 2. Lo que quedó en el repositorio

- **`next.config.ts`**
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains` (dos años), solo en producción. No lleva `preload`: inscribir el dominio en la lista de precarga de los navegadores es un compromiso difícil de revertir y lo decide el dueño del dominio.
  - `Content-Security-Policy`: todo desde el propio sitio; conexiones, imágenes y documentos incrustados solo desde el proyecto de Supabase (se toma de `NEXT_PUBLIC_SUPABASE_URL` al compilar); `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`, `upgrade-insecure-requests`.
  - `script-src` y `style-src` llevan `'unsafe-inline'`: Next.js inserta scripts y estilos en línea al cargar cada página. Quitarlo exige generar un *nonce* por petición desde `src/proxy.ts` y vuelve dinámicas todas las páginas; queda como mejora pendiente.
  - `outputFileTracingIncludes`: en Vercel cada función solo lleva los archivos que Next detecta. Los XSD del SAT (`esquemas/cfdi/`), `xmllint-wasm` y el modelo de OCR en español se leen del disco por ruta, así que se incluyen a mano.
- **`src/app/api/salud/route.ts`**: `GET /api/salud` responde `200 {"estado":"ok","base":"ok",...}` si la aplicación y la base contestan y `503` si no. Es público, no devuelve datos y usa la clave pública (no la de servicio).
- **`src/lib/acceso.ts` / `src/proxy.ts`**: `/api/salud` está entre las rutas públicas (junto con `/login`, `/enviar/…`, `/api/correo/…` y `/privacidad`) y fuera del `matcher` del proxy.

## 3. Despliegue paso a paso

Antes: la base ya está creada como indica el [manual de instalación](07-manual-instalacion.md) (secciones 2 a 4).

1. **Sube el código a GitHub**, incluida la carpeta `esquemas/cfdi/` (los XSD del SAT). Si falta, la lectura de XML falla en producción con «Falta cfdi40-completo.xsd».
2. Entra a <https://vercel.com>, **Add New > Project** e importa el repositorio. Vercel detecta Next.js; no cambies el comando de compilación (`npm run build`).
3. En **Environment Variables** agrega, para *Production* (y *Preview* si se usará):

   | Variable | Valor | Obligatoria |
   |---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase > Project Settings > API > Project URL | Sí |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Clave pública (`sb_publishable_…` o `anon`) | Sí |
   | `SUPABASE_SERVICE_ROLE_KEY` | Clave secreta (`sb_secret_…` o `service_role`). Márcala como *Sensitive* | Sí |
   | Las demás de `.env.example` | Ver la tabla del manual de instalación, sección 5 | No |

   Las dos `NEXT_PUBLIC_…` se graban al compilar: si cambian, hay que volver a desplegar (**Deployments > Redeploy**).
4. **Deploy**. Al terminar, abre la dirección `https://<proyecto>.vercel.app/api/salud`: debe decir `"estado":"ok"`.
5. **Dominio propio** (opcional pero recomendado): **Settings > Domains > Add**, escribe el dominio (por ejemplo `cfdi.midespacho.mx`) y crea en tu proveedor de dominio el registro que Vercel indica (un `CNAME` hacia `cname.vercel-dns.com` para un subdominio). El certificado se emite solo en unos minutos.
6. **Supabase > Authentication > URL Configuration**: pon en *Site URL* la dirección definitiva (`https://cfdi.midespacho.mx`) y agrégala a *Redirect URLs*.
7. **Supabase > Authentication > Sign In / Providers > Multi-Factor**: activa TOTP (la verificación en dos pasos de `/verificacion` lo necesita).
8. En GitHub, **Settings > Secrets and variables > Actions > Variables**, crea `URL_APP` con la dirección definitiva para que arranque el monitoreo.

## 4. Límites de Vercel que afectan a esta aplicación

- **Cuerpo de cada petición: unos 4.5 MB.** Las subidas de archivos pasan por acciones del servidor, así que **una subida que pese más de ~4.5 MB en total falla en Vercel** (error 413, «Request Entity Too Large»), aunque `next.config.ts` permita 25 MB y el almacenamiento 20 MB por archivo. Esos dos límites solo aplican fuera de Vercel. En la práctica: un XML pesa pocos KB y cabe siempre; un PDF escaneado o un ZIP grande no. Mientras no se cambie la subida a «directa al almacenamiento con URL firmada» (el navegador sube a Supabase sin pasar por Vercel), hay que subir los archivos grandes de uno en uno y avisar al despacho de este tope.
- **Duración de cada función:** 300 s por omisión en los planes actuales (configurable). La lectura de un escaneo con OCR tarda decenas de segundos; no se ha medido en Vercel.
- **Plan:** el plan Hobby de Vercel es solo para uso personal no comercial. Un despacho que atiende clientes necesita el plan Pro.
- **Respaldo de Supabase:** el plan gratuito no incluye respaldos; ver [45-respaldos-y-restauracion.md](45-respaldos-y-restauracion.md).

## 5. Comprobar que solo responde por HTTPS

Sustituye el dominio y ejecuta en una terminal (en Windows, `curl.exe`):

```bash
# 1) Por HTTPS responde 200 y el certificado es válido (curl falla si no lo es).
curl -sS -o /dev/null -w "%{http_code} %{ssl_verify_result}\n" https://cfdi.midespacho.mx/api/salud
#    Esperado: 200 0

# 2) Por HTTP no sirve nada: solo redirige a HTTPS.
curl -sS -o /dev/null -w "%{http_code} %{redirect_url}\n" http://cfdi.midespacho.mx/login
#    Esperado: 308 https://cfdi.midespacho.mx/login

# 3) Cabeceras de seguridad.
curl -sSI https://cfdi.midespacho.mx/login | grep -i -E "strict-transport|content-security|x-frame|x-content-type"
#    Esperado: las cuatro cabeceras

# 4) Vigencia del certificado.
echo | openssl s_client -connect cfdi.midespacho.mx:443 -servername cfdi.midespacho.mx 2>/dev/null | openssl x509 -noout -dates -issuer
```

En el navegador: abre el sitio, clic en el candado > «La conexión es segura» > certificado válido. Después abre las herramientas de desarrollo (F12) > Consola y recorre el flujo completo (entrar, subir un XML, abrir un PDF, revisar, resumen, exportar): **no debe aparecer ningún mensaje «Refused to … because it violates the following Content Security Policy directive»**. Si aparece, anota la directiva y el origen bloqueado y ajusta `politicaDeContenido()` en `next.config.ts`.

El monitoreo repite las comprobaciones 1 y 2 cada cinco minutos.

## 6. Qué no se pudo verificar al escribir esto

No hay credenciales de Supabase ni cuenta de Vercel en la máquina donde se preparó, y no se permitió compilar ni levantar el servidor. Por eso:

- **No se ha visto la aplicación funcionando con la CSP.** La política se escribió leyendo el código (llamadas a Supabase desde el navegador, fuentes de `next/font` servidas por el propio sitio, archivos que se abren en pestaña nueva con URL firmada). Falta la prueba de la sección 5 en el navegador, sobre todo: inicio de sesión y verificación en dos pasos, subida de archivos y vista de PDF e imágenes.
- **No se ha probado `/api/salud` contra una base real.** Supone que consultar `cat_uso_cfdi` con la clave pública y sin sesión devuelve cero filas sin error; si la base devolviera error de permisos, el endpoint diría `503` con la base sana.
- **No se ha compilado con `outputFileTracingIncludes`.** Falta confirmar en un despliegue real que la validación XSD y el OCR encuentran sus archivos dentro de la función de Vercel, y el tiempo y la memoria que usan ahí.
- **HSTS, la redirección 308 y el certificado** dependen de Vercel y del dominio: se comprueban con la sección 5 el día del despliegue.
