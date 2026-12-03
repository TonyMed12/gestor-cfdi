# Aislamiento entre despachos (G1)

**Regla (RNF-08, S1-14):** una persona de un despacho no ve ni cambia datos de otro despacho.

Revisión del 25 de noviembre de 2026, en la rama `avance-tareas`, con los scripts `supabase/01` a `23`.

## Cómo se protege

1. **Base de datos (RLS).** Toda tabla de `public` tiene RLS. Cada política limita las filas al despacho de quien consulta (`mi_despacho()`, `cliente_es_mio()`, `factura_es_mia()`…). Las vistas `resumen_cliente` y `claves_en_uso` usan `security_invoker`, así que aplican la RLS de quien consulta. Los catálogos del SAT (`cat_*`) son públicos a propósito, porque son iguales para todos.
2. **Almacenamiento.** Los archivos se guardan como `<cliente_id>/…`. Las políticas de `storage.objects` (script 05) solo dejan leer, subir o borrar si ese cliente es del despacho, y no hay política para modificar un archivo. Los archivos de la bandeja «sin cliente» (`entrada/<despacho_id>/…`) no los puede abrir ningún usuario directamente.
3. **Servidor.** La mayoría de las acciones usan la sesión del usuario, así que RLS aplica. Las que usan la **clave de servicio** (que salta RLS) primero comprueban con la sesión que el dato es del despacho, o sacan el despacho de la sesión. La tabla de abajo las lista todas.

## Prueba automática

`pruebas/aislamiento.test.mjs` carga **todos** los scripts de `supabase/` (01 a 23, sin el 99) en un Postgres en memoria (PGlite). Usa lo mínimo de Supabase, que está en `pruebas/aislamiento/supabase-simulado.sql`: los roles `anon`, `authenticated` y `service_role`, `auth.uid()` y `storage`.

Crea dos despachos, A y B, con datos en cada tabla y archivos en el almacenamiento. Luego entra como el administrador, el contador y el auxiliar de A, y también sin sesión. Comprueba lo siguiente:

| Prueba | Qué comprueba |
|---|---|
| Ver | Nadie de A ve filas de B en ninguna tabla, vista ni archivo. Sin sesión no se ve nada. |
| Cambiar y borrar | Nadie de A cambia ni borra filas de B. Las filas de B quedan idénticas. |
| Crear | Nadie de A crea filas dentro de B ni que apunten a datos de B. Son 26 intentos: clientes, usuarios, archivos, facturas, conceptos, categorías, reglas, bitácora, enlace, almacenamiento… |
| Mover | Nadie de A pasa sus propios datos a B. Son 18 intentos: cambiar su cliente, factura, concepto, categoría o regla para que apunte a B. |
| Trabajo normal | Dentro de A, todo sigue funcionando: crear categorías, clasificar conceptos, crear reglas, escribir en la bitácora y editar clientes. |
| Funciones | Las funciones que un usuario puede llamar por la API solo responden sobre su propio despacho. Si aparece una función nueva, la prueba falla hasta que se revise. |
| Tablas del servidor | `intento_enlace` (G6) no la lee ni la escribe ningún usuario, de ningún despacho. |
| Tablas nuevas | Si se agrega una tabla sin incluirla en la prueba, o sin RLS, la prueba falla. |
| Clave de servicio | Si aparece un uso nuevo de `supabaseAdmin()` en `src/`, la prueba falla hasta que se revise y se agregue a la tabla de abajo. |

**Corrección (G5, mismo día):** en la primera versión, las dos pruebas de **lectura** contaban mal las filas de un `SELECT` (PGlite reporta `affectedRows = 0` en las lecturas), así que pasaban sin comprobar nada. Ya cuentan las filas. Siguen pasando, y se comprobó que detectan una fuga: con RLS desactivado en `clientes`, la prueba falla y señala `clientes` y `resumen_cliente`. Las pruebas de cambiar, borrar, crear y mover siempre fueron válidas.

Se corre con `npm test`. Necesita `@electric-sql/pglite` como dependencia de desarrollo; si no está instalado, las pruebas de la base se omiten con aviso.

## Lo que encontró la prueba y se corrigió

Con las políticas anteriores, una persona del despacho A podía dejar en A referencias a datos de B. No veía datos de B, pero:

