# Manual de instalación (N1)

Tarea N1 de [14-lista-completa-de-tareas.md](14-lista-completa-de-tareas.md) (S4-10). Está escrito para alguien que nunca ha instalado un sistema: sigue los pasos en orden, sin saltarte ninguno. Tiempo aproximado: de una hora y media a dos horas.

Al terminar tendrás: la base y las cuentas en Supabase, la aplicación funcionando en tu computadora y, si quieres, publicada en internet con HTTPS en Vercel.

**Palabras que vas a ver:**

- **Supabase:** el servicio donde viven la base de datos, las cuentas de acceso y los archivos de las facturas.
- **Vercel:** el servicio que publica la aplicación en internet.
- **Terminal:** la ventana donde se escriben comandos. En Windows: menú Inicio > escribe «PowerShell» > Enter.
- **Script SQL:** un archivo de texto con instrucciones para la base. Están en la carpeta `supabase/`.
- **Variable de entorno:** un dato de configuración (una dirección, una clave) que la aplicación lee al arrancar.

## 1. Requisitos

| Qué | Cómo conseguirlo | Cómo saber que está |
|---|---|---|
| Node.js 22.18 o más nuevo (LTS) | <https://nodejs.org> > botón LTS > instalar con las opciones por omisión | En la terminal: `node -v` muestra `v22.…` o mayor |
| Git | <https://git-scm.com/downloads> > instalar con las opciones por omisión | `git --version` |
| Una cuenta de Supabase | <https://supabase.com> > *Start your project* | Puedes entrar al panel |
| Una cuenta de GitHub con acceso al repositorio | <https://github.com> | Puedes ver el repositorio |
| Una cuenta de Vercel (solo para publicar) | <https://vercel.com> > entrar con GitHub | |
| Una app de códigos en el teléfono (Google Authenticator, Microsoft Authenticator, Authy…) | Tienda de aplicaciones | Para la verificación en dos pasos |

Node 20.9 basta para arrancar la aplicación, pero las pruebas (`npm test`) leen archivos TypeScript directamente y eso necesita Node 22.18 o más nuevo.

## 2. Bajar el código

En la terminal:

```bash
git clone https://github.com/TU-ORGANIZACION/gestor-cfdi.git
cd gestor-cfdi
npm install
```

`npm install` tarda unos minutos y descarga lo que la aplicación necesita. Los avisos (`warn`) son normales; un `ERR!` no.

Comprueba que existe la carpeta `esquemas/cfdi/` con archivos `.xsd` (son los esquemas oficiales del SAT con los que se valida cada XML). Si no está, descárgalos:

```bash
node scripts/descargar-xsd.mjs
```

## 3. Crear el proyecto de Supabase

1. En <https://supabase.com/dashboard>, **New project**.
   - *Name:* el que quieras (por ejemplo `cfdi-despacho`).
   - *Database Password:* pulsa *Generate a password* y **guárdala** en un lugar seguro (se necesita para los respaldos).
   - *Region:* la más cercana (por ejemplo *East US*).
2. Espera uno o dos minutos a que termine de crearse.
3. **Authentication > URL Configuration > Site URL:** `http://localhost:3000` por ahora (se cambia al publicar).
4. **Authentication > Sign In / Providers > Multi-Factor:** activa **TOTP** (*Enabled*). Sin esto la pantalla `/verificacion` (verificación en dos pasos) no funciona.

## 4. Crear las tablas: los scripts de `supabase/`

La base se arma ejecutando los scripts de la carpeta `supabase/` **uno por uno y en orden**.

### La regla general

