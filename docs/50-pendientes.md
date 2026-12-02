# Pendientes al 2 de diciembre de 2026

Estado de la rama `pendientes-y-diseno` (sale de `avance-tareas`). Complementa a [14-lista-completa-de-tareas.md](14-lista-completa-de-tareas.md).

**Importante:** todo lo de esta rama está construido y con pruebas automáticas, pero **nada se ha abierto en un navegador ni se ha ejecutado contra Supabase real**. Según el documento 14, eso es "Por probar", no "Listo".

## 1. Resumen

De las 42 tareas pendientes del documento 14, 5 se descartaron por decisión del dueño (K1 a K4 y L6: no se usará IA). Quedan 37.

| Estado | Tareas |
|---|---|
| Por probar (36) | C9, D5, E1 a E9, F1, F3, G2, G3, G8, H1, I1 a I3, J1, J2, L1 a L5, L7, M1 a M4, M6, N1 a N3 |
| Pendiente (1) | M5: prueba de punta a punta con tres clientes y un mes, contra una captura manual. La hace el equipo. |

Diseño: todas las pantallas están rediseñadas sobre la base nueva (`src/components/ui/`, guía en [20-guia-de-diseno.md](20-guia-de-diseno.md), galería en la ruta `/guia-diseno`).

Verificación al cierre: `tsc` 0 errores, `eslint` limpio, 497 pruebas pasan y 0 fallan (7 omitidas: OCR lento y una que necesita un archivo externo), `npm run build` compila las 36 rutas, y la revisión de claves en el paquete del navegador (G4) pasa.

## 2. Lo primero: ejecutar los scripts SQL y probar en pantalla

La app de esta rama **no funciona contra una base que solo tenga los scripts hasta el 26** (por ejemplo, ya consulta `factura.tipo_cambio`).

1. Ejecutar en el editor SQL de Supabase, en orden numérico, los scripts del **27 al 43**. De preferencia primero en un proyecto de pruebas.
2. Dependencias a respetar:
   - El 35 necesita el 34.
   - El 42 necesita el 41 y redefine una función suya: si se repite el 41, repetir el 42.
   - El 39 redefine funciones del 22 y del 24: si se repiten esos, repetir el 39.
   - El 31 redefine `guardar_factura` (del 18).
   - El 38 va sin `begin`/`commit` a propósito.
3. Scripts que cambian quién ve qué (probar con cuidado):
   - **33:** contador y auxiliar solo ven los clientes asignados. Al ejecutarlo se asignan todos los clientes actuales a todos, para que nadie pierda acceso. Después, un cliente creado por el administrador no queda asignado a nadie.
   - **34:** verificación en dos pasos. Activar antes TOTP en Supabase (Authentication → Multi-Factor); si se marca "Exigir" sin eso, la persona queda atrapada en `/verificacion`.
   - **35:** portal del rol cliente.
4. Por cada cliente con historial, pulsar "Completar datos desde los XML" en su ficha (rellena tipo de cambio y complementos de pago). Hasta hacerlo, las PPD antiguas salen como "sin complemento".
5. Como administrador, importar la lista 69-B en `/configuracion`.
6. Probar en pantalla cada tarea con su criterio de aceptación y marcarla en el documento 14. Empezar por:
   - los PDF que hoy sí se leen bien (el lector de PDF se reescribió sin tener uno real del diseño anterior);
   - la vista previa del archivo original (PDF incrustado desde Supabase) y la política de contenido (CSP) nueva de `next.config.ts`;
   - el menú de cada rol, en especial el del rol cliente.
7. Tomar las 46 capturas que pide el manual de usuario ([08-manual-usuario.md](08-manual-usuario.md)) y cotejar sus textos con las pantallas.

## 3. Decisiones que debe tomar el equipo

| Tema | Qué hay que decidir |
|---|---|
| Listados lentos (M4) | Con 100 mil facturas, 6 de 18 consultas tardan de 5 a 26 s en la medición local (límite: 2 s). La causa son las políticas RLS evaluadas fila por fila. Hay una propuesta en `pruebas/rendimiento/propuesta-rls-rapida.sql` que las baja a menos de 0.4 s, **sin aplicar**: falta comprobar que contador, auxiliar y cliente vean exactamente lo mismo. Ver [48-carga-listados.md](48-carga-listados.md). |
| Precisión del OCR (M3) | En el conjunto sintético: UUID 72 %, RFC 83 %, total 90 % (el requisito es 95 %). Por eso toda factura leída por OCR queda "por confirmar". Falta medir con al menos 100 escaneos reales etiquetados (`pruebas/precision/LEEME.md`). |
| Inicio de la retención (L5) | Se cuenta desde el 30 de abril del año siguiente a la emisión, más cinco años. Es un supuesto; lo valida el contador. |
| Criterio de "faltante" (I1) | Por defecto: PDF sin su XML, CFDI relacionado sin su original, y PPD sin complemento. Se cambia en `src/lib/faltantes.ts`. |
| Aviso de privacidad (L4) | El texto es un borrador; necesita revisión legal. Llenar las variables `AVISO_*`. |
| Cuentas de portal al eliminar un cliente (D5) | Hoy se borran con el cliente y sus registros de bitácora quedan sin autor. Alternativa: impedir eliminar si hay cuenta activa. |
| PDF reemplazado por su XML (E8) | Queda en estado "clasificado" porque no existe un estado "vinculado". |
| PDF con archivos incrustados (G3) | Se rechazan como sospechosos, incluidos los PDF/A-3 que traen el XML dentro. Relajar si los proveedores los usan. |
| Servicio de correo (J2) | Elegir Postmark, SendGrid o Mailgun (Resend no sirve) y el dominio. Ver [42-correo-entrante.md](42-correo-entrante.md). |
| Diseño | Consulta al SAT antes de cerrar: ¿obligatoria u opcional (como quedó)? · ¿Miniatura de factura en cada fila de la bandeja? · ¿Las cinco pestañas de la ficha del cliente? · ¿Alta de cliente detrás del botón "Agregar cliente"? · ¿Nombre del despacho en el enlace del cliente? · Validar la descripción de cada rol en el alta de usuario. |

