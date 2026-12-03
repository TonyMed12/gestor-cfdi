# Tareas pendientes para completar los requisitos (prompt de trabajo)

Corte: 2 de diciembre de 2026. Este documento se puede entregar tal cual a una persona o a otra IA. Cada tarea trae el requisito que cubre, qué hacer, en qué archivos, cómo se sabe que quedó y qué probar. Después se verifica con el protocolo de la sección 9.

Fuentes: el documento de requisitos original (RF-01 a RF-50, RNF-01 a RNF-25, RN-01 a RN-08), [estado-de-requisitos.pdf](estado-de-requisitos.pdf), [lista-completa-pendientes.pdf](lista-completa-pendientes.pdf), [14-lista-completa-de-tareas.md](14-lista-completa-de-tareas.md) y [50-pendientes.md](50-pendientes.md).

---

## 0. Instrucciones para quien las haga

Eres un desarrollador que continúa un proyecto existente. Lee primero este documento completo y luego trabaja tarea por tarea.

**El proyecto.** Lector y clasificador de facturas (CFDI) para despachos contables en México. Recibe XML, PDF, fotos y ZIP; lee, valida contra el SAT y clasifica; el contador aprueba; el sistema resume por cliente y periodo, exporta y cierra. La regla central: **el sistema propone, el contador decide** (RN-05). Un XML es la fuente de verdad (RN-04).

**Tecnología.** Next.js 16 (App Router), React 19, TypeScript, Tailwind 4, Supabase (Postgres con RLS, Auth, Storage). Acciones de servidor en archivos `"use server"`. Pruebas con `node --test`.

**Reglas de trabajo (obligatorias).**
1. Trabaja sobre `main` actualizado, en una rama por bloque (`tareas/<bloque>`). No hagas `push` a `main` ni reescribas el historial.
2. **No agregues coautoría** (`Co-Authored-By`) en ningún commit ni en ninguna descripción de PR.
3. Un commit por tarea, con el mensaje `T<n>. <qué se hizo>`.
4. Los cambios de base de datos van en scripts nuevos y numerados desde el **44** en `supabase/`. No edites los scripts 01 a 43 (ya están ejecutados). Cada script debe poder correrse dos veces sin error (`if not exists`, `create or replace`) y llevar su prueba en `pruebas/` (hay ejemplos con PGlite en `pruebas/*-sql.test.mjs`).
5. Todo permiso se comprueba en el servidor y en RLS; el menú solo oculta enlaces.
6. Textos de pantalla en español de México, sin jerga técnica (nada de «ejecuta supabase/37», nombres de variables de entorno ni códigos de error).
7. Antes de cada commit: `npx tsc --noEmit`, `npx eslint src pruebas` y `npm test` deben salir sin errores. Hoy: 489 pruebas pasan, 0 fallan, 7 omitidas.
8. Si una tarea no se puede hacer como está escrita, dilo y propón la alternativa; no inventes datos ni simules que funciona.

**Decisiones vigentes del dueño.**
- Proyecto escolar, no público: **no hay aviso de privacidad ni solicitudes ARCO** (RNF-12). Ya se quitaron; no los vuelvas a agregar.
- **La IA está pospuesta, no descartada**: se integra al final, en la Fase 2 (sección 7). No empieces la Fase 2 sin pedirlo.
- Las pruebas con cantidades enormes de facturas quedan en segundo plano.

---

## 1. Orden de trabajo

| Orden | Bloque | Tareas |
|---|---|---|
| 1 | Probar el flujo en pantalla | T1 |
| 2 | Lo que falta para que funcione | T3, T4, T5, T6, T7, T8, T9 |
| 3 | Calidad y claridad | T10 a T14 |
| 4 | Lo de «si hay tiempo» | T15 a T20 |
| 5 | Brechas contra el documento de requisitos | T21, T22, T23, T24, T25 |
| 6 | Ensayo y cierre | T2 |
| 7 | Operación y medición con el sistema real (otra persona) | O1 a O7 |
| 8 | Integración de IA (solo si se pide) | IA1 a IA8 |

Las tareas de un bloque pueden hacerse en paralelo si no tocan los mismos archivos; las que comparten archivos lo dicen.

---

## 2. Bloque 1. Probar el flujo en pantalla

### T1. Recorrer el flujo completo y anotar fallos
**Requisitos:** todos (nada se ha probado aún en pantalla contra Supabase real).
**Qué hacer.** Con `npm run dev` y las variables de `.env.local` apuntando al Supabase donde ya están ejecutados los scripts 27 a 43:
1. Iniciar sesión como administrador; crear un contador, un auxiliar y un cliente de prueba.
2. Dar de alta un cliente con el RFC `CEJ190312AB1` y subir los XML de `pruebas/conjunto-resumen/xml/` (ver su `LEEME.md`).
3. Probar: duplicado, XML de RFC ajeno (queda en «Sin cliente»), un PDF con texto, una foto, un ZIP.
4. Revisar la bandeja, aprobar, corregir (con historial) y rechazar.
5. Ver el resumen del periodo, exportar a Excel, CSV y PDF, y cerrar el periodo; intentar cambiar una factura cerrada.
6. Probar el enlace del cliente (cinco contraseñas mal = bloqueo de 15 minutos), el portal del rol cliente y la verificación en dos pasos.
7. Entrar como auxiliar y confirmar que no ve la bitácora, la configuración ni los clientes que no tiene asignados.
**Entregable.** Un archivo `docs/54-resultado-recorrido.md` con una tabla: paso, resultado (bien / falla / confunde), pantalla y qué pasó. Cada falla se convierte en una tarea nueva con la misma plantilla.
**Aceptación.** Todos los pasos probados y anotados.