1. Se ejecutan en **orden numérico**, del `01` al más alto, **sin saltarse ninguno**. Cuando dos empiezan con el mismo número (`08`), van en orden alfabético.
2. El `99-limpiar-pruebas.sql` **no se ejecuta**: borra todas las facturas. Solo sirve en bases de prueba.
3. Cada script se ejecuta completo: abre el archivo con el Bloc de notas (o VS Code), selecciona todo (Ctrl+A), copia (Ctrl+C); en Supabase, **SQL Editor > New query**, pega (Ctrl+V) y pulsa **Run**. Debe decir *Success*. Luego el siguiente.
4. Si uno falla, **no sigas**: lee el mensaje, corrige y vuelve a ejecutarlo. Casi todos se pueden repetir sin problema (lo dice su encabezado).
5. Cuando el equipo agregue un cambio a la base, llegará como un script nuevo con el siguiente número. En una base ya instalada solo se ejecutan los scripts que falten, en orden. Nunca se edita un script ya ejecutado.
6. Si Supabase muestra el aviso *«Potential issue detected… destructive operation»*, es porque el script borra y vuelve a crear políticas o funciones: confirma con **Run this query**.

### La lista (los que existen hoy)

| # | Archivo | Qué hace | Notas |
|---|---|---|---|
| 01 | `01-clientes.sql` | Tabla de clientes | |
| 02 | `02-esquema.sql` | Esquema base: despacho, usuarios, archivos, facturas, conceptos, bitácora | |
| 03 | `03-clientes-por-despacho.sql` | Clientes por despacho | |
| 04 | `04-permisos-por-rol.sql` | Permisos de administrador, contador y auxiliar | |
| 05 | `05-almacenamiento.sql` | Almacenamiento privado de los archivos | |
| 06 | `06-catalogos-sat.sql` | Catálogos del SAT | Después hay que cargar las claves de producto (sección 6) |
| 07 | `07-lectura-xml.sql` | Guardado de la factura leída | |
| 08 | `08-consulta-sat.sql` | Estado ante el SAT | Va antes que el otro 08 |
| 08 | `08-endurecer-lectura.sql` | Protecciones de la lectura | |
| 09 | `09-guardar-factura-unificada.sql` | Guardado en una sola operación | |
| 10 | `10-categorias-iniciales.sql` | Categorías iniciales | **Se repite** después de crear el despacho (sección 7) |
| 11 | `11-clave-categoria.sql` | Categoría por clave de producto | |
| 12 | `12-regla-emisor.sql` | Reglas por emisor | |
| 13 | `13-enlace-envio.sql` | Enlace de envío del cliente | |
| 14 | `14-clave-enlace.sql` | Contraseña del enlace | |
| 15 | `15-bandeja-entrada.sql` | Bandeja de entrada | |
| 16 | `16-aprobacion-clasificacion.sql` | Aprobación de la clasificación | |
| 17 | `17-historial-y-relaciones.sql` | Historial y facturas relacionadas | |
| 18 | `18-factura-desde-pdf.sql` | Facturas leídas de PDF | |
| 19 | `19-sincronizar-estados.sql` | Estados de archivo y factura | |
| 20 | `20-periodos.sql` | Periodos mensuales | |
| 21 | `21-deducible-por-factura.sql` | Deducible por factura | |
| 22 | `22-cierre-de-periodo.sql` | Cierre de periodo | |
| 23 | `23-aislamiento.sql` | Aislamiento entre despachos | |
| 24 | `24-bitacora-inmutable.sql` | Bitácora que no se puede alterar | |
| 25 | `25-limite-enlace-por-ip.sql` | Límite de intentos del enlace | |
| 26 | `26-categorias-de-cliente.sql` | Categorías propias de cada cliente | |
| 27 | `27-relaciones-e-historial-automaticos.sql` | Relaciones e historial automáticos | |
| 28 | `28-pdf-vinculado-al-xml.sql` | PDF vinculado a su XML | Queda completo hasta ejecutar también el 39 (facturas con bitácora) |
| 29 | `29-tipo-de-cambio.sql` | Tipo de cambio por factura | |
| 30 | `30-complementos-de-pago.sql` | Complementos de pago | |
| 31 | `31-lectura-de-documentos.sql` | Lectura de PDF y escaneos con confianza por campo | |
| 32 | `32-correccion-de-lectura.sql` | Corrección de datos leídos | |
| 33 | `33-asignacion-de-clientes.sql` | Clientes asignados a cada contador | |
| 34 | `34-dos-pasos-y-archivos-rechazados.sql` | Verificación en dos pasos y archivos rechazados | Necesita TOTP activado (sección 3) |
| 35 | `35-portal-del-cliente.sql` | Portal del rol cliente | Depende del 34 |
| 36 | `36-lista-69b.sql` | Lista 69-B del SAT | |
| 37 | `37-configuracion-despacho.sql` | Configuración del despacho | |
| 38 | `38-aviso-al-cliente.sql` | Acciones nuevas de la bitácora | No lleva `begin`/`commit` a propósito: ejecútalo solo, tal cual, sin envolverlo ni juntarlo con otro |
| 39 | `39-eliminar-datos-y-retencion.sql` | Eliminar datos de un cliente y retención de cinco años | |
| 40 | `40-privacidad-y-arco.sql` | Columnas y tabla de una función omitida por decisión del dueño | Se ejecuta para no romper el orden |
| 41 | `41-bitacora-envios-por-enlace.sql` | Bitácora de los envíos por enlace | |
| 42 | `42-correo-entrante.sql` | Facturas por correo | Va después del 41 |
| 43 | `43-indices-listados.sql` | Índices para los listados | |
| 44 | `44-bitacora-usuarios.sql` | Bitácora: contraseña restablecida y cambio de rol | Sin `begin`/`commit`: ejecútalo solo |
| 45 | `45-archivos-sin-cliente.sql` | Asignar o descartar archivos sin cliente | |
| 46 | `46-confirmacion-automatica.sql` | Confirmación automática por confianza | Si vuelves a ejecutar el 41 o el 42, ejecuta otra vez el 46 |
| 47 | `47-contacto-del-cliente.sql` | Correo y teléfono del cliente | |
| 48 | `48-bitacora-mas-acciones.sql` | Más acciones en la bitácora | Sin `begin`/`commit`: ejecútalo solo |
| 49 | `49-editar-y-eliminar-categorias.sql` | Borrar categorías | |
| 50 | `50-nomina.sql` | Datos del complemento de nómina | |
| 51 | `51-bandeja-y-alertas-en-la-base.sql` | La bandeja se ordena y pagina en la base; las alertas se cuentan ahí | Sin él, la aplicación lo calcula como antes |
| 99 | `99-limpiar-pruebas.sql` | **No ejecutar** | Borra todo; solo para pruebas |

