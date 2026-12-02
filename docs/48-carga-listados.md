# Carga de listados con 100 mil facturas (M4)

Tarea M4 de [14-lista-completa-de-tareas.md](14-lista-completa-de-tareas.md) (RNF-03).

**Criterio de aceptación:** las búsquedas y listados responden en menos de dos segundos con 100 mil facturas, medido con datos de prueba.

## Resultado en una línea

**Hoy no cumple.** Con 100 mil facturas, seis de las dieciocho consultas medidas tardan entre 5 y 26 segundos en la base de prueba local, y los índices no lo arreglan. La causa es la forma de las políticas de seguridad por fila, no la falta de índices. Con una propuesta de políticas equivalentes (medida aquí, **no aplicada**) todas quedan por debajo de 0.4 segundos. Falta medir en Supabase.

## 1. Qué se midió y con qué

- **Motor:** PGlite 0.5.16 (PostgreSQL 18.6 compilado a WebAssembly), en memoria, el mismo de `pruebas/aislamiento.test.mjs`. **PGlite no es Supabase:** corre en un solo hilo dentro de Node, sin red y sin la API de Supabase (PostgREST), y es una versión de Postgres más nueva que la de Supabase (15 o 17). Sirve para comparar y para encontrar consultas que recorren toda la tabla; los tiempos absolutos de Supabase serán otros (ver sección 6).
- **Equipo:** HP Victus 15, AMD Ryzen 5 8645HS (6 núcleos, 12 hilos), 16 GB de RAM, SSD NVMe de 1 TB, Windows 11 Home, Node 22.23.0.
- **Esquema:** todos los scripts de `supabase/` del 01 al 42 (43 archivos), y luego el 43.
- **Datos** (`pruebas/rendimiento/generar-facturas.sql`, inventados y repetibles): 40 clientes, 100,000 archivos, 100,000 facturas en 24 meses (960 periodos), 200,000 conceptos y 200,000 impuestos. 85 % recibidas de 3,000 proveedores; 3,018 facturas por revisar.
- **Cómo:** `pruebas/rendimiento/listados.mjs` ejecuta en SQL lo equivalente a cada consulta de `src/lib/datos.ts`, con el rol `authenticated` y la sesión de un administrador del despacho (es decir, **con RLS**, como en la aplicación). Mediana de tres corridas. Un listado paginado cuenta sus dos consultas (la página y el total).
- **Fecha:** 1 de diciembre de 2026. Resultado completo, con el plan de cada consulta: `pruebas/rendimiento/resultados/listados-2026-12-02-05-38-33.json`.

Para repetirlo: `node pruebas/rendimiento/listados.mjs --rls --guardar` (unos siete minutos).

## 2. Mediciones

Tiempos en milisegundos. Límite: 2,000.

| Consulta (función de `datos.ts`) | Filas | Sin el 43 | Con el 43 | Con el 43 y la propuesta de políticas |
|---|---|---|---|---|
| Bandeja: todas las pendientes con sus claves (`getFacturasPorRevisar`, paso 1) | 3,018 | **5,403** | **5,575** | 165 |
| Bandeja: lo mismo, con el tope de 1,000 filas de la API | 1,000 | **5,056** | **5,469** | 83 |
| Bandeja filtrada por cliente | 81 | 158 | 150 | 10 |
| Bandeja filtrada por emisor (`ilike`) | 1 | **5,048** | **6,490** | 54 |
| Bandeja filtrada por monto | 115 | **5,158** | **5,043** | 52 |
| Bandeja filtrada por periodo | 136 | 255 | 224 | 21 |
| Bandeja: facturas de 150 proveedores (`conteoPorContraparte`, un grupo) | 4,288 | 300 | 294 | 36 |
| Bandeja: datos completos de las 10 de la página (paso 4) | 10 | 6 | 6 | 36 |
| Búsqueda por folio fiscal completo (`buscarFacturasPorUuid`) | 1 | 1 | 1 | 3 |
| Búsqueda por fragmento del folio | 1 | **5,422** | **5,522** | 48 |
| Búsqueda por fragmento del folio dentro de un cliente | 2 | 153 | 144 | 4 |
| Archivos de un cliente, página 1 y total (`getArchivos`) | 10 | 328 | 139 | 7 |
| Archivos de un cliente, última página y total | 10 | 511 | 459 | 34 |
| Archivos de un cliente con error, página 1 y total | 10 | 297 | 151 | 11 |
| Facturas de un periodo, página 1 y total (`getPeriodoCliente`) | 10 | 17 | 15 | 6 |
| Periodos de un cliente con sus facturas (`getPeriodosCliente`) | 24 | 178 | 145 | 10 |
| Clientes con sus contadores (`getClientes`, vista `resumen_cliente`) | 40 | **5,576** | **5,705** | 85 |
| Claves en uso, página 1 y total (`getClavesEnUso`, vista `claves_en_uso`) | 8 | **25,040** | **25,807** | 356 |

