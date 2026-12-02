# Respaldos diarios y restauración en menos de cuatro horas (L2)

Tarea L2 de [14-lista-completa-de-tareas.md](14-lista-completa-de-tareas.md) (RNF-16).

**Criterio de aceptación:** se restaura un respaldo en una base de prueba en menos de cuatro horas.

**Estado:** la automatización está escrita y lista, pero **no se ha ejecutado nunca**: no hay credenciales de Supabase ni acceso a GitHub Actions en la máquina donde se preparó. La tarea queda terminada cuando se haga el primer simulacro (sección 5) y se anote su tiempo en la sección 7.

## 1. Qué se respalda

| Qué | Cómo | Dónde queda dentro del respaldo |
|---|---|---|
| Todo el esquema `public` (tablas, datos, funciones, disparadores, políticas, permisos) | `pg_dump --schema=public --format=custom` | `base/public.dump` |
| Cuentas de acceso (`auth.users`, `auth.identities`, `auth.mfa_factors`) | `pg_dump --data-only` | `base/auth-datos.sql` |
| El bucket `facturas` y las políticas de los archivos (esquema `storage`) | `pg_dump` y una consulta a `pg_policies` | `base/storage-buckets.sql`, `base/storage-politicas.sql` |
| Los archivos originales (XML, PDF, imágenes, ZIP) | Descarga de cada objeto del bucket por la API de almacenamiento | `archivos/…` y la lista `archivos.tsv` |
| Datos para verificar una restauración: filas por tabla, permisos y políticas | Consultas | `base/conteos.tsv`, `base/permisos.tsv`, `base/politicas.tsv` |

No se respaldan: el código (está en GitHub), las variables de entorno de Vercel (anótalas en el gestor de contraseñas del despacho) ni la configuración del panel de Supabase (URL del sitio, TOTP activado, plantillas de correo): están descritas en el [manual de instalación](07-manual-instalacion.md).

## 2. Cómo funciona

`.github/workflows/respaldo-diario.yml` corre todos los días a las 02:30 del centro de México (08:30 UTC) y también a mano (**Actions > Respaldo diario > Run workflow**):

1. Respalda la base y baja los archivos.
2. Empaqueta todo y lo **cifra** (GPG, AES-256) con la clave `RESPALDO_CLAVE`. Sin cifrar no sale nada de la máquina: el respaldo contiene datos fiscales y las contraseñas (en *hash*) de las cuentas.
3. Comprueba que el archivo cifrado se puede abrir.
4. Lo guarda como artefacto de la corrida (`respaldo-AAAA-MM-DD`).
5. Si algo falla, abre un issue con la etiqueta `respaldo`.

**Retención:** 30 respaldos diarios. El del día 1 de cada mes se guarda además 90 días (`respaldo-mensual-AAAA-MM`), el máximo de GitHub. Con la copia externa opcional: 35 días los diarios y 13 meses los mensuales.

**Pérdida máxima de datos:** lo trabajado desde las 02:30 del día (hasta 24 horas). Si el despacho necesita menos, contratar en Supabase la recuperación a un punto en el tiempo (PITR).

**Límites que hay que conocer:**

- Los artefactos de GitHub ocupan la cuota de almacenamiento de Actions de la cuenta. Cada respaldo trae **todos** los archivos; con muchos PDF la cuota se llena. Cuando el respaldo pase de unos cientos de MB, activa la copia externa y baja la retención de artefactos.
- Si el repositorio es público, cualquiera con cuenta puede bajar los artefactos. Van cifrados, pero el repositorio debería ser privado.
- GitHub desactiva los flujos programados tras 60 días sin actividad en el repositorio y avisa por correo: hay que reactivarlos.
- Los respaldos propios de Supabase (diarios en el plan Pro; el plan gratuito no tiene) son un complemento, no un sustituto: no incluyen los archivos del almacenamiento.

## 3. Preparación (una sola vez)

En GitHub: **Settings > Secrets and variables > Actions > Secrets > New repository secret**.

| Secreto | Valor | Para |
|---|---|---|
| `SUPABASE_DB_URL` | Supabase > **Connect** > *Session pooler* (URI), con la contraseña de la base. Ejemplo: `postgresql://postgres.abcd:CONTRASEÑA@aws-0-us-east-1.pooler.supabase.com:5432/postgres` | Respaldo |
| `SUPABASE_URL` | Project Settings > API > Project URL | Respaldo |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave secreta del proyecto | Respaldo (bajar archivos) |
| `RESPALDO_CLAVE` | Frase de al menos 20 caracteres al azar. **Guárdala también fuera de GitHub** (gestor de contraseñas y sobre cerrado): sin ella ningún respaldo se puede abrir, y GitHub no deja leer un secreto ya guardado | Respaldo y restauración |
| `RESTAURACION_DB_URL` | *Session pooler* del proyecto **de prueba** | Simulacro |
| `RESTAURACION_SUPABASE_URL` | Project URL del proyecto de prueba | Simulacro |
| `RESTAURACION_SERVICE_ROLE_KEY` | Clave secreta del proyecto de prueba | Simulacro |
| `RCLONE_CONFIG` (opcional) | Contenido de un `rclone.conf` con un destino llamado, por ejemplo, `copia` | Copia fuera de GitHub |

Variable opcional (pestaña *Variables*): `RESPALDO_DESTINO`, por ejemplo `copia:respaldos-cfdi`.

Notas:

- Usa la conexión **Session pooler**, no la directa: la directa de Supabase es solo IPv6 y las máquinas de GitHub no tienen IPv6.
- Si la contraseña de la base tiene símbolos (`@`, `/`, `#`, `:`), codifícalos en la URI (`@` es `%40`) o cámbiala por una solo con letras y números.
- El proyecto de prueba se crea en Supabase como cualquier otro (**New project**), en la misma versión de Postgres. No hace falta ejecutarle los scripts de `supabase/`: la restauración trae todo.