Son 52 archivos por ejecutar (del 01 al 51, con dos 08). Para ver si ya hay más, lista la carpeta: en la terminal, `dir supabase` (Windows) o `ls supabase`.

Comprobación: en Supabase, **Table Editor** debe mostrar, entre otras, las tablas `despacho`, `usuario`, `clientes`, `archivo`, `factura`, `concepto`, `periodo`, `bitacora`; y en **Storage**, el bucket `facturas`.

## 5. Variables de entorno

1. En la carpeta del proyecto, copia el archivo `.env.example` y llama a la copia **`.env.local`** (en PowerShell: `Copy-Item .env.example .env.local`).
2. Ábrelo con el Bloc de notas y completa las tres primeras con los datos de **Supabase > Project Settings > API** (o *API Keys*):

| Variable | Qué va | Obligatoria |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | *Project URL*, por ejemplo `https://abcdefgh.supabase.co` | Sí |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | La clave **pública** (`sb_publishable_…` o `anon`) | Sí |
| `SUPABASE_SERVICE_ROLE_KEY` | La clave **secreta** (`sb_secret_…` o `service_role`). Da acceso total a la base: nunca la compartas ni la subas a GitHub | Sí |
| `CORREO_ENTRANTE_DOMINIO` | Dominio de las direcciones `facturas+<alias>@<dominio>` para recibir facturas por correo ([42-correo-entrante.md](42-correo-entrante.md)). Vacío: función apagada | No |
| `CORREO_ENTRANTE_SECRETO` | Secreto compartido con el servicio de correo entrante (mínimo 24 caracteres al azar) | Solo con la anterior |
| `CORREO_ENTRANTE_BUZON` | Parte de la dirección antes del `+` (por omisión, `facturas`) | No |
| `CLAMAV_HOST` | Servidor del antivirus ClamAV. Vacío: solo se aplica la revisión propia de archivos | No |
| `CLAMAV_PORT` | Puerto de ClamAV (por omisión, 3310) | No |
| `CLAMAV_TIMEOUT_MS` | Espera máxima por archivo en milisegundos (por omisión, 15000) | No |
| `CLAMAV_SI_FALLA` | Qué hacer si el antivirus no responde: `rechazar` (por omisión) o `permitir` | No |
| `VALIDAR_XSD` | `no` apaga la validación de los XML contra el esquema del SAT; solo para una emergencia. Vacío: activa | No |
| `CFDI_XSD_DIR` | Carpeta de los XSD (por omisión, `esquemas/cfdi`) | No |
| `SAT_URL_CONSULTA` | Dirección del servicio de consulta de CFDI del SAT. Solo para pruebas; vacío usa la oficial | No |
| `SAT_URL_LISTA_69B` | Dirección de la lista 69-B del SAT. Solo para pruebas; vacío usa la oficial | No |
| `OCR_MODO_PAGINA` | Ajuste del lector de escaneos; solo para medir precisión | No |