---

## 3. Bloque 2. Lo que falta para que funcione

### T3. Usuarios: restablecer contraseña y cambiar rol
**Requisitos:** RF-45, RF-46. **Archivos:** `src/app/usuarios/acciones.ts`, `src/app/usuarios/page.tsx`, `src/app/usuarios/AccesoUsuario.tsx`, `src/lib/bitacora.ts`, `src/lib/bitacora-texto.ts`.
**Problema.** El inicio de sesión dice «pide al administrador una contraseña nueva» y no hay forma de hacerlo; tampoco se puede cambiar el rol.
**Qué hacer.**
1. Agregar `restablecerContrasena(id)` y `cambiarRolUsuario(id, rol)` en `acciones.ts`, junto a `crearUsuario` y `cambiarEstadoUsuario`. Solo el administrador (reusa la comprobación de las funciones vecinas). La contraseña se cambia con la clave de servicio (`supabaseAdmin().auth.admin.updateUserById`); genera una temporal, muéstrala una sola vez en pantalla y no la guardes ni la registres.
2. Reglas: el administrador no puede quitarse a sí mismo el rol, ni dejar el despacho sin administrador; no se cambia a un usuario de otro despacho. Al cambiar de rol a `cliente` o desde `cliente`, explicar lo que pierde (clientes asignados / portal).
3. Registrar ambas acciones en la bitácora (agrega los valores a `AccionBitacora` y su texto en `bitacora-texto.ts`; si la columna `accion` tiene restricción en la base, crea el script 44 que la amplíe).
4. En la lista de usuarios, un menú por fila: «Restablecer contraseña» y «Cambiar rol», con confirmación.
**Aceptación.** El administrador restablece la contraseña de un contador y este entra con la temporal; cambia el rol de un auxiliar a contador y su menú cambia; un contador no puede llamar a ninguna de las dos acciones (probar el rechazo). Ambas quedan en la bitácora.
**Pruebas.** Agregar las dos acciones a la clasificación de `pruebas/permisos-auxiliar.test.mjs` (solo `administrador`).

### T2. Ensayar la demostración
**Archivos:** [49-guion-demostracion.md](49-guion-demostracion.md). Se hace al final, con todo lo demás integrado y T14 ya aplicada. Seguir el guion completo con cronómetro (20 minutos más 5 de preguntas), con los tres roles y la carpeta `DEMO` lista. Anotar en `docs/54` los tiempos por sección, lo que falló y el plan B usado. **Aceptación.** El ensayo termina en el tiempo previsto sin errores en pantalla.

### T4. Archivos «sin cliente»: asignar o descartar
**Requisitos:** RF-02, RF-07, RN-03. **Archivos:** `src/app/entrada/page.tsx`, `src/lib/datos.ts` (`getArchivosSinCliente`), `src/app/clientes/[clienteId]/acciones.ts` (cómo se procesa un archivo de un cliente).
**Qué hacer.**
1. En la bandeja de entrada, en cada archivo sin cliente, dos botones: **Asignar a un cliente** (lista de los clientes que la persona puede ver) y **Descartar** (con confirmación y motivo).
2. Crear `src/app/entrada/acciones.ts` con ambas acciones. Asignar mueve el archivo al cliente elegido y lo vuelve a procesar con el mismo camino que «reintentar lectura»; si el RFC del documento no corresponde al cliente, se aplica RN-03 y se muestra el motivo en vez de forzarlo. Descartar no borra el archivo: lo marca como descartado y lo deja consultable.
3. Solo administrador y contador; el auxiliar ve la lista sin botones. Registrar ambas acciones en la bitácora.
**Aceptación.** Un XML de un RFC que no era cliente queda en «Sin cliente»; se da de alta ese cliente, se asigna el archivo y aparece leído en su repositorio. Un archivo descartado deja de aparecer en la lista pero se puede consultar.