## 4. Comprobación diaria

- **Actions > Respaldo diario**: la corrida del día en verde. Su resumen muestra tamaño, número de archivos y SHA-256.
- Ningún issue abierto con la etiqueta `respaldo`.
- Una vez al mes, un simulacro de restauración (sección 5). Un respaldo que nunca se ha restaurado no cuenta como respaldo.

## 5. Simulacro de restauración con cronómetro

`.github/workflows/restaurar-respaldo.yml` hace la restauración completa y mide cada fase. El cronómetro es el propio flujo: su resumen trae la tabla de tiempos y el veredicto, y se cancela solo a las 4 horas.

1. **Actions > Restaurar respaldo (simulacro) > Run workflow**.
   - *corrida*: vacío para el último respaldo exitoso, o el número de la corrida del respaldo (está en su URL: `…/actions/runs/NÚMERO`).
   - *limpiar*: activado (vacía antes la base de prueba).
   - *confirmar*: escribe `RESTAURAR`.
2. El flujo se niega a correr si el destino es la base del despacho (compara los secretos).
3. Hace, en orden: bajar y descifrar; quitar a la base de prueba los permisos «de nacimiento» de Supabase (si no, la copia quedaría más abierta que la original); restaurar cuentas, esquema `public`, bucket y políticas; subir los archivos; **verificar**.
4. La verificación compara contra lo guardado al respaldar: **filas por tabla, permisos de cada tabla y función, políticas de seguridad y número de archivos**. Cualquier diferencia pone la corrida en rojo y deja el detalle en el artefacto `restauracion-…`.
5. Anota el resultado en la sección 7.
6. **Comprobación en pantalla** (a mano, cuenta dentro de las 4 horas): en tu máquina, pon en `.env.local` las tres variables del proyecto de prueba, `npm run dev`, entra con tu cuenta de siempre, abre un cliente, abre un archivo original y revisa que el resumen de un periodo cerrado dé las mismas cifras.

`pg_restore` puede avisar de objetos que ya existen (por ejemplo, el propio esquema `public`); por eso el flujo no se detiene en sus avisos y decide con la verificación del paso 4.

## 6. Restauración real (la base del despacho se perdió o se dañó)

1. Avisa al despacho de que el servicio está detenido y desde qué hora son los datos del respaldo.
2. Crea un proyecto nuevo de Supabase (no restaures encima del dañado: consérvalo para investigar).
3. Pon los datos del proyecto nuevo en los secretos `RESTAURACION_*` y ejecuta el flujo de la sección 5 con *limpiar* desactivado.
4. Repite en el proyecto nuevo la configuración del panel (manual de instalación, sección 3: URL del sitio y TOTP).
5. Cambia en Vercel `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` por los del proyecto nuevo y vuelve a desplegar.
6. Comprueba `/api/salud`, entra y revisa un cliente. Cambia los secretos `SUPABASE_*` de GitHub al proyecto nuevo para que el respaldo siga corriendo.
7. Lo capturado después del respaldo se vuelve a subir: los clientes conservan sus XML.

A mano, sin GitHub (por ejemplo, si GitHub no está disponible), con el respaldo ya bajado y PostgreSQL 17 instalado:

```bash
gpg -d respaldo-2026-12-01.tar.gpg | tar -xf -          # pide RESPALDO_CLAVE
export DESTINO="postgresql://postgres.xxxx:CONTRASEÑA@…pooler.supabase.com:5432/postgres"
for tipo in tables sequences functions; do
  psql "$DESTINO" -c "alter default privileges in schema public revoke all on $tipo from anon, authenticated, service_role"
done
psql "$DESTINO" -v ON_ERROR_STOP=1 -f respaldo/base/auth-datos.sql
pg_restore --dbname "$DESTINO" --no-owner respaldo/base/public.dump
psql "$DESTINO" -v ON_ERROR_STOP=1 -f respaldo/base/storage-buckets.sql -f respaldo/base/storage-politicas.sql
# Archivos: súbelos como hace el paso "Restaurar los archivos" de restaurar-respaldo.yml.
```

Al terminar hay que devolver esos permisos por omisión (`grant all` en lugar de `revoke all`) y verificar. Los pasos exactos están en `restaurar-respaldo.yml`; ese archivo es la referencia.

## 7. Registro de simulacros

| Fecha | Respaldo restaurado | Tamaño | Facturas / archivos | Tiempo total | Verificación | Quién |
|---|---|---|---|---|---|---|
| *(pendiente: primer simulacro)* | | | | | | |

## 8. Qué no se pudo verificar

Nada de este procedimiento se ha ejecutado. Riesgos concretos que el primer simulacro debe despejar:

- Que `pg_dump` 17 por el *Session pooler* pueda leer `auth.users`, `auth.identities` y `auth.mfa_factors` con el usuario `postgres`, y que esas filas se puedan insertar en un proyecto nuevo.
- Que restaurar el esquema `public` sobre un proyecto nuevo deje **los mismos permisos** que el original. Es el punto más delicado (un proyecto de Supabase da permisos amplios por omisión a cada tabla nueva); el flujo lo contrarresta y la verificación lo compara, pero no se ha visto pasar.
- Que las políticas del almacenamiento reconstruidas desde `pg_policies` sean idénticas.
- El tiempo real: depende sobre todo del número de archivos (se bajan y se suben de uno en uno). Si se acerca a las cuatro horas, hay que subirlos en paralelo.
- La sintaxis de los flujos solo se revisó a mano; GitHub la valida al subirlos.