Reglas: sin espacios alrededor del `=`, sin comillas, una variable por línea. Lo que no uses déjalo vacío. El archivo `.env.local` no se sube a GitHub (está excluido); `.env.example` sí, y por eso nunca lleva valores.

## 6. Cargar el catálogo de claves de producto del SAT

El catálogo es grande (más de 50 mil claves) y se carga con un comando, una sola vez:

```bash
node --env-file=.env.local scripts/cargar-clave-prod-serv.mjs
```

Debe ir mostrando «Cargadas N de M» hasta terminar.

## 7. Primer usuario: el administrador del despacho

1. Supabase > **Authentication > Users > Add user > Create new user**: escribe tu correo y una contraseña, y marca *Auto Confirm User*.
2. **SQL Editor > New query**: pega esto, cambia los cuatro datos entre comillas y pulsa **Run**:

   ```sql
   with d as (
     insert into public.despacho (nombre, rfc)
     values ('Nombre del despacho', 'RFC123456AB1')          -- nombre y RFC del despacho
     returning id
   )
   insert into public.usuario (id, despacho_id, nombre, correo, rol)
   select u.id, d.id, 'Tu nombre', u.email, 'administrador'  -- tu nombre
   from auth.users u, d
   where u.email = 'tu-correo@ejemplo.mx';                   -- el correo del paso 1
   ```

   Debe decir *Success. 1 row*… Si dice *0 rows*, el correo no coincide con el del paso 1.
3. Vuelve a ejecutar **`10-categorias-iniciales.sql`**: ahora que el despacho existe, le crea sus categorías.

Los demás usuarios (contadores, auxiliares, clientes del portal) ya no se crean aquí: el administrador los da de alta desde la pantalla **Usuarios** de la aplicación.

## 8. Arrancar en tu computadora

```bash
npm run dev
```

Cuando diga *Ready*, abre <http://localhost:3000> en el navegador.

1. Entra con el correo y la contraseña del paso 7. Debes llegar al tablero.
2. **Clientes > nuevo cliente:** da de alta uno con su RFC.
3. Abre el cliente y sube un XML de CFDI 4.0 cuyo emisor o receptor sea ese RFC. Debe quedar «por revisar».
4. **Bandeja:** abre la factura, revisa la categoría y aprueba.
5. **Resumen:** elige el cliente y el mes de la factura; deben aparecer sus importes.
6. Activa tu verificación en dos pasos en `/verificacion` (escanea el código con la app del teléfono).

Otras pantallas: `/portal` (lo que ve un usuario con rol cliente), `/configuracion` (ajustes del despacho), `/usuarios` y `/usuarios/rechazados` (archivos rechazados por seguridad), `/privacidad` (aviso público).

Para detener la aplicación: Ctrl+C en la terminal. Para comprobar que todo el código está sano: `npm test`.

## 9. Publicar en internet (Vercel, con HTTPS)