En negritas, lo que no cumple. **Cumplen 12 de 18 sin cambios y 18 de 18 con la propuesta**, siempre en PGlite.

## 3. Por qué: las políticas llaman una función por cada fila

Las políticas de lectura son de la forma `cliente_es_mio(cliente_id) and es_personal()`. Son correctas, pero Postgres las evalúa **fila por fila**: cada llamada ejecuta una función que a su vez consulta `clientes` y `usuario`. El plan de la bandeja lo muestra:

```
Seq Scan on factura f (actual rows=3018 loops=1)
  Filter: (cliente_es_mio(cliente_id) AND es_personal() AND (estado_revision = 'por_revisar'))
  Rows Removed by Filter: 96982
  Buffers: shared hit=888744
```

Recorre las 100 mil facturas y llama las dos funciones en cada una, aunque solo 3,018 estén pendientes. En conceptos es peor (`factura_es_mia` llama a `cliente_es_mio`), y por eso «claves en uso» tarda 25 segundos.

**Por qué los índices no lo evitan.** Con RLS, Postgres solo deja que un filtro del usuario se adelante a la política (y por tanto use un índice) si su operador es «a prueba de fugas» (*leakproof*). La igualdad de texto, de UUID y las comparaciones de fecha lo son; la igualdad de un tipo enumerado (`estado_revision = 'por_revisar'`), `like`/`ilike` y las comparaciones de `numeric` **no**. Por eso:

- Las consultas que filtran por cliente, periodo, folio completo o RFC exacto usan su índice y son rápidas.
- Las que filtran solo por estado, por texto parcial o por monto recorren la tabla completa, con las funciones en cada fila.

Se probaron además un índice por `(estado_revision, emitido_en)`, uno por clave de producto y cuatro de trigramas (`pg_trgm`) para `like`: el planificador **no usó ninguno**, así que se quitaron del script 43.

## 4. Script 43: los índices que sí se usan

[`supabase/43-indices-listados.sql`](../supabase/43-indices-listados.sql):

| Índice | Consulta | Efecto medido |
|---|---|---|
| `archivo (cliente_id, recibido_en desc, id)` | Archivos de un cliente | Página 1: de 328 a 139 ms (ya no ordena los 2,500 archivos del cliente; lo que queda es contar el total) |
| `factura (uuid_fiscal)` | Folio fiscal completo sin elegir cliente | En PGlite no se nota: Postgres 18 sabe «saltar» por el índice `(cliente_id, uuid_fiscal)`. Postgres 15 y 17 (Supabase) no, y sin este índice recorrerían la tabla |
| `factura (rfc_emisor, relacion)` y `factura (rfc_receptor, relacion)` | «Primera factura de este proveedor» | El plan lo usa (`Bitmap Index Scan on factura_emisor_idx`); antes no había índice por RFC |

El script solo crea índices: no cambia datos ni permisos. La prueba de aislamiento (`pruebas/aislamiento.test.mjs`) pasa completa (11 de 11) con el script 43 cargado.

## 5. Propuesta para cumplir (no aplicada): políticas sin una función por fila

[`pruebas/rendimiento/propuesta-rls-rapida.sql`](../pruebas/rendimiento/propuesta-rls-rapida.sql). No está en `supabase/` porque cambia políticas de seguridad y debe revisarla quien lleva el aislamiento (G1).

La idea: calcular **una vez por consulta** la lista de clientes del usuario, con la misma función `cliente_es_mio`, y comparar cada fila contra esa lista:

| Hoy | Propuesta |
|---|---|
| `cliente_es_mio(cliente_id)` | `cliente_id in (select public.mis_clientes())` |
| `es_personal()`, `mi_despacho()` | `(select public.es_personal())`, `(select public.mi_despacho())` |
| `factura_es_mia(factura_id)` | existe la factura y su cliente está en `mis_clientes()` |
| `concepto_es_mio(concepto_id)` | existe el concepto, su factura, y su cliente está en `mis_clientes()` |

Solo toca las políticas de **lectura** de `factura`, `archivo`, `periodo`, `concepto` e `impuesto`. Las de crear, editar y borrar quedan igual.

Lo que se comprobó de la propuesta:

- Las 18 consultas devuelven **el mismo número de filas** con y sin ella (el script de medición falla si no).
- En una copia del proyecto con la propuesta agregada como script 44, las pruebas de aislamiento que revisan datos (nadie de A ve, cambia, borra, crea ni mueve datos de B; sin sesión no se ve nada; A sigue trabajando normal) **pasan igual**. La única prueba nueva en rojo es la lista de funciones revisadas, que detecta `mis_clientes` a propósito: exige que alguien la revise y la agregue.