### T5. Interruptor de confianza en Configuración (confirmación automática)
**Requisitos:** RF-15, RNF-05, RN-05, RN-06 y la pregunta abierta de la sección 4 del documento de requisitos. **Archivos:** `src/lib/leer-documento.ts` (líneas 23 a 45: aquí se decide `porConfirmar`), `src/lib/confianza.ts`, `src/app/configuracion/` (`page.tsx`, `acciones.ts`, un `FormConfianza.tsx` nuevo, a imitación de `FormLimiteEfectivo.tsx`), `src/lib/configuracion-datos.ts`, `src/app/clientes/[clienteId]/acciones.ts` (`guardarFacturaDePdf`), `src/app/clientes/[clienteId]/archivos/[archivoId]/LecturaDocumento.tsx`.
**Qué debe hacer.**
- Un interruptor en `/configuracion` (solo administrador) con un umbral, por omisión **90 %**.
- **Encendido:** cuando todos los campos clave de una lectura de PDF o foto (UUID, RFC emisor, RFC receptor, fecha, total) tienen confianza igual o mayor al umbral, no hay campos pendientes y la calidad de imagen es aceptable, la lectura **se confirma sola** y la factura pasa a «Por revisar». Si algún campo queda por debajo, se queda en «Por confirmar» con el motivo.
- **Apagado (valor por omisión, el comportamiento de hoy):** todo lo que no sea XML va a «Por confirmar».
- En ambos casos se **muestra el porcentaje de confianza** (el menor de los campos clave) en la lista de archivos, en la ficha de lectura y en la bandeja.
- «Confirmar» es confirmar **la lectura**. La aprobación de la clasificación sigue siendo del contador (RN-05); no la automatices.
**Qué hacer.**
1. Script 44: agrega a `configuracion_despacho` las columnas `confirmar_auto boolean not null default false` y `umbral_confianza integer not null default 90 check (umbral_confianza between 50 and 100)`; agrega a la tabla donde se guarda la lectura (`lectura_documento`, ver `src/lib/lectura-guardada.ts`) las columnas `confirmada_automaticamente boolean not null default false` y `confianza_minima integer`. Solo el administrador cambia la configuración (RLS, como el límite de efectivo).
2. En `leer-documento.ts`, hoy hay `if (origen === "ocr") porConfirmar = motivoPorConfirmar();`. Pasar la política `{ auto, umbral }` como parámetro y, con `auto` encendido, evaluar por confianza en lugar de mandar todo OCR a confirmar. Con `auto` apagado, el resultado debe ser idéntico al de hoy.
3. Guardar `confirmada_automaticamente = true` y la confianza mínima cuando se confirme sola; la bitácora debe distinguir «confirmación automática» de una humana (`confirmar_lectura`, script 32).
4. Mostrar el porcentaje y la etiqueta «Confirmada automáticamente (92 %)» donde hoy aparece «Por confirmar».
5. Registrar en bitácora quién encendió o apagó el interruptor y con qué umbral (`registrarAccion(..., "configuro", ...)`, como `guardarLimiteEfectivo`).
**Aceptación.** Con el interruptor apagado, un PDF con texto y una foto quedan «Por confirmar». Encendido al 90 %, un PDF con texto (campos con etiqueta, confianza 99) entra confirmado y una foto con un campo al 80 % se queda «Por confirmar» con el motivo. Cambiar el umbral a 100 deja todo en «Por confirmar». Con el XML no cambia nada.
**Pruebas.** Extender `pruebas/confianza.test.mjs` con la política (apagado, encendido, justo en el umbral, campo pendiente, imagen de mala calidad) y agregar una prueba SQL de las columnas nuevas.
**Cuidado.** Con la precisión medida del OCR (UUID 72 %, RFC 83 %, total 90 %) casi ninguna foto llegará al 90 %. Es correcto: no bajes el umbral por omisión ni cambies la medición para que «pasen».

### T6. Correo entrante para la demostración
**Requisitos:** RF-03, RNF-17. **Archivos:** `src/lib/correo.ts`, `src/app/api/correo/entrante/route.ts`, `src/app/clientes/[clienteId]/CorreoEntrante.tsx`, `.env.example`, [42-correo-entrante.md](42-correo-entrante.md).
**Qué hacer.**
1. Documentar en `.env.local` y en `docs/42` los valores de ejemplo para desarrollo: `CORREO_ENTRANTE_DOMINIO=facturas.demo.local`, `CORREO_ENTRANTE_SECRETO=` (24 caracteres o más, con el comando de `docs/42` sección 2).
2. Crear `scripts/simular-correo.mjs`: recibe `--url` (por omisión `http://localhost:3000/api/correo/entrante`), `--secreto`, `--destino` (la dirección del cliente) y una o más rutas de archivo; arma el JSON del formato genérico (`docs/42` sección 5), codifica los adjuntos en base64 y lo envía con la cabecera `X-Correo-Secreto`. Imprime el código HTTP y el cuerpo. Sin dependencias nuevas.
3. Cambiar el mensaje «Falta configurar el dominio (CORREO_ENTRANTE_DOMINIO). Pídeselo a quien administra la instalación.» por uno que entienda un contador, por ejemplo: «El correo para facturas todavía no está activado en este despacho. Avisa al administrador.» Los nombres de variables solo van en la documentación. Revisa también el mensaje del secreto ausente.
4. Agregar a `pruebas/correo.test.mjs` un caso que use el mismo cuerpo que genera el script.
**Aceptación.** Con las dos variables puestas, se genera la dirección de un cliente en su ficha, `node scripts/simular-correo.mjs --destino <dirección> pruebas/conjunto-resumen/xml/01-*.xml` responde 200 y en «Últimos correos» aparece el mensaje con el adjunto leído. Un reintento no duplica. Sin variables, la pantalla muestra el mensaje nuevo.