Sigue [44-despliegue-https.md](44-despliegue-https.md), sección 3. En resumen: importar el repositorio en Vercel, poner las mismas variables de la sección 5, desplegar, conectar el dominio, cambiar el *Site URL* de Supabase a la dirección definitiva y comprobar `https://tu-dominio/api/salud`.

Ten presente el límite de Vercel: **cada subida no puede pesar más de unos 4.5 MB en total** (sección 4 de esa guía).

Después de publicar, deja funcionando:

- Los respaldos diarios: [45-respaldos-y-restauracion.md](45-respaldos-y-restauracion.md), sección 3.
- El monitoreo: [46-disponibilidad-y-monitoreo.md](46-disponibilidad-y-monitoreo.md), sección 2.

## 10. Problemas frecuentes

| Qué ves | Causa probable | Qué hacer |
|---|---|---|
| `Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local` | No existe `.env.local`, se llama distinto (por ejemplo `.env.local.txt`) o está vacío | Revisa el nombre exacto y los valores; detén y vuelve a arrancar `npm run dev` |
| `Falta SUPABASE_SERVICE_ROLE_KEY en .env.local` al subir o dar de alta usuarios | Falta la clave secreta | Complétala y reinicia |
| Entras y vuelves a la pantalla de acceso, o el tablero sale vacío y no puedes crear clientes | Tu cuenta existe en Authentication pero no en la tabla `usuario` | Repite el paso 2 de la sección 7 |
| «Invalid login credentials» | Correo o contraseña incorrectos, o el usuario no quedó confirmado | Authentication > Users: revisa que esté *Confirmed*; restablece la contraseña |
| Un script falla con `relation "…" does not exist` o `function … does not exist` | Te saltaste un script anterior | Vuelve al primero que falte y sigue en orden |
| Un script falla con `already exists` | Ya lo habías ejecutado (y no es repetible) | Continúa con el siguiente |
| El 38 falla con `unsafe use of new value … of enum type` | Lo ejecutaste junto con otro o dentro de `begin`/`commit` | Ejecútalo solo, tal cual está |
| Al subir un XML: `Falta cfdi40-completo.xsd` | No está la carpeta `esquemas/cfdi/` | `node scripts/descargar-xsd.mjs` (en Vercel: sube la carpeta al repositorio) |
| Un XML válido se rechaza por «no está en el catálogo del SAT» | Los catálogos del SAT cambiaron | `node scripts/descargar-xsd.mjs` y vuelve a desplegar. En una urgencia, `VALIDAR_XSD=no` mientras tanto |
| La factura queda «Sin clasificar» en todo | No se cargó el catálogo de claves o faltan las categorías | Secciones 6 y 7 (paso 3) |
| `/verificacion` da error al activar el código | TOTP no está activado en Supabase | Sección 3, paso 4 |
| En Vercel, subir un archivo da error 413 o «Request Entity Too Large» | El archivo o el grupo pesa más de ~4.5 MB | Súbelos de uno en uno; ver la guía de despliegue, sección 4 |
| `npm test` falla con `Unknown file extension ".ts"` | Node anterior a 22.18 | Actualiza Node |
| El puerto 3000 está ocupado | Otra copia de la aplicación sigue abierta | Ciérrala, o usa la dirección que indique la terminal (3001) |
| En el plan gratuito, el proyecto de Supabase aparece «Paused» | Supabase pausa los proyectos gratuitos sin uso durante una semana | Panel > *Restore project* |

## 11. Qué falta comprobar de este manual

Los pasos se escribieron leyendo el código y los scripts; **no se han seguido de principio a fin en una máquina nueva con una cuenta nueva de Supabase**, que es el criterio de aceptación de N1. Lo único comprobado es que los scripts del 01 al 43 cargan en orden y sin error en un Postgres de prueba local (PGlite), que no es Supabase. Falta que una persona sin experiencia lo siga tal cual y anote aquí dónde se atoró. Los nombres de los menús de Supabase y Vercel cambian con frecuencia: si alguno no coincide, busca el equivalente y corrige este documento.
