# Pendientes al 2 de diciembre de 2026

Estado de la rama `pendientes-y-diseno` (sale de `avance-tareas`). Complementa a [14-lista-completa-de-tareas.md](14-lista-completa-de-tareas.md), que aún no se ha actualizado.

**Importante:** "construida" aquí significa código escrito y pruebas automáticas pasando. **Ninguna tarea de esta rama se ha probado en pantalla ni contra Supabase real**, así que ninguna está "Lista" según el criterio del documento 14.

## 1. Resumen

De las 42 tareas pendientes del documento 14, 5 se descartaron por decisión del dueño (K1 a K4 y L6: no se usará IA). Quedan 37.

| Estado | Tareas |
|---|---|
| Construidas, sin probar en pantalla (30) | C9, D5, E1, E2, E3, E8, E9, F1, F3, G2, G3, G8, H1, I1, I2, I3, J1, J2, L1, L2, L3, L4, L5, L7, M1, M2, M4, M6, N1, N3 |
| En construcción al escribir esto (5) | E4, E5, E6, E7, M3 (lectura de PDF, OCR y confianza por campo) |
| Sin empezar (2) | N2 (manual de usuario con capturas), M5 (prueba de punta a punta con tres clientes) |

Diseño: la base está hecha (componentes, menú, vistas previas, asistente por pasos) y cinco pantallas rediseñadas. Bandeja, revisión y resumen estaban en rediseño al escribir esto. El resto está en la sección 5.

## 2. Lo primero: ejecutar los scripts SQL y probar en pantalla

La app de esta rama **no funciona contra una base que solo tenga los scripts hasta el 26** (por ejemplo, ya consulta `factura.tipo_cambio`).

1. Ejecutar en el editor SQL de Supabase, en orden numérico, los scripts del **27 al 43**. De preferencia primero en un proyecto de pruebas.
2. Dependencias a respetar:
   - El 35 necesita el 34.
   - El 42 necesita el 41 y redefine una función suya: si se repite el 41, repetir el 42.
   - El 39 redefine funciones del 22 y del 24: si se repiten esos, repetir el 39.
   - El 38 va sin `begin`/`commit` a propósito.
3. Scripts que cambian quién ve qué (probar con cuidado):
   - **33:** contador y auxiliar solo ven los clientes asignados. Al ejecutarlo se asignan todos los clientes actuales a todos, para que nadie pierda acceso. Después, un cliente creado por el administrador no queda asignado a nadie.
   - **34:** verificación en dos pasos. Activar antes TOTP en Supabase (Authentication → Multi-Factor); si se marca "Exigir" sin eso, la persona queda atrapada en `/verificacion`.
   - **35:** portal del rol cliente.
4. Por cada cliente con historial, pulsar "Completar datos desde los XML" en su ficha (rellena tipo de cambio y complementos de pago). Hasta hacerlo, las PPD antiguas salen como "sin complemento".
5. Como administrador, importar la lista 69-B en `/configuracion`.
6. Probar en pantalla cada tarea de la sección 1 con su criterio de aceptación y marcarla en el documento 14.

## 3. Decisiones que debe tomar el equipo

| Tema | Qué hay que decidir |
|---|---|
| Listados lentos (M4) | Con 100 mil facturas, 6 de 18 consultas tardan de 5 a 26 s en la medición local (límite: 2 s). La causa son las políticas RLS evaluadas fila por fila. Hay una propuesta en `pruebas/rendimiento/propuesta-rls-rapida.sql` que las baja a menos de 0.4 s, **sin aplicar**: falta comprobar que contador, auxiliar y cliente vean exactamente lo mismo. Ver [48-carga-listados.md](48-carga-listados.md). |
| Inicio de la retención (L5) | Se cuenta desde el 30 de abril del año siguiente a la emisión, más cinco años. Es un supuesto; lo valida el contador. |
| Criterio de "faltante" (I1) | Por defecto: PDF sin su XML, CFDI relacionado sin su original, y PPD sin complemento. Se cambia en `src/lib/faltantes.ts`. |
| Aviso de privacidad (L4) | El texto es un borrador; necesita revisión legal. Llenar las variables `AVISO_*`. |
| Cuentas de portal al eliminar un cliente (D5) | Hoy se borran con el cliente y sus registros de bitácora quedan sin autor. Alternativa: impedir eliminar si hay cuenta activa. |
| PDF reemplazado por su XML (E8) | Queda en estado "clasificado" porque no existe un estado "vinculado". |
| PDF con archivos incrustados (G3) | Se rechazan como sospechosos, incluidos los PDF/A-3 que traen el XML dentro. Relajar si los proveedores los usan. |
| Servicio de correo (J2) | Elegir Postmark, SendGrid o Mailgun (Resend no sirve) y el dominio. Ver [42-correo-entrante.md](42-correo-entrante.md). |