### T7. Cargar la lista 69-B del SAT
**Requisitos:** RF-24. **Archivos:** `src/app/configuracion/FormLista69b.tsx`, `src/app/configuracion/acciones.ts` (`descargarLista69b`, `importarLista69b`), `src/lib/lista-69b.ts`.
**Qué hacer.**
1. En `/configuracion` pulsar **Descargar de la dirección oficial** (el archivo `Listado_Completo_69-B.csv`, unos 4.5 MB, está disponible en `http://omawww.sat.gob.mx/cifras_sat/Documents/Listado_Completo_69-B.csv`). Si la descarga falla, descargarlo a mano y subirlo.
2. Con el archivo, correr también la prueba contra el oficial: `LISTA_69B_REAL="<ruta al csv>" node --test pruebas/lista-69b.test.mjs`.
3. Tomar un RFC de la lista con situación Presunto o Definitivo, crear un XML de prueba con ese emisor para un cliente y comprobar el aviso en la bandeja (`AlertasFila`) y en la revisión.
**Aceptación.** La lista queda importada con su fecha y su conteo; la factura de prueba muestra el aviso redactado como alerta para revisar, no como acusación; la prueba contra el archivo real pasa. Anotar el resultado en `docs/54`.

### T8. Correo del cliente para el aviso de faltantes
**Requisitos:** RF-49. **Archivos:** `src/app/clientes/[clienteId]/faltantes/acciones.ts` (`registrarAviso`), `src/app/clientes/[clienteId]/AjustesCliente.tsx` (componente `EditarCliente`), `src/lib/datos.ts` (tipo `Cliente`).
**Problema.** El aviso al cliente sale sin destinatario porque `clientes` no guarda correo ni teléfono.
**Qué hacer.** Script 45 (o el siguiente libre): `alter table public.clientes add column if not exists correo text, add column if not exists telefono text` con una restricción simple de formato para el correo. Campos opcionales en el alta (`src/app/clientes/NuevoClienteForm.tsx`) y en `EditarCliente`. `registrarAviso` arma el mensaje con el destinatario (enlace `mailto:` con asunto y cuerpo listos) cuando hay correo; si no lo hay, lo dice y ofrece copiar el texto.
**Aceptación.** Un cliente con correo muestra «Enviar por correo» con la dirección ya puesta; sin correo, el aviso lo indica y ofrece copiar. El cambio queda en la bitácora.

### T9. Atajos de teclado en la revisión
**Requisitos:** RNF-18. **Archivos:** `src/app/revision/[facturaId]/RevisionClient.tsx`, `src/components/ui/Ayuda.tsx`.
**Qué hacer.** En la pantalla de revisión: `A` aprobar, `R` rechazar, `C` corregir, `→` o `N` ir a la siguiente factura de la bandeja, `?` ver la lista de atajos. Reglas: no se activan mientras la persona escribe en un campo, un `select` o un cuadro de diálogo; respetan el rol (el auxiliar no tiene aprobar ni rechazar); no se disparan con `Ctrl`, `Alt` ni `Cmd`. Mostrar el atajo junto a cada botón y una ayuda breve.
**Aceptación.** Con el teclado se aprueba una factura y se pasa a la siguiente sin tocar el ratón; escribir una «a» en un campo no aprueba nada. Cronometrar una revisión: menos de 15 segundos (RNF-18).
**Pruebas.** Extraer la lógica de «qué tecla hace qué» a una función pura en `src/lib/` y probarla.

---

## 4. Bloque 3. Calidad y claridad

### T10. Unificar los nombres de lo mismo
**Archivos:** buscar con `grep -rn` en `src/`.
Dejar un solo nombre para cada cosa y aplicarlo en pantallas, exportaciones (`src/lib/exportar-*.ts`, `src/lib/pdf-resumen.ts`), bitácora y manual:

| Hoy | Dejar |
|---|---|
| «Excluida», «Fuera del resumen», «Rechazada» | «Excluida del resumen» para lo que no cuenta; «Rechazada» solo para lo que el contador rechazó |
| «Clasificado» (archivo) y «Aprobada» (factura) | «Aprobada» |
| «Seleccionar archivos» y «Elegir archivos» | «Elegir archivos» |
| «Resúmenes por periodo» (menú) y «Resumen del periodo» (pantalla) | «Resumen del periodo» |
| «PPD sin complemento» y «PPD sin complemento de pago» | «PPD sin complemento de pago» |
| «Fecha de certificación» y «Fecha de timbrado» | «Fecha de timbrado» |
Además, la columna «Por revisar» de periodos suma por revisar y por confirmar sin decirlo: separarlas o rotularla «Por revisar o confirmar». La columna de la bitácora «Corrigió o rechazó» no debe aparecer en una confirmación de lectura.
**Aceptación.** `grep` de cada nombre viejo sin resultados en `src/` ni en `docs/08`. Las pruebas que comparan textos se actualizan.

### T11. Suavizar los mensajes técnicos
**Qué hacer.** Buscar en `src/` textos que mencionen `supabase/`, `.env`, `CORREO_ENTRANTE_`, `AVISO_`, `CLAMAV_`, nombres de tablas o de funciones y que los vea un contador. Reemplazarlos por una frase que diga qué pasó y a quién avisar; dejar el detalle técnico solo en `docs/`. Mensajes de error de la base (códigos como `PC001`, `BT001`) se traducen a una frase.
**Aceptación.** `grep -rnE "supabase/[0-9]|CORREO_ENTRANTE|CLAMAV_|\.env" src` no devuelve textos de pantalla.