## 4. Defectos y huecos conocidos

**Caminos que faltan en pantalla**
- No hay forma de cambiar la contraseña ni el rol de un usuario, aunque el inicio de sesión dice "pide al administrador una contraseña nueva". **Es el más serio.**
- Los archivos "sin cliente" de la bandeja de entrada no tienen botón para asignarlos ni quitarlos.
- No se puede borrar una categoría, ni editar o borrar las propias de un cliente.
- La bitácora no tiene buscador ni filtros.
- Los clientes ya existentes quedan sin aceptación del aviso de privacidad y no hay pantalla para capturarla; la base no la exige, solo el formulario.
- El aviso al cliente sale sin destinatario: `clientes` no guarda correo ni teléfono.

**Seguridad y límites**
- Subida directa al almacenamiento: un usuario con sesión aún puede subir por la API de Supabase sin pasar por el revisor de malware. Cerrarlo exige cambiar la política de almacenamiento.
- `guardarAdjuntoDeCorreo` vive en un archivo `"use server"` protegida solo por el secreto del webhook. Conviene moverla a un módulo interno.
- Límite de Vercel (~4.5 MB por petición): las subidas ya pasan por el servidor; un PDF o un correo más pesado no entra.
- Reparto en la bandeja de entrada: un contador puede subir una factura de un cliente que no atiende; se guarda, pero él no la ve.

**Rendimiento**
- Bandeja con más de 1,000 pendientes: `getFacturasPorRevisar` pide todas de una vez; con el tope habitual de 1,000 filas de Supabase, ordenaría y contaría solo esas. Sin confirmar contra la base real.
- Lote de 500 XML: la app valida uno por uno (200 s de los 300 permitidos); validando el lote junto serían unos 7 s.
- Un PDF escaneado que llega por correo pasa por OCR dentro del webhook (hasta unos 30 s).

**Lectura**
- OCR: no cubre fotos giradas 90° o 180° ni corrección de perspectiva.
- XML antiguos: uno con una clave retirada del catálogo del SAT se rechaza; se arregla con `node scripts/descargar-xsd.mjs`. En emergencia, `VALIDAR_XSD=no`.
- El tipo de cambio sale del CFDI o de la captura manual, no de Banxico.

**Textos**
- Nombres distintos para lo mismo: "Excluida" / "Fuera del resumen" / "Rechazada"; "Clasificado" (archivo) / "Aprobada" (factura); "Seleccionar archivos" / "Elegir archivos"; el menú dice "Resúmenes por periodo" y la pantalla "Resumen del periodo"; "PPD sin complemento" / "PPD sin complemento de pago"; "Fecha de certificación" / "Fecha de timbrado".
- Mensajes que mencionan archivos internos ("falta ejecutar supabase/37-…", nombres de variables de entorno en la sección de correo). Se dejaron a propósito mientras se instalan los scripts; **suavizarlos antes de que lo usen los contadores**.
- La bitácora muestra datos sin formato cuando no reconoce un registro, y su columna dice "Corrigió o rechazó" también para una confirmación de lectura.
- La columna "Por revisar" de periodos suma por revisar y por confirmar sin decirlo.
- La bitácora no registra: reconsultar al SAT, reintentar lectura, editar cliente, generar enlace, ni cambios en categorías, claves, reglas y usuarios.
- El tablero no muestra las alertas de anomalías y lista 69-B.
- La búsqueda por UUID no muestra el equivalente en pesos.

## 5. Lo que solo se puede cerrar con el sistema real

- **G2:** alta y reto del segundo factor con una cuenta real.
- **L1:** despliegue en Vercel, certificado y redirección a HTTPS; comprobar que los esquemas XSD, el OCR y `@napi-rs/canvas` funcionen ahí. Ver [44-despliegue-https.md](44-despliegue-https.md).
- **L2:** crear los secretos, correr el primer respaldo y un simulacro de restauración cronometrado (< 4 h). Ver [45-respaldos-y-restauracion.md](45-respaldos-y-restauracion.md).
- **L3:** un mes de mediciones para demostrar 99.5 %. Ver [46-disponibilidad-y-monitoreo.md](46-disponibilidad-y-monitoreo.md).
- **M1:** los 68 XML de referencia son sintéticos; el requisito pide XML reales.
- **M2 y M4:** repetir las mediciones en Vercel y Supabase.
- **M3:** medir la precisión del OCR con escaneos reales.
- **M5:** la prueba con tres clientes.
- **N1:** que una persona siga [07-manual-instalacion.md](07-manual-instalacion.md) en una máquina nueva.
- **N2:** tomar las capturas del manual de usuario.
- **N3:** ensayar el guion de [49-guion-demostracion.md](49-guion-demostracion.md).
- **J1:** medir que el envío completo por el enlace tarde menos de un minuto.

## 6. Variables de entorno

Obligatorias: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.

Opcionales (todas en `.env.example`): `AVISO_*` (datos del despacho en el aviso de privacidad), `CORREO_ENTRANTE_*` (correo), `CLAMAV_*` (antivirus), `SAT_URL_CONSULTA`, `SAT_URL_LISTA_69B`, `VALIDAR_XSD`, `CFDI_XSD_DIR`, `OCR_MODO_PAGINA`.