Lo que **no** se comprobó: que el número de filas igual signifique las mismas filas para todos los roles (contador con clientes asignados, auxiliar, rol cliente del portal), ni su efecto en Supabase. Por eso es propuesta y no script.

## 6. Otros hallazgos de la medición

1. **La bandeja pide todas las pendientes de una vez** (`getFacturasPorRevisar`, paso 1) para ordenarlas por prioridad en el servidor. La API de Supabase devuelve **1,000 filas como máximo** por petición (ajuste *Max rows* del proyecto): con más de 1,000 facturas por revisar, la bandeja ordenaría y contaría solo las primeras 1,000, sin avisar. Con los datos de prueba hay 3,018.
2. **«Primera factura de este proveedor»** (`conteoPorContraparte`) trae todas las facturas de los proveedores de las pendientes, en grupos de 150 RFC: un grupo devolvió 4,288 filas (también topa en 1,000) y con 3,018 pendientes son unos trece grupos. Conviene que la base cuente (`group by`) en lugar de traer las filas.
3. **`claves_en_uso` y `resumen_cliente`** recorren todos los conceptos y todos los archivos del despacho en cada visita.
4. Contar el total exacto de un listado (`count: "exact"`) cuesta más que traer la página.

Los puntos 1 y 2 no son de rendimiento sino de resultados incompletos con muchos pendientes; quedan anotados para quien lleva la bandeja.

## 7. Medición en Supabase (pendiente)

No había credenciales de Supabase al hacer esta medición. Para cerrar M4:

1. Crea un proyecto de Supabase **de pruebas** e instálalo con el [manual](07-manual-instalacion.md) (todos los scripts y tu usuario).
2. En el SQL Editor ejecuta `pruebas/rendimiento/generar-facturas.sql` (uno a tres minutos; si el editor corta por tiempo, con `psql`).
3. Apunta la aplicación a ese proyecto (`.env.local`) y arráncala.
4. Con las herramientas del navegador (F12 > Red), mide el tiempo de respuesta de cada pantalla, tres veces cada una, entrando como contador:

   | Pantalla | Acción | Tiempo (ms) | Cumple |
   |---|---|---|---|
   | `/bandeja` | Abrir | | |
   | `/bandeja` | Filtrar por emisor | | |
   | `/bandeja` | Filtrar por monto | | |
   | `/bandeja` | Buscar un folio completo | | |
   | `/bandeja` | Buscar un fragmento del folio | | |
   | `/clientes` y `/dashboard` | Abrir | | |
   | `/clientes/[clienteId]` | Abrir; ir a la última página de archivos | | |
   | `/clientes/[clienteId]` | Abrir un periodo | | |
   | `/claves` | Abrir | | |

5. Para ver el plan de una consulta lenta, en el SQL Editor (que corre sin RLS) hay que ponerse en el lugar del usuario:

   ```sql
   begin;
   select set_config('request.jwt.claims', '{"sub":"ID-DE-TU-USUARIO","role":"authenticated","aal":"aal2"}', true);
   set local role authenticated;
   explain (analyze, buffers)
     select id from public.factura where estado_revision = 'por_revisar' order by emitido_en desc;
   rollback;
   ```

6. Al terminar: `pruebas/rendimiento/borrar-facturas.sql`, o borra el proyecto de pruebas.

Qué esperar: Postgres nativo ejecuta estas funciones varias veces más rápido que PGlite, así que los 5 segundos de aquí serán menos allá; pero el costo sigue creciendo con cada factura del despacho, y a eso se suman la red y la API. No hay base para afirmar que cumple hasta medirlo.

## 8. Qué no se pudo verificar

- **Nada se midió en Supabase.** Todos los tiempos son de PGlite en una laptop.
- El SQL medido es una traducción a mano de lo que arma la API de Supabase a partir de `datos.ts`; puede diferir en detalles del que PostgREST genera.
- Se midió con un administrador que ve los 40 clientes. No se midió un contador con pocos clientes asignados ni el rol cliente.
- El beneficio del índice por `uuid_fiscal` no se pudo observar aquí (PGlite es Postgres 18); se deduce de cómo planifican Postgres 15 y 17.
- `generar-facturas.sql` y `borrar-facturas.sql` solo se ejecutaron en PGlite, no en el SQL Editor de Supabase (apagan los disparadores con `session_replication_role`, que en Supabase requiere el usuario `postgres`).
- No se midieron `/resumen` ni las exportaciones: M4 pide listados y búsquedas.