### T12. Dependencias vulnerables
**Archivos:** `package.json`, `package-lock.json`. `npm audit` reporta 1 crítica (`cross-spawn`, transitiva, afecta Windows) y 8 moderadas, entre ellas `fast-xml-parser` (ReDoS en `XMLValidator`), que se usa directamente al leer CFDI.
**Qué hacer.** `npm audit`; actualizar `fast-xml-parser` a la versión corregida y, si el arreglo de lo transitivo no rompe nada, `npm audit fix` (no `--force`). Volver a correr `tsc`, `eslint`, `npm test` (incluyendo `pruebas/conjunto-referencia.test.mjs`) y `npm run build`.
**Aceptación.** `npm audit` sin críticas ni altas; si algo moderado no se puede corregir, queda anotado con el motivo. Todo lo demás sigue en verde.

### T13. Comprobar la búsqueda por folio fiscal
**Requisitos:** RF-08, RNF-03. **Archivos:** `src/lib/busqueda.ts`, `src/components/BuscadorUuid.tsx`, `src/lib/datos.ts` (`buscarFacturasPorUuid`).
**Qué hacer.** En la bandeja y en la ficha del cliente: UUID completo (36 caracteres), parcial (6 o más), en minúsculas, con espacios y con guiones de menos; que lleve a la revisión o al detalle; que muestre el equivalente en pesos en otra moneda (`equivalenteEnPesos`); que el resultado indique el estado (por revisar, aprobada, cancelada). La búsqueda debe cubrir cualquier estado, no solo las pendientes.
**Aceptación.** Los casos anteriores encuentran la factura en menos de 2 segundos con los datos de prueba; un UUID inexistente muestra el mensaje de «sin resultados».

### T14. Actualizar guion y manuales
**Archivos:** `docs/49-guion-demostracion.md`, `docs/07-manual-instalacion.md`, `docs/08-manual-usuario.md`, `docs/14-lista-completa-de-tareas.md`, `docs/20-guia-de-diseno.md`, `docs/50-pendientes.md`, `docs/39-retencion-y-eliminacion-de-datos.md`.
**Qué hacer.** Quitar todo lo de aviso de privacidad y ARCO (la página `/privacidad`, `/arco`, las variables `AVISO_*`, el paso del alta de cliente). Agregar al guion el interruptor de confianza, el correo simulado (T6) y la carga de la lista 69-B. En `docs/14`, marcar K1 a K4 y L6 como «pospuestas» (no «descartadas») y añadir el aviso de privacidad como «omitido por decisión del dueño».
**Aceptación.** `grep -rniE "aviso de privacidad|ARCO|AVISO_" docs` solo aparece donde se explica que se omitió.

---

## 5. Bloque 4. Lo de «si hay tiempo»

### T15. Bitácora: buscador, filtros y acciones que faltan
**Requisitos:** RF-47, RNF-22. **Archivos:** `src/app/bitacora/page.tsx`, `src/lib/bitacora.ts`, `src/lib/bitacora-texto.ts`, `src/lib/exportar-bitacora.ts`, y los archivos de acciones del paso 2.
**Qué hacer.**
1. Filtros por URL (`searchParams`, igual que la bandeja con `src/lib/filtros.ts`): persona, acción, cliente, rango de fechas y texto libre sobre el detalle. Paginación de 10 en 10 (`src/lib/paginacion.ts`). La exportación respeta los filtros.
2. Registrar las acciones que hoy no dejan rastro: reconsultar al SAT, reintentar lectura, editar cliente, generar enlace, y crear o cambiar categorías, claves, reglas y usuarios. Para cada una: valor nuevo en `AccionBitacora`, texto en `bitacora-texto.ts` y la llamada a `registrarAccion` en la acción de servidor correspondiente (`clientes/[clienteId]/acciones.ts`, `categorias/acciones.ts`, `claves/acciones.ts`, `reglas/acciones.ts`, `usuarios/acciones.ts`). Si la columna `accion` tiene restricción, ampliarla en un script.
3. Para registros que `bitacora-texto.ts` no reconoce, mostrar una frase genérica legible (acción y cliente), no el JSON sin formato.
4. La bitácora sigue siendo inmutable (script 24): no agregues ninguna acción de editar o borrar.
**Aceptación.** Se filtra por persona y por fecha; las acciones nuevas aparecen con su texto; un registro desconocido se ve legible; el auxiliar sigue sin ver la bitácora.

### T16. Categorías: borrar, y editar o borrar las propias de un cliente
**Requisitos:** RF-29. **Archivos:** `src/app/categorias/acciones.ts` (solo existe `guardarCategoria`), `src/app/categorias/page.tsx`, `src/app/clientes/[clienteId]/AjustesCliente.tsx` (componente `CategoriasDelCliente`), `supabase/26-categorias-de-cliente.sql` (para ver las políticas).
**Qué hacer.** Acciones `editarCategoria` y `eliminarCategoria` (despacho y cliente). Eliminar no debe dejar facturas huérfanas: si la categoría está en uso (conceptos, claves, reglas por emisor o reglas base), mostrar cuántas y pedir **a qué categoría moverlas** antes de borrar; las facturas de periodos cerrados no se reasignan sin motivo (script 22). Solo administrador y contador. Registrar en bitácora (ver T15). Si faltan políticas RLS de update o delete, script nuevo.
**Aceptación.** Se renombra una categoría propia de un cliente; se borra una sin uso; al borrar una en uso se obliga a elegir destino y las facturas pendientes cambian de categoría sin tocar las aprobadas.