| # | Hueco | Quién | Efecto | Corrección |
|---|---|---|---|---|
| 1 | Escribir en la bitácora una fila sobre una factura de B | Cualquier rol | La fila contaba como «motivo» para cambiar una factura de B en un periodo cerrado, si el cambio lo hacía el servidor | `23-aislamiento.sql`: la factura de la fila debe ser del despacho |
| 2 | Poner en un concepto de A una categoría de B, al editarlo | Administrador y contador | B ya no podía borrar esa categoría | Igual: la categoría del concepto debe ser del despacho |
| 3 | Crear o editar una regla de un cliente de A con una categoría de B | Administrador y contador | Igual que el anterior | Igual, para `regla` |
| 4 | Ligar una categoría de A a un cliente de B, al editarla | Administrador y contador | Al crearla ya se revisaba (script 17), pero al editarla no | Igual, para `categoria` |

Además se reforzó `getEnlaceEnvio` (`src/lib/datos.ts`). Lee el token del enlace con la clave de servicio, y antes dependía de que la página ya hubiera comprobado al cliente. Ahora lo comprueba ella misma con la sesión.

## Acciones del servidor

| Acción | Archivo | Clave de servicio | Cómo se limita al despacho |
|---|---|---|---|
| `procesarXml` | `clientes/[clienteId]/acciones.ts` | Sí, al guardar la factura | Primero toma el archivo con la sesión (RLS); si no es del despacho, no hace nada |
| `reconsultarSat` | igual | Sí, al marcar el archivo | Primero actualiza la factura con la sesión (RLS) |
| `reintentarLectura` | igual | Sí, al regresar el archivo a «recibido» | Primero lee el archivo con la sesión (RLS) |
| `generarEnlaceEnvio` | igual | Sí, al guardar el token | Revisa el rol y lee el cliente con la sesión (RLS) |
| `subirXmlPorEnlace` | igual | Sí | Sin cuenta: el token y la sesión firmada del enlace identifican al cliente; solo escribe en ese cliente |
| `subirAEntrada` | igual | Sí | El despacho sale de la sesión; solo busca clientes de ese despacho |
| `urlArchivo` | igual | No | Las políticas del almacenamiento |
| `actualizarCliente`, `guardarCategoriaCliente`, `reconsultarPeriodo` | igual | No | RLS con la sesión |
| `procesarDocumentoArchivo` | igual | Sí, al marcar el archivo | Primero lee el archivo con la sesión (RLS) |
| `desbloquearEnlace` | `enviar/[token]/acciones.ts` | No directamente (J1): usa `reservarIntento` y `reiniciarIntentos` de `lib/enlace.ts` | Solo toca el enlace de ese token |
| `reservarIntento`, `reiniciarIntentos` (J1) | `lib/enlace.ts` | Sí | Solo el contador de intentos del enlace de ese token |
| `subirPorPortal` (G8) | `clientes/[clienteId]/acciones.ts` | Sí | Cuenta con rol cliente: primero pregunta a la base con la sesión quién es (`portal_cliente`, script 35); solo escribe en ese cliente |
| `guardarArchivoDeCliente` (G3) | `clientes/[clienteId]/subida.ts` | Sí, solo para dejar constancia de un archivo rechazado | El registro y la subida van con la sesión (RLS); la constancia lleva el despacho de la sesión |
| `restablecerDosPasos` (G2) | `usuarios/acciones.ts` | Sí, al quitar el segundo factor de la cuenta | Solo el administrador; antes lee a la persona con la sesión y su despacho (RLS) |
| `exigirDosPasos` (G2), `guardarClientesDeUsuario` (H1) | `usuarios/acciones.ts` | No | Solo el administrador; RLS con la sesión |
| Página del enlace | `enviar/[token]/page.tsx` | Sí, al leer el nombre del cliente | Solo el cliente de ese token |
| `aprobarFactura`, `aprobarFacturasEnLote`, `rechazarFactura` | `revision/[facturaId]/acciones.ts` | Sí, al fijar categorías y marcar el archivo | Primero leen la factura con la sesión (RLS); las categorías se validan contra las del despacho |
| `guardarDeducible` | igual | No | RLS con la sesión |
| `asignarArchivo`, `descartarArchivo`, `urlArchivoEntrada` (T4) | `entrada/acciones.ts` | Sí: mover, marcar o firmar un archivo sin cliente | Antes leen el archivo con la sesión y exigen que sea del despacho; asignar y descartar, solo administrador y contador |
| `crearUsuario` | `usuarios/acciones.ts` | Sí, al crear la cuenta | Solo el administrador; la fila del usuario se inserta con la sesión, en su despacho (RLS) |
| `restablecerContrasena` (T3) | `usuarios/acciones.ts` | Sí, al poner la contraseña temporal | Solo el administrador; antes lee a la persona con la sesión y su despacho (RLS) |
| `cambiarRolUsuario` (T3) | `usuarios/acciones.ts` | No | Solo el administrador; RLS con la sesión |
| `cambiarEstadoUsuario` | igual | Sí, al bloquear la cuenta | Primero actualiza la fila con la sesión (RLS); si no es de su despacho, no sigue |
| `guardarCategoria`, `guardarClaveCategoria`, `guardarClavesCategoria`, `guardarReglaEmisor`, `eliminarReglaEmisor` | `categorias`, `claves`, `reglas` | No | El despacho sale de la sesión, más RLS |
| `cerrarPeriodo` | `resumen/acciones.ts` | No | RLS con la sesión |
| Descarga del resumen (CSV, Excel, PDF) | `resumen/exportar/route.ts` | No | Lee cliente y facturas con la sesión (RLS) |
| `getEnlaceEnvio` | `lib/datos.ts` | Sí, al leer el token | Comprueba el cliente con la sesión (corregido en G1) |
| `buscarAcceso` | `lib/enlace.ts` | Sí | Busca por token; lo usan solo las acciones del enlace |
| `bloqueoDeIp`, `registrarFalloDeIp` (G6) | `lib/enlace.ts` | Sí | Solo la tabla `intento_enlace`, con la huella de la IP de quien hace la petición; no toca datos de ningún despacho |
| Webhook de correo entrante (J2) | `api/correo/entrante/route.ts` | Sí | Sin cuenta: primero valida el secreto compartido; el alias de la dirección identifica al cliente y solo se escribe en ese cliente (`docs/42-correo-entrante.md`) |
| `guardarAdjuntoDeCorreo` (J2) | `clientes/[clienteId]/acciones.ts` | Sí (la recibe del webhook) | Exige el secreto del webhook; guarda solo en el cliente que el webhook identificó por su alias |
| `getCorreoCliente`, `generarAliasDeCliente` (J2) | `lib/correo-servidor.ts` | Sí, al leer o guardar el alias | Antes comprueban con la sesión que es administrador o contador y que el cliente es suyo (RLS); los correos recibidos se leen con la sesión |
| `eliminarDatosCliente`, `reintentarBorradoArchivos` (D5) | `clientes/[clienteId]/datos/acciones.ts` | Sí, solo para borrar del almacenamiento los archivos del cliente ya eliminado y el acceso de sus cuentas del portal | Solo el administrador. La base borra los datos con la sesión (`eliminar_datos_cliente`, script 39: revisa rol y despacho) y entrega las rutas y las cuentas; al reintentar, las rutas se leen con la sesión (RLS: solo eliminaciones de su despacho). Solo se aceptan rutas de la carpeta de ese cliente |
| Exportación de los datos de un cliente (D5) | `clientes/[clienteId]/datos/exportar/route.ts` | No | Administrador o contador; lee cliente, facturas, archivos y bitácora con la sesión (RLS) |
| `registrarSolicitudArco`, `actualizarSolicitudArco` (L4) | `arco/acciones.ts` | No | Solo el administrador; RLS con la sesión (script 40) |
| `registrarEnvioPorEnlace` (M6) | `lib/bitacora.ts` | Sí (la recibe de `subirXmlPorEnlace`) | Registra en la bitácora, sin usuario, con el despacho del cliente que identificó el token (script 41) |
| `corregirCampoLectura`, `confirmarLecturaArchivo` (E6, M3) | `clientes/[clienteId]/archivos/[archivoId]/acciones.ts` | No | Administrador o contador; llaman con la sesión a `corregir_lectura` y `confirmar_lectura` (script 32), que revisan rol y despacho (`es_decisor`, `cliente_es_mio`) antes de tocar la factura |
| `guardarLectura` (E6) | `lib/lectura-guardada.ts` | Sí (la recibe de las acciones que ya guardaron el archivo) | Escribe la lectura (confianza por campo) del archivo que la misma acción acaba de guardar o tomar con la sesión; no recibe identificadores del navegador |

## Pendiente fuera de G1

- `crearUsuario` responde «Ya existe una cuenta con ese correo» aunque la cuenta sea de otro despacho, porque los correos son únicos en toda la autenticación de Supabase. Solo revela que el correo existe, no de qué despacho es.
- Los archivos de la bandeja «sin cliente» no se pueden abrir desde la aplicación, por las políticas del almacenamiento. Es una limitación de uso, no de aislamiento.
