# Faltantes, aviso al cliente, anomalías y lista 69-B: criterios

Tareas I1, I2, I3 y F3 de `docs/14-lista-completa-de-tareas.md`. Este documento dice **qué criterio se tomó** y **dónde se cambia**. Todo lo que aquí se describe son avisos para el contador: nada bloquea, aprueba ni excluye facturas.

## 1. Faltantes (I1)

El contador aún no define qué es un «faltante». Mientras tanto se usa este criterio por defecto:

| Tipo | Qué es | Cuándo desaparece |
|---|---|---|
| `pdf_sin_xml` | Factura leída de un PDF cuyo XML no ha llegado. | Al subir el XML: reemplaza a la lectura del PDF (RN-04). |
| `relacionado_sin_original` | Un CFDI del cliente (nota de crédito, sustitución, aplicación de anticipo…) relaciona a otro cuyo folio fiscal no está en el repositorio del cliente. | Al subir el original (o si ya estaba en el repositorio por otro camino). |
| `ppd_sin_pago` | Factura PPD sin complemento de pago. La detecta el módulo de pagos (vista `ppd_sin_complemento`, script 30). | Al subir el complemento de pago. |

Reglas comunes:

- Las facturas **excluidas** (canceladas, duplicadas, rechazadas) no generan faltantes.
- Si varios CFDI relacionan al mismo original, cuenta **una vez** por cliente.
- Un PDF o una foto que no se pudo leer como factura **no** es un faltante (no se sabe qué factura es): va en el aviso al cliente como archivo ilegible (sección 2).

**Dónde se cambia**

- Encender, apagar o ajustar un criterio: `CRITERIO_FALTANTES` en `src/lib/faltantes.ts` (`pdfSinXml`, `relacionadoSinOriginal`, `ppdSinPago`, `incluirExcluidas`, `tiposRelacion`).
- Agregar un criterio nuevo: escribe un **detector** y añádelo a la lista `DETECTORES` de `src/lib/faltantes-datos.ts`. Un detector es `{ nombre, detectar(supabase, clienteId?) }` y devuelve objetos `Faltante` (con `motivo` para el despacho y `paraCliente` para el aviso). El tablero, la lista del cliente y el aviso lo toman solos. Agrega su etiqueta en `ETIQUETA_FALTANTE`.
- Si un detector falla (por ejemplo, falta ejecutar su script SQL), los demás siguen y la pantalla avisa que la cuenta está incompleta.

**Dónde se ve:** tablero (`/dashboard`): tarjeta «Faltantes» y columna por cliente; el número abre `/clientes/<id>/faltantes`, con la lista y el motivo de cada uno.

**Límite conocido:** cada detector lee hasta 1000 filas por consulta (tope de Supabase), salvo el de PPD, que pagina.

## 2. Aviso al cliente (I2)

El aviso se arma al momento con los faltantes del cliente y sus archivos ilegibles. Texto en `src/lib/avisos.ts` (`redactarAviso`).

- **Sin notas internas (RN-08):** el aviso solo usa el texto `paraCliente` de cada faltante y frases fijas para los archivos. Nunca lleva el motivo técnico del error, categorías, sugerencias ni identificadores internos.
- **Archivo ilegible** (`ilegibleParaCliente`): archivo con error **y sin factura**, o PDF/foto guardado para revisión sin factura leída. No van: los archivos con factura (por ejemplo, una cancelada), los duplicados y los PDF reemplazados por su XML (no son asunto del cliente).
- **Envío:** aún no hay servicio de correo saliente. La pantalla ofrece copiar el texto, abrirlo en el programa de correo (`mailto:`) o en WhatsApp. En esos enlaces el texto se recorta a 1,800 caracteres por líneas completas; «Copiar» lleva el texto entero. La tabla `clientes` no guarda correo ni teléfono, así que el destinatario se elige al mandar.
- **Bitácora:** cada vez que se copia o se abre queda la acción `aviso_cliente` con el cliente, el medio y cuántos faltantes e ilegibles llevaba. Dice «generó», no «envió»: el sistema no sabe si la persona lo mandó.
- **Quién:** administrador y contador. El auxiliar ve la lista, no el aviso.
- **Para conectar un proveedor de correo:** `enviarAviso(aviso, destino, proveedor)` en `src/lib/avisos.ts`. Hoy se llama sin proveedor desde `src/app/clientes/[clienteId]/faltantes/acciones.ts`; al pasarle un `ProveedorCorreo` (`enviar({ para, asunto, texto })`) y el correo del cliente, lo manda y la bitácora registra el medio `proveedor`.