### T17. Tablero: alertas de anomalías y de la lista 69-B
**Requisitos:** RF-35, RF-24, RF-48. **Archivos:** `src/app/dashboard/page.tsx`, `src/lib/anomalias-datos.ts`, `src/lib/configuracion-datos.ts` (`buscarEn69b`).
**Qué hacer.** Dos cifras nuevas junto a «sin leer», «por revisar», «con error» y «faltantes»: «Con alertas» (monto atípico, repetida, efectivo sobre el límite) y «Emisores en la lista 69-B». Cada una con su enlace a las facturas afectadas (la bandeja con un filtro nuevo `alerta=`). Contar con una consulta agregada, no cargando todas las facturas.
**Aceptación.** El tablero muestra ambas cifras por cliente y total; el enlace lleva a la lista correcta.

### T18. Vista previa del PDF con la política de contenido (CSP)
**Archivos:** `next.config.ts`, `src/app/clientes/[clienteId]/VerArchivo.tsx`. **Qué hacer.** Abrir en pantalla un PDF original incrustado desde el almacenamiento de Supabase y una imagen; mirar la consola del navegador. Si la CSP los bloquea, ajustar `frame-src` / `img-src` solo para el dominio de Supabase, sin abrir `*`. **Aceptación.** Se ven sin errores de CSP en consola.

### T19. Bandeja con más de 1,000 pendientes
**Archivos:** `src/lib/datos.ts` (`getFacturasPorRevisar`, alrededor de la línea 400). **Problema.** Pide todas las pendientes de una vez; Supabase corta en 1,000 filas, así que ordena y cuenta solo esas. **Qué hacer.** Ordenar y paginar en la base (`order`, `range`, `count: "exact"`) y calcular las cifras de la tarjeta (`porRegla`) con una consulta aparte. Mantener el orden por prioridad y los filtros. **Aceptación.** Con 1,500 facturas pendientes (generar con un script en `pruebas/`) la bandeja cuenta 1,500, pagina bien y la primera página sale en menos de 2 s.

### T20. Capturas del manual de usuario
**Archivos:** `docs/08-manual-usuario.md`. Tomar las 46 capturas que pide, guardarlas en `docs/capturas/` y cotejar cada texto del manual con la pantalla real; corregir lo que haya cambiado (menús, nombres de T10, interruptor de T5). Hacerla al final, con todo lo demás ya integrado.

---

## 6. Bloque 5. Brechas contra el documento de requisitos

### T21. Proponer una regla al corregir
**Requisitos:** RF-37. **Archivos:** `src/app/revision/[facturaId]/RevisionClient.tsx`, `src/app/revision/[facturaId]/acciones.ts`, `src/app/reglas/acciones.ts` (`guardarReglaEmisor`).
**Qué hacer.** Cuando el contador **corrige** la categoría de una factura (no cuando aprueba la propuesta tal cual) y el emisor no tiene regla, ofrecer «Crear una regla para este emisor: siempre a <categoría>» con un clic para aprobarla o ignorarla. Usa `guardarReglaEmisor`; la regla nueva debe pasar por la misma validación y quedar en bitácora. No crear la regla sin que el contador lo acepte (RN-05).
**Aceptación.** Corregir una categoría ofrece la regla; aceptarla crea la regla y la siguiente factura de ese emisor sale con «Regla por emisor»; ignorarla no crea nada.

### T22. Porcentaje de propuestas aceptadas sin cambios
**Requisitos:** RNF-06. **Archivos:** `src/lib/datos.ts`, `src/app/dashboard/page.tsx`, historial de reclasificaciones (A8, ver `supabase/17-historial-y-relaciones.sql` y `27-relaciones-e-historial-automaticos.sql`).
**Qué hacer.** Por cliente y por mes: de las facturas aprobadas, qué porcentaje se aprobó con la categoría propuesta sin corregirla, separado por origen (clave a mano, regla por emisor, regla base, sugerencia por clave del SAT y, más adelante, IA). Mostrarlo en el tablero y en el resumen; con menos de 10 facturas en el mes, mostrar «pocos datos».
**Aceptación.** Con un conjunto conocido (por ejemplo 8 de 10 aprobadas sin cambios) el tablero muestra 80 %. Prueba con datos de ejemplo en `pruebas/`.

### T23. Fotos giradas en el OCR
**Requisitos:** RF-16. **Archivos:** `src/lib/imagen.ts` (ya trae `estimarInclinacion` y `girar`), `src/lib/ocr-motor.ts`, `src/lib/ocr.ts`.
**Qué hacer.** Detectar si una imagen está girada 90, 180 o 270 grados y enderezarla antes de leerla: probar las cuatro orientaciones de una versión reducida y quedarse con la de mayor confianza media de tesseract (o usar la detección de orientación de la biblioteca si está disponible). Si ninguna supera un mínimo, avisar que la calidad no permite leerla. No agregar dependencias pesadas sin avisar.
**Aceptación.** Una factura de `pruebas/` girada 90 y 180 grados se lee con la misma precisión que la derecha (agregar los casos a `pruebas/ocr.test.mjs`, que corre con `PRUEBAS_OCR=1`); el tiempo por imagen sigue bajo 60 s (RNF-02).