## 4. Defectos y huecos conocidos

- **Bandeja con más de 1,000 pendientes:** `getFacturasPorRevisar` pide todas de una vez; con el tope habitual de 1,000 filas de Supabase, ordenaría y contaría solo esas. Sin confirmar contra la base real.
- **Subida directa al almacenamiento:** un usuario con sesión aún puede subir por la API de Supabase sin pasar por el revisor de malware. Cerrarlo exige cambiar la política de almacenamiento.
- **Límite de Vercel (~4.5 MB por petición):** las subidas ya pasan por el servidor; un PDF o un correo más pesado no entra.
- **Acción de correo expuesta:** `guardarAdjuntoDeCorreo` vive en un archivo `"use server"` protegida solo por el secreto del webhook. Conviene moverla a un módulo interno.
- **Lote de 500 XML:** la app valida uno por uno (200 s de los 300 permitidos); validando el lote junto serían unos 7 s.
- **Reparto en la bandeja de entrada:** un contador puede subir una factura de un cliente que no atiende; se guarda, pero él no la ve.
- **Aceptación del aviso:** los clientes ya existentes quedan sin aceptación registrada y no hay pantalla para capturarla; la base no la exige, solo el formulario.
- **Aviso al cliente sin destinatario:** `clientes` no guarda correo ni teléfono.
- **Listados sin equivalente en pesos:** la búsqueda por UUID y la lista de archivos de la ficha no lo muestran.
- **Bitácora:** no registran reconsultar al SAT, reintentar lectura, editar cliente, generar enlace, ni cambios en categorías, claves, reglas y usuarios.
- **XML antiguos:** uno con una clave retirada del catálogo del SAT se rechaza; se arregla con `node scripts/descargar-xsd.mjs`. En emergencia, `VALIDAR_XSD=no`.

## 5. Diseño pendiente

Guía: [20-guia-de-diseno.md](20-guia-de-diseno.md) (trae qué hacer en cada pantalla). Galería de componentes: ruta `/guia-diseno`.

- **Hecho:** tokens, componentes de `src/components/ui/`, menú por rol, y las pantallas `/entrada`, `/categorias`, `/reglas`, `/claves`, `/bitacora`.
- **En curso al escribir esto:** `/bandeja`, `/revision/[facturaId]`, `/resumen`.
- **Falta:**
  - Tablero, lista de clientes, ficha del cliente, faltantes, datos del cliente, periodos, clientes eliminados.
  - Detalle del archivo (cuando termine el trabajo de OCR).
  - Login, verificación en dos pasos, usuarios (asignación y rechazados), configuración, ARCO, privacidad, enlace del cliente y portal.
- **Por comprobar en navegador:** nada del diseño se ha visto en pantalla. En especial: la vista previa de PDF incrustado desde Supabase, el menú del rol cliente y la política de contenido (CSP) nueva de `next.config.ts`.

## 6. Lo que solo se puede cerrar con el sistema real

- **G2:** alta y reto del segundo factor con una cuenta real.
- **L1:** despliegue en Vercel, certificado y redirección a HTTPS. Subir `esquemas/cfdi/` al repositorio para que la validación funcione ahí.
- **L2:** crear los secretos, correr el primer respaldo y un simulacro de restauración cronometrado (< 4 h). Ver [45-respaldos-y-restauracion.md](45-respaldos-y-restauracion.md).
- **L3:** un mes de mediciones para demostrar 99.5 %.
- **M1:** los 68 XML de referencia son sintéticos; el requisito pide XML reales.
- **M2 y M4:** repetir las mediciones en Vercel y Supabase.
- **M3:** medir la precisión del OCR con escaneos reales etiquetados a mano.
- **M5:** un mes de tres clientes comparado contra una captura manual. La hace el equipo.
- **N1:** que una persona siga el manual en una máquina nueva.
- **N2:** manual de usuario con capturas, cuando el diseño esté terminado.
- **N3:** ensayar el guion de [49-guion-demostracion.md](49-guion-demostracion.md).
- **J1:** medir que el envío completo por el enlace tarde menos de un minuto.

## 7. Variables de entorno

Obligatorias: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.

Opcionales (todas en `.env.example`): `AVISO_*` (datos del despacho en el aviso de privacidad), `CORREO_ENTRANTE_*` (correo), `CLAMAV_*` (antivirus), `SAT_URL_CONSULTA`, `SAT_URL_LISTA_69B`, `VALIDAR_XSD`, `CFDI_XSD_DIR`, `OCR_MODO_PAGINA`.