## 3. Anomalías (I3)

Reglas en `src/lib/anomalias.ts`; parámetros en `CRITERIO_ANOMALIAS`. Aparecen en la bandeja de revisión (en la fila) y en la revisión y el detalle de la factura, cada una con su motivo. No se guardan: se calculan al abrir la pantalla.

### 3.1 Monto atípico para ese proveedor

- Se compara el total con las **otras facturas no excluidas** del mismo cliente, misma contraparte (el emisor en recibidas; el receptor en emitidas), mismo sentido, misma moneda y tipo Ingreso.
- **Mínimo de historial: 5 facturas.** Con menos, no se opina (la primera factura de un proveedor ya sale como prioridad alta en la bandeja).
- Medidas robustas: **mediana** y **desviación absoluta mediana (MAD)**. Una factura rara en el historial no ensancha el rango, como pasaría con promedio y desviación estándar.
  - `dispersión = max(1.4826 × MAD, 10 % de la mediana)`
  - Es atípico si `|total − mediana| > 3 × dispersión`.
- El piso del 10 % evita alertas por centavos con proveedores que siempre cobran lo mismo (renta, internet): con ellos se alerta cuando el monto cambia **más de 30 %**.
- Alerta hacia arriba y hacia abajo; el motivo dice la mediana y el rango habitual.

### 3.2 Factura repetida con otro UUID

Otra factura no excluida del mismo cliente con el **mismo emisor, receptor, total (al centavo), moneda y tipo**, **otro folio fiscal** y fecha de emisión a **3 días o menos**. Se avisa en las dos. Una renta mensual por el mismo importe no alerta (30 días de diferencia).

### 3.3 Pago en efectivo por encima del límite

Factura **recibida**, de tipo Ingreso, en **pesos**, con **forma de pago 01 (efectivo)** y total **mayor** que el límite del despacho. El límite por defecto es **$2,000.00** (LISR, art. 27, fracc. III) y lo cambia el administrador en `/configuracion`; se guarda en `configuracion_despacho` (script 37) y el cambio queda en la bitácora. En otra moneda no se evalúa (habría que convertir con el tipo de cambio). Las emitidas no se evalúan: el límite fiscal es para la deducción de quien paga.

## 4. Lista 69-B del SAT (F3)

- **Fuente:** `http://omawww.sat.gob.mx/cifras_sat/Documents/Listado_Completo_69-B.csv` (se cambia con la variable de entorno `SAT_URL_LISTA_69B`).
- **Formato confirmado** con el archivo oficial (corte al 31 de diciembre de 2025, 14,234 filas): Latin-1, separado por comas; fila 1 «Información actualizada al …» (de ahí sale la fecha de la lista), fila 2 título, fila 3 encabezados (`No, RFC, Nombre del Contribuyente, Situación del contribuyente, …`). Situaciones: Presunto, Desvirtuado, Definitivo, Sentencia Favorable. El lector (`src/lib/lista-69b.ts`) busca la fila de encabezados y las columnas por nombre, tolera UTF-8, otro separador y celdas con saltos de línea.
- Las filas con RFC `XXXXXXXXXXXX` (información suprimida por orden judicial; 91 en ese archivo) no se importan. Si un RFC viene repetido (89 en ese archivo), se queda su **última** fila.
- **Importación:** el administrador, en `/configuracion`, sube el CSV o pulsa «Descargar del SAT e importar». La lista del despacho se reemplaza completa (script 36). Cada despacho tiene su copia.
- **Aviso en la factura** (revisión y detalle): si el **emisor** está en la lista, aparece un aviso con su situación y la fecha de corte de la lista. Está redactado como revisión, no como acusación («No es una conclusión sobre esta factura…»); para Desvirtuado y Sentencia Favorable dice que la situación fue aclarada y que es solo referencia.
- La lista no se actualiza sola: hay que importarla de nuevo (el SAT la actualiza varias veces al año). La pantalla muestra la fecha de corte cargada.

## 5. Pruebas

`node --test pruebas/faltantes.test.mjs pruebas/avisos.test.mjs pruebas/anomalias.test.mjs pruebas/lista-69b.test.mjs pruebas/configuracion-sql.test.mjs pruebas/sat.test.mjs`

Para probar el lector contra el archivo oficial: `LISTA_69B_REAL="ruta/Listado_Completo_69-B.csv" node --test pruebas/lista-69b.test.mjs`.