### T24. Leer el complemento de nómina
**Requisitos:** RF-10. **Archivos:** `src/lib/cfdi.ts` (hoy solo reconoce el tipo `N`; el complemento de pago sí se interpreta, ver `src/lib/datos-pagos.ts` y `supabase/30-complementos-de-pago.sql`).
**Qué hacer.** Interpretar el complemento de nómina 1.2 (fecha de pago, periodo, número de días, total de percepciones y deducciones, receptor) y guardarlo; el resto de complementos se guardan sin interpretar. Script nuevo con la tabla, a imitación de la de pagos. Mostrarlo en el detalle de la factura de tipo Nómina.
**Aceptación.** Un XML de nómina de ejemplo (agregarlo a `pruebas/`) deja sus datos en pantalla; uno malformado se rechaza con motivo claro (RF-11).

### T25. Estimación preliminar de IVA (opcional)
**Requisitos:** RF-44 («podría»). **Qué hacer.** En el resumen del periodo, un bloque «Estimación preliminar» con IVA trasladado menos IVA acreditable, **claramente marcado como no definitivo** y sin cifras en verde o rojo que lo hagan parecer un resultado. Se calcula con los mismos datos del resumen (`src/lib/resumen.ts`, regla única del IVA en `src/lib/iva.ts`) y no se exporta como cifra final. **Aceptación.** Con el conjunto `pruebas/conjunto-resumen/` la cifra coincide con el cálculo a mano de su `LEEME.md`.

---

## 7. Fase 2. Integración de IA (pospuesta; solo si se pide)

Esta fase cubre los requisitos que se omitieron por ahora: **RF-33, RF-34, RF-38, RNF-13, RNF-20, RNF-21, RNF-25**, y completa RNF-06. No empezarla sin autorización. Se hace al final, cuando lo demás esté estable.

**Principios (del documento de requisitos).** Reglas antes que IA: la IA solo entra donde las reglas no resuelven (categoría de gasto o ingreso y deducibilidad). Nada que proponga la IA queda firme sin aprobación del contador (RN-05). Todo valor que la IA cite debe estar en el documento, y si no hay información suficiente debe decirlo en lugar de adivinar (RF-38, RNF-21). Los proveedores de IA se contratan sin entrenamiento con los datos y con retención mínima (RNF-13). Los datos del cliente que se envíen deben ser solo los necesarios.

**Dónde engancha.** El orden actual de clasificación de cada concepto está en `src/lib/datos.ts` (`conCategoria`, alrededor de la línea 799): clave asignada a mano, regla por emisor, regla base, sugerencia por división del SAT y sin clasificar. El tipo `OrigenClasificacion` ya incluye `"ia"` y el tipo `Sugerencia` (`src/lib/types.ts`) ya tiene lugar para la confianza. La IA se coloca **después de las reglas y antes de la sugerencia por división**, y solo cuando el interruptor de IA esté encendido.

### IA1. Interruptor, proveedor y claves
Configuración nueva en `/configuracion` (solo administrador): interruptor «Sugerencias con IA» (apagado por omisión), modelo, y límite de llamadas por documento. La clave de la API va **solo en el servidor** (`ANTHROPIC_API_KEY` en `.env.local`, nunca con prefijo `NEXT_PUBLIC_`); la revisión de claves en el navegador (G4, `pruebas/claves-navegador.test.mjs`) debe seguir pasando. Modelos disponibles: `claude-haiku-5-5` (barato, para categoría), `claude-sonnet-5-5` y `claude-opus-5-5`. Empezar con Haiku. Script de base: columnas en `configuracion_despacho`.

### IA2. Tabla de sugerencias y trazabilidad (RNF-20)
Tabla `sugerencia_ia` (script nuevo, con RLS por despacho): factura, concepto, modelo, versión del modelo, **instrucción enviada**, resultado crudo, categoría sugerida, confianza, explicación, campos en los que se basó, tokens y costo, quién la aceptó o rechazó y cuándo. Inmutable una vez guardada (como la bitácora, script 24).

### IA3. Sugerir categoría con confianza y explicación (RF-33)
Módulo `src/lib/ia-categoria.ts` (sin dependencias de React) que, para un concepto sin regla, arma la instrucción con **solo** la clave de producto o servicio, la descripción, la unidad, el importe y el tipo de comprobante (nunca el RFC, el nombre ni el UUID), pide una respuesta JSON con `categoria`, `confianza` (0 a 100), `explicacion` (una frase) y `campos_usados`, y la valida contra las categorías reales del despacho. Respuestas inválidas o con una categoría que no existe se descartan. Tiempo máximo y reintento acotado.

### IA4. Tratamiento fiscal sugerido (RF-34)
Con la misma estructura, sugerir deducible o no, IVA acreditable y retenciones **como propuesta** que el contador confirma en el campo existente de deducibilidad por factura (`guardarDeducible`, A7). Cada propuesta indica en qué campos de la factura se basa.

### IA5. «No tengo información suficiente» (RF-38, RNF-21)
La instrucción debe pedir expresamente abstenerse. Si la IA se abstiene, o si cita un dato que no aparece en el concepto o la factura (comprobarlo en código, comparando contra los campos enviados), la sugerencia se descarta y la factura queda sin categoría o con la sugerencia por división. Probar con conceptos ambiguos y con un intento de la IA de «inventar» un dato.

### IA6. Pantallas
En la bandeja y en la revisión: origen «Sugerencia de IA · 87 %» con la explicación y los campos en que se basa; aceptar, corregir o rechazar en un clic (RF-36, ya existe), guardando quién decidió. En la bandeja, un filtro por origen. Nunca aprobar en lote lo que tenga origen IA sin que se vea.

### IA7. Control de costos (RNF-25)
Límite de llamadas por documento y por mes (configurable), y un registro del costo por cliente consultable por el administrador, con una tarjeta en Configuración o en el tablero. Al llegar al límite, la clasificación vuelve sola a las reglas y a la división, sin error.

### IA8. Medición y reglas propuestas (RNF-06, RF-37)
Incluir el origen IA en el porcentaje de T22. Cuando el contador corrija una sugerencia de IA, ofrecer la regla por emisor como en T21. Escribir `docs/55-ia.md` con lo que se envía al proveedor, lo que no, la retención y el costo, para que el despacho lo pueda explicar a sus clientes (RNF-13).

**Pruebas de la fase.** Con un cliente de pruebas y una respuesta simulada de la API (sin llamar a la red en `npm test`): respuesta válida, categoría inexistente, abstención, dato inventado, límite alcanzado y fallo de red. Una prueba que confirme que la clave no llega al paquete del navegador.

---

## 8. Operación y medición con el sistema real (otra persona)

Estas no son código; requieren acceso a Supabase, a Vercel o a datos reales. Cada una termina con una nota en `docs/54`.

| Id | Qué | Requisito | Cómo se sabe que quedó |
|---|---|---|---|
| O1 | Desplegar en Vercel con HTTPS ([44-despliegue-https.md](44-despliegue-https.md)); comprobar que funcionen los esquemas XSD, el OCR y `@napi-rs/canvas` | RNF-07 | `https://…/api/salud` en verde y una factura leída por OCR en producción |
| O2 | Crear los secretos del respaldo, correr el primer respaldo y una restauración cronometrada ([45-respaldos-y-restauracion.md](45-respaldos-y-restauracion.md)) | RNF-16 | Restauración en menos de 4 horas, con el tiempo anotado |
| O3 | Configurar el monitoreo ([46-disponibilidad-y-monitoreo.md](46-disponibilidad-y-monitoreo.md)) y dejarlo un mes | RNF-15 | Reporte de disponibilidad |
| O4 | Reunir XML **reales** (hay algunos en la carpeta `facturas2` del proyecto) y agregarlos al conjunto de referencia | RNF-04 | Los campos leídos coinciden al 100 % |
| O5 | Reunir al menos 100 escaneos reales etiquetados y medir la precisión del OCR con `pruebas/precision/LEEME.md` | RNF-05 | Porcentaje de UUID, RFC y total anotado |
| O6 | Repetir las mediciones de rendimiento en el despliegue (`pruebas/rendimiento/`, [47-rendimiento-lectura.md](47-rendimiento-lectura.md)) y medir que el envío completo por el enlace tarde menos de un minuto | RNF-01, 02, 17 | Tiempos anotados |
| O7 | Prueba de punta a punta con tres clientes y un mes completo, contra una captura manual | Criterio de la fase 1 | El resumen coincide con la captura manual |
Opcionales: aplicar la propuesta de políticas RLS rápidas (`pruebas/rendimiento/propuesta-rls-rapida.sql`) solo después de comprobar que contador, auxiliar y cliente ven exactamente lo mismo (RNF-03); contratar un servicio de correo entrante real (ver [42-correo-entrante.md](42-correo-entrante.md)); que una persona nueva instale siguiendo [07-manual-instalacion.md](07-manual-instalacion.md) en otra máquina.

---

## 9. Protocolo de verificación (para quien revise después)

Para cada tarea:
1. `git log` muestra un commit `T<n>. …` sin coautoría.
2. `npx tsc --noEmit`, `npx eslint src pruebas`, `npm test` y `npm run build` sin errores. Anotar cuántas pruebas pasan y que ninguna se omitió de más.
3. Reproducir el criterio de aceptación **en pantalla**, con un usuario de cada rol que corresponda, y probar también el caso de rechazo (rol sin permiso, dato inválido).
4. Si hay un script SQL: correrlo dos veces en un Supabase de pruebas sin error y comprobar que las pruebas PGlite lo cubren.
5. Revisar que no se agregaron textos técnicos en pantalla ni claves en el navegador (`grep` de T11 y `pruebas/claves-navegador.test.mjs`).
6. Marcar la tarea en `docs/14` con su commit y la fecha, y la fila del requisito en [estado-de-requisitos.pdf](estado-de-requisitos.pdf) (se regenera con el script del repositorio de trabajo).

**Resumen de requisitos que cierra cada bloque.**

| Requisito | Tarea |
|---|---|
| RF-03 | T6 |
| RF-10 | T24 |
| RF-16 | T23 |
| RF-24 | T7 |
| RF-29 | T16 |
| RF-37 | T21 |
| RF-44 | T25 |
| RF-49 | T8 |
| RNF-05 (mostrar confianza y confirmación automática) | T5 |
| RNF-06 | T22 (y IA8) |
| RNF-18 | T9 |
| RF-33, RF-34, RF-38, RNF-13, RNF-20, RNF-21, RNF-25 | IA1 a IA8 |
| RNF-01, 02, 03, 04, 05, 07, 15, 16, 17 (medición) | O1 a O7 |
