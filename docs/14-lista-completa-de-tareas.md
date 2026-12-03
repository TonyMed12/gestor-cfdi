# Lista completa de tareas del sistema

Corte: **23 de noviembre de 2026**. Entrega de avance: **4 de diciembre de 2026**.

Este documento describe el sistema como lo pide el cliente (un despacho contable), con todas las tareas que faltan y las que hay que probar. Cada tarea trae qué se pide, cómo se sabe que está terminada, qué depende de qué y dónde está en el código. Para desarrollar una tarea con IA, copia su bloque completo y pídele a la IA que lo implemente, respetando el criterio de aceptación.

## Cómo usar este documento

1. Elige una tarea cuyas **dependencias** ya estén terminadas.
2. Lee la sección **Archivos** para ubicar el código. Si está vacía, es nueva.
3. Desarrolla con IA usando el bloque completo como instrucción.
4. Pruébala en pantalla con datos reales antes de marcarla como terminada.
5. Actualiza su estado en la tabla de la sección 1 y avisa al equipo.

**Tamaño:** S = un día o menos. M = de uno a tres días. L = más de tres días.

**Estados:** Pendiente, Por probar (construido, sin prueba en pantalla), Listo (probado en parte o completo).

## 0. Descripción del sistema (visión del cliente)

El despacho lleva las cuentas de varios clientes. Cada cliente tiene un repositorio con sus facturas (CFDI). El sistema:

1. **Recibe** facturas en XML, PDF, imágenes o ZIP, desde la bandeja de entrada, desde la ficha del cliente o desde un enlace que el cliente usa sin cuenta.
2. **Lee y valida** cada factura: datos del comprobante, sumas, UUID único y estado ante el SAT.
3. **Reparte** cada factura al repositorio del emisor o receptor que sea cliente del despacho (RFC).
4. **Clasifica** cada concepto en una categoría contable, por este orden: clave asignada a mano, regla por emisor, regla base por palabra clave, sugerencia por división de la clave, y por último "sin clasificar".
5. **Presenta** las facturas pendientes en una bandeja ordenada por prioridad, donde el contador **aprueba, corrige o rechaza**. Nada queda firme sin aprobación humana.
6. **Resume** por cliente y periodo: ingresos, gastos, IVA trasladado y acreditable, retenciones, por categoría. Las facturas canceladas, duplicadas o por confirmar no entran.
7. **Exporta** el resumen y el detalle, y **cierra** el periodo con registro de cualquier cambio posterior.
8. **Registra** en una bitácora quién subió, corrigió, aprobó o exportó cada documento.

**Roles:** administrador (crea usuarios, asigna clientes, ve la bitácora), contador (clasifica, aprueba, cierra periodos), auxiliar (captura y consulta, sin aprobar), cliente (sube archivos y ve el estado, sin notas internas ni sugerencias).

**Reglas de negocio fijas (RN):** una factura cancelada no entra a ningún resumen; un UUID solo existe una vez por cliente; una factura recibida solo va al cliente cuyo RFC es el receptor; el XML prevalece sobre el PDF; nada automático es definitivo sin aprobación; una factura por confirmar no entra a los resúmenes; un periodo cerrado solo cambia con registro del motivo; el cliente no ve sugerencias ni notas internas.

---

## 1. Tabla de estado

| Paquete | Tareas | Listas o por probar | Pendientes |
|---|---|---|---|
| A. Clasificación y catálogo | A1 a A8 | 8 | 0 |
| B. Búsqueda y filtros | B1 a B4 | 4 | 0 |
| C. Periodos y resumen | C1 a C10 | 10 | 0 |
| D. Exportación y cierre | D1 a D7 | 7 | 0 |
| E. Lectura y validación | E1 a E9 | 9 | 0 |
| F. Consulta al SAT | F1 a F3 | 3 | 0 |
| G. Seguridad y accesos | G1 a G9 | 9 | 0 |
| H. Clientes, usuarios y roles | H1 a H3 | 3 | 0 |
| I. Tablero, bandeja y anomalías | I1 a I3 | 3 | 0 |
| J. Enlace del cliente y correo | J1 a J2 | 2 | 0 |
| K. Inteligencia artificial (opcional) | K1 a K4 | 0 | 0 (descartado: no se usará IA) |
| L. Despliegue y operación | L1 a L7 | 6 | 0 (L6 descartada con el paquete K) |
| M. Calidad y pruebas | M1 a M6 | 5 | 1 (M5) |
| N. Documentación | N1 a N3 | 3 | 0 |

Actualizado el 25 de noviembre de 2026: 35 tareas listas y probadas en pantalla en la rama `avance-tareas` (A1 a A8, B1 a B4, C1 a C8, C10, D1 a D4, D6, D7, G1, G4, G5, G6, G7, G9, H2 y H3). Cada una está marcada con ✅ **Listo** y su commit en la sección 2. F2 es la misma tarea que C8.

Actualizado el 2 de diciembre de 2026 (rama `pendientes-y-diseno`): quedaron **por probar** (construidas, con pruebas automáticas, sin prueba en pantalla ni contra Supabase real) estas 36 tareas: C9, D5, E1 a E9, F1, F3, G2, G3, G8, H1, I1 a I3, J1, J2, L1 a L5, L7, M1 a M4, M6 y N1 a N3. Ninguna pasa a **Listo** hasta ejecutar los scripts SQL 27 al 43 y probarla en pantalla. Se descartaron K1 a K4 y L6 (el dueño decidió no usar IA). Sigue pendiente M5, que hace el equipo. El detalle de lo que falta, las decisiones abiertas y los defectos conocidos está en [50-pendientes.md](50-pendientes.md). En la sección 2, los bloques de estas tareas conservan su texto original y no llevan marca.

---

## 2. Tareas

### Paquete A. Clasificación y catálogo

**A1. Revisar las claves en uso y corregir las mal clasificadas** (S) — ✅ **Listo** (commit `629cc6d`)
- **Qué pide el cliente:** las claves de sus facturas deben tener la categoría correcta. Hoy algunas salen mal por la sugerencia de división o por las reglas base.
- **Aceptación:** la pantalla Claves del SAT muestra todas las claves usadas; cada una tiene categoría revisada; las que se corrigieron quedan asignadas a mano.
- **Depende de:** nada.
- **Archivos:** `frontend/src/app/claves/`, `frontend/src/lib/reglas-base-claves.ts`, `frontend/src/lib/categorias-por-defecto.ts`.

**A2. Corregir las 430 reglas base que no tengan sentido contable** (M) — ✅ **Listo** (commit `9ed5e6f`)
- **Qué pide el cliente:** las reglas base por palabra clave deben ser correctas. Hay que revisar una por una.
- **Aceptación:** cada regla base tiene una categoría justificada; las incorrectas se corrigen en el archivo o se quitan; se documenta el criterio.
- **Depende de:** A1 (para saber qué claves importan).
- **Archivos:** `frontend/src/lib/reglas-base-claves.ts`, `scripts/categorias-claves-propuestas.json`.

**A3. Reclasificar las facturas pendientes al cambiar una clave** (S, por probar) — ✅ **Listo** (commit `733accf`)
- **Qué pide el cliente:** al asignar o cambiar una clave en Claves del SAT, todas las facturas pendientes del despacho deben actualizarse. Las aprobadas conservan su categoría.
- **Aceptación:** cambiar una clave actualiza la categoría de las pendientes; las aprobadas no cambian; se prueba con al menos tres facturas.
- **Depende de:** nada.
- **Archivos:** `frontend/supabase/16-aprobacion-clasificacion.sql` (triggers), `frontend/src/lib/datos.ts`.

**A4. Asignar categoría a varias claves a la vez** (S) — ✅ **Listo** (commit `a196b44`)
- **Qué pide el cliente:** para bajar la intervención del contador, debe poder seleccionar varias claves y asignarles una categoría en un solo paso.
- **Aceptación:** la pantalla Claves del SAT permite seleccionar varias claves, elegir categoría y guardar; todas quedan asignadas y el cambio se refleja en las pendientes.
- **Depende de:** A3.
- **Archivos:** `frontend/src/app/claves/`.

**A5. Mostrar cuántas facturas afecta cada clave** (S) — ✅ **Listo** (commit `d64baba`)
- **Qué pide el cliente:** antes de cambiar una clave, el contador debe ver cuántas facturas pendientes y aprobadas usan esa clave.
- **Aceptación:** cada fila de Claves del SAT muestra dos números: pendientes y aprobadas.
- **Depende de:** A3.
- **Archivos:** `frontend/src/app/claves/`, `frontend/src/lib/datos.ts` (`getClavesEnUso`).

**A6. Aprobación en lote desde la bandeja** (M) — ✅ **Listo** (commit `a87b6c0`)
- **Qué pide el cliente:** poder marcar varias facturas y aprobarlas juntas, para no aprobar una por una.
- **Aceptación:** la bandeja permite seleccionar varias facturas; "Aprobar seleccionadas" aprueba todas las que tengan todos sus conceptos clasificados; las que no, se reportan sin aprobar; cada aprobación queda en la bitácora.
- **Depende de:** nada.
- **Archivos:** `frontend/src/app/bandeja/page.tsx`, `frontend/src/app/revision/[facturaId]/acciones.ts`.

**A7. Deducibilidad por factura** (M) — ✅ **Listo** (commit `7f97002`)
- **Qué pide el cliente:** además de la marca por categoría, el contador debe poder marcar una factura como deducible o no deducible, y que esa marca sea la que usa el resumen.
- **Aceptación:** en la revisión hay un selector de deducible; el valor se guarda por factura y se usa en el cálculo del IVA acreditable y de las deducciones.
- **Depende de:** C3 (para que el resumen lo use).
- **Archivos:** tabla `factura` (nueva columna), `frontend/src/app/revision/[facturaId]/RevisionClient.tsx`.

**A8. Probar el historial de reclasificaciones** (S, por probar) — ✅ **Listo** (commit `2833200`)
- **Qué pide el cliente:** cada cambio de categoría debe quedar con la categoría anterior, la nueva, la fecha y quién lo hizo.
- **Aceptación:** corregir una factura muestra el historial en la revisión con los cuatro datos.
- **Depende de:** nada.
- **Archivos:** `frontend/src/app/revision/[facturaId]/RevisionClient.tsx`, tabla `clasificacion_historial`.

### Paquete B. Búsqueda y filtros

**B1. Buscar por folio fiscal (UUID)** (M) — ✅ **Listo** (commit `a83899a`)
- **Qué pide el cliente:** un campo que encuentre una factura por su UUID, completo o parcial, en la bandeja y en el repositorio del cliente. Los programas de contabilidad lo ofrecen y el despacho lo espera.
- **Aceptación:** con el UUID completo, la factura aparece en menos de 2 segundos (RNF-03); con un fragmento, aparecen las coincidencias; el resultado lleva a su detalle.
- **Depende de:** nada.
- **Archivos:** `frontend/src/app/bandeja/page.tsx`, `frontend/src/app/clientes/[clienteId]/page.tsx`, `frontend/src/lib/datos.ts`.

**B2. Filtros generales** (M) — ✅ **Listo** (commit `0fa8052`)
- **Qué pide el cliente:** filtrar por cliente, periodo, emisor, receptor, tipo de comprobante, estado y monto (RF-08).
- **Aceptación:** cada filtro funciona por separado y combinado; los resultados se pueden ordenar.
- **Depende de:** B4 (paginación) para listas grandes.
- **Archivos:** `frontend/src/app/bandeja/page.tsx`, `frontend/src/app/clientes/[clienteId]/page.tsx`.

**B3. Buscar por RFC o nombre del emisor** (S) — ✅ **Listo** (commit `a05342e`)
- **Qué pide el cliente:** escribir un RFC o parte del nombre del proveedor y ver sus facturas.
- **Aceptación:** la búsqueda devuelve las facturas del RFC o del nombre; funciona en mayúsculas y minúsculas.
- **Depende de:** B2.
- **Archivos:** `frontend/src/lib/datos.ts`.

**B4. Paginación de listados** (M) — ✅ **Listo** (commit `a82802a`)
- **Qué pide el cliente:** las listas de la bandeja y de las facturas deben responder rápido aun con muchas facturas (RNF-03: menos de 2 segundos en el percentil 95, con 100 mil facturas por despacho).
- **Aceptación:** las listas muestran de 50 en 50 con navegación; la consulta no trae todas las filas de una vez.
- **Depende de:** nada.
- **Archivos:** `frontend/src/lib/datos.ts` (`getFacturasPorRevisar`, `getClavesEnUso`).

### Paquete C. Periodos y resumen (núcleo de la PMV)

**C1. Modelo de periodos por cliente** (M) — ✅ **Listo** (commit `5a6fac4`)
- **Qué pide el cliente:** cada cliente tiene periodos mensuales. Cada factura se asigna al periodo de su fecha de emisión (RF-39, S3-09).
- **Aceptación:** existe la tabla de periodos por cliente; cada factura tiene su periodo; no se crean periodos duplicados por mes.
- **Depende de:** nada.
- **Archivos:** tabla `periodo` (ya existe en el esquema, revisar), `frontend/supabase/`.

**C2. Pantalla de periodos por cliente** (M) — ✅ **Listo** (commit `858e9c3`)
- **Qué pide el cliente:** ver la lista de periodos de un cliente, con su estado (abierto o cerrado) y el número de facturas en cada uno.
- **Aceptación:** la pantalla lista los periodos y permite entrar a cada uno; muestra el estado y el conteo.
- **Depende de:** C1.
- **Archivos:** nueva ruta bajo `frontend/src/app/clientes/[clienteId]/`.

**C3. Cálculo del resumen por cliente y periodo** (L) — ✅ **Listo** (commit `3df88f9`)
- **Qué pide el cliente:** para un cliente y un periodo: ingresos (facturas emitidas), gastos (facturas recibidas), IVA trasladado, IVA acreditable, retenciones, todo agrupado por categoría. Solo cuentan las facturas aprobadas, no canceladas ni duplicadas (RN-01, RN-02, RN-06).
- **Aceptación:** las cifras coinciden con un cálculo manual sobre un conjunto conocido de facturas (ver C7).
- **Depende de:** C1, A7 (deducibilidad).
- **Archivos:** `frontend/src/app/resumen/page.tsx` (hoy usa datos de prueba), `frontend/src/lib/datos.ts`, `frontend/src/lib/mock-data.ts` (a retirar).

**C4. Regla del IVA acreditable** (M) — ✅ **Listo** (commit `577834e`)
- **Qué pide el cliente:** el IVA acreditable solo cuenta cuando la factura es recibida, el gasto es deducible y el IVA está trasladado a una tasa válida. Las facturas con exención no generan IVA acreditable.
- **Aceptación:** la regla está escrita en una sola función, con casos de prueba (exento, tasa cero, no deducible).
- **Depende de:** A7, C3.
- **Archivos:** `frontend/src/lib/` (nuevo módulo de cálculo).

**C5. Facturas excluidas con motivo en el resumen** (S) — ✅ **Listo** (commit `2f2b38a`)
- **Qué pide el cliente:** el resumen muestra cuántas facturas quedan fuera y por qué (cancelada, duplicada, por confirmar, excluida por sumas) (RF-40, S3-11).
- **Aceptación:** el resumen tiene una sección con el conteo y el motivo de cada exclusión; el número cuadra con el total de facturas del periodo.
- **Depende de:** C3.
- **Archivos:** `frontend/src/app/resumen/page.tsx`.

**C6. Selector de cliente y periodo en el resumen** (S) — ✅ **Listo** (commit `d06a1cf`)
- **Qué pide el cliente:** elegir cliente y periodo en el resumen (S3-15).
- **Aceptación:** cambiar el cliente o el periodo recalcula el resumen; la URL conserva la selección.
- **Depende de:** C1, C3.
- **Archivos:** `frontend/src/app/resumen/page.tsx`.

**C7. Pruebas del cálculo con datos conocidos** (M) — ✅ **Listo** (commit `17f9c58`)
- **Qué pide el cliente:** antes de entregar, el cálculo debe probarse con facturas cuyo resultado se conoce de antemano (S3-14).
- **Aceptación:** existe un conjunto de prueba con su resultado esperado a mano; las pruebas automáticas comparan el resumen con ese resultado.
- **Depende de:** C3, C4.
- **Archivos:** `frontend/` (pruebas), conjunto de XML en `facturas2/` (fuera del repositorio) o en `frontend/pruebas/`.

**C8. Reconsulta al SAT del periodo abierto** (M) — ✅ **Listo** (commit `27b4bf1`)
- **Qué pide el cliente:** antes de cerrar, volver a consultar al SAT todas las facturas del periodo para detectar cancelaciones posteriores (RF-22, S3-12). Hoy solo se hace con el mes en curso.
- **Aceptación:** el botón consulta todas las facturas del periodo abierto (no del mes); las canceladas salen del resumen con motivo.
- **Depende de:** C1.
- **Archivos:** `frontend/src/app/clientes/[clienteId]/acciones.ts` (`reconsultarMesActual`).

**C9. Alerta de parcialidades sin complemento de pago** (M)
- **Qué pide el cliente:** si una factura es PPD (pago en parcialidades o diferido) y no tiene complemento de pago relacionado, avisar (RF-41, S3-13).
- **Aceptación:** la bandeja y el resumen marcan esas facturas; el aviso desaparece cuando llega el complemento.
- **Depende de:** E-paquete (lectura de complementos, RF-10).
- **Archivos:** `frontend/src/lib/cfdi.ts`, `frontend/src/app/bandeja/page.tsx`.

**C10. Resumen con detalle por categoría** (S) — ✅ **Listo** (commit `11991e2`)
- **Qué pide el cliente:** dar clic en una categoría del resumen y ver las facturas que la componen.
- **Aceptación:** cada categoría enlaza a la lista de sus facturas del periodo.
- **Depende de:** C3.
- **Archivos:** `frontend/src/app/resumen/page.tsx`, `frontend/src/app/clientes/[clienteId]/page.tsx`.

### Paquete D. Exportación y cierre

**D1. Exportar el resumen y el detalle a CSV** (S) — ✅ **Listo** (commit `fdc40cf`)
- **Qué pide el cliente:** descargar el resumen y el detalle de un periodo en CSV, para abrirlo en Excel (RF-42).
- **Aceptación:** el CSV tiene una fila por factura con sus conceptos y categorías; las cifras cuadran con el resumen; los acentos se ven bien en Excel.
- **Depende de:** C3.
- **Archivos:** nueva ruta de exportación en `frontend/src/app/resumen/`.

**D2. Exportar a Excel (.xlsx)** (M) — ✅ **Listo** (commit `fdc40cf`)
- **Qué pide el cliente:** el mismo contenido de D1 en un libro de Excel con hojas para resumen y detalle (RF-42).
- **Aceptación:** el archivo abre sin errores; las hojas y los totales cuadran con el resumen.
- **Depende de:** D1.
- **Archivos:** nueva ruta de exportación.

**D3. Exportar el resumen a PDF** (M) — ✅ **Listo** (commit `1492bbe`)
- **Qué pide el cliente:** un PDF legible del resumen del periodo, con encabezado del cliente y del periodo (RF-42).
- **Aceptación:** el PDF muestra el resumen por categoría y las excluidas; se imprime en una o dos hojas.
- **Depende de:** C3, C5.
- **Archivos:** nueva ruta de exportación.

**D4. Cerrar un periodo** (M) — ✅ **Listo** (commit `2957339`)
- **Qué pide el cliente:** al cerrar, el periodo deja de cambiar. Cualquier cambio posterior debe quedar registrado con su motivo (RF-43, RN-07).
- **Aceptación:** un periodo cerrado no permite aprobar, corregir ni mover facturas; si se intenta, pide motivo y queda en la bitácora.
- **Depende de:** C1, C3.
- **Archivos:** `frontend/src/app/revision/[facturaId]/acciones.ts`, tabla `periodo`.

**D5. Exportar y eliminar los datos de un cliente** (L)
- **Qué pide el cliente:** al terminar la relación, exportar todos los datos del cliente y luego eliminarlos, con confirmación (RF-50, RNF-14). Conservar cinco años cuando el cliente no lo pide (RNF-14).
- **Aceptación:** la exportación incluye facturas, archivos y resúmenes; la eliminación borra los datos del cliente y deja constancia en la bitácora.
- **Depende de:** D2, G1.
- **Archivos:** nueva ruta bajo `frontend/src/app/clientes/[clienteId]/`.

**D6. Registrar las exportaciones y el cierre en la bitácora** (S) — ✅ **Listo** (commit `f171d03`)
- **Qué pide el cliente:** quién exportó y quién cerró cada periodo, con fecha (RF-47).
- **Aceptación:** cada exportación y cierre aparece en la bitácora.
- **Depende de:** D1, D4.
- **Archivos:** `frontend/src/lib/bitacora.ts`.

**D7. Exportar la bitácora** (S) — ✅ **Listo** (commit `da346d5`)
- **Qué pide el cliente:** que el administrador descargue la bitácora en CSV (RF-47).
- **Aceptación:** el CSV tiene fecha, usuario, acción y factura; solo el administrador puede descargarlo.
- **Depende de:** nada.
- **Archivos:** `frontend/src/app/bitacora/page.tsx`.

### Paquete E. Lectura y validación

**E1. Validar cada XML contra el esquema oficial del CFDI 4.0** (L)
- **Qué pide el cliente:** el XML debe cumplir el esquema oficial del SAT (cfdv40.xsd y sus complementos). Lo que no cumpla se rechaza con un motivo claro (RF-19, S2-04).
- **Aceptación:** un XML con un atributo inválido se rechaza con el nombre del atributo; los XML de referencia pasan.
- **Depende de:** nada. Requiere descargar los XSD del SAT y elegir cómo validarlos.
- **Archivos:** `frontend/src/lib/cfdi.ts`.

**E2. Probar la lectura de CFDI relacionados** (S, por probar)
- **Qué pide el cliente:** una nota de crédito o una sustitución se relaciona con la factura original, y se ve cuando la original está o no en el repositorio (RF-12, S2-07).
- **Aceptación:** la factura muestra sus relaciones; al subir la original, el vínculo se completa.
- **Depende de:** nada.
- **Archivos:** `frontend/src/app/clientes/[clienteId]/archivos/[archivoId]/page.tsx`.

**E3. Probar la descompresión de ZIP** (S, por probar)
- **Qué pide el cliente:** subir un ZIP con varias facturas y que cada una se procese por separado (RF-02, S1-09).
- **Aceptación:** un ZIP con cinco XML crea cinco archivos; los no válidos se reportan.
- **Depende de:** nada.
- **Archivos:** `frontend/src/app/clientes/[clienteId]/SubirArchivos.tsx`.

**E4. Ampliar la lectura de PDF a más diseños** (L)
- **Qué pide el cliente:** leer la representación impresa de CFDI con varios conceptos, y con diseños distintos al actual (RF-13).
- **Aceptación:** un conjunto de al menos cinco PDF de distintos generadores se lee; los campos no encontrados aparecen como PENDIENTE.
- **Depende de:** nada.
- **Archivos:** `frontend/src/lib/pdf.ts`.

**E5. Leer PDF escaneados (sin texto)** (L)
- **Qué pide el cliente:** una factura escaneada o fotografiada debe leerse con OCR (RF-14).
- **Aceptación:** un escaneo legible se lee con UUID, RFC y total; un escaneo borroso queda por revisión.
- **Depende de:** E4.
- **Archivos:** `frontend/src/lib/ocr.ts`, `frontend/src/lib/pdf.ts`. Requiere convertir la página en imagen (librería nativa).

**E6. Confianza por campo y corrección al lado de la imagen** (L)
- **Qué pide el cliente:** cada campo leído de un PDF o escaneo muestra su nivel de confianza, y se puede corregir junto a la imagen original (RF-15, RF-18).
- **Aceptación:** los campos con baja confianza se marcan; el contador corrige; la corrección queda con autor y fecha.
- **Depende de:** E5.
- **Archivos:** `frontend/src/app/clientes/[clienteId]/archivos/[archivoId]/`.

**E7. Mejorar imágenes de baja calidad o avisar** (M)
- **Qué pide el cliente:** enderezar y mejorar la imagen; si la calidad no alcanza, avisar (RF-16).
- **Aceptación:** una foto torcida se endereza y se lee; una ilegible avisa con el motivo.
- **Depende de:** E5.
- **Archivos:** `frontend/src/lib/ocr.ts`.

**E8. Vincular el PDF con su XML por UUID** (S, por probar)
- **Qué pide el cliente:** cuando llega el XML de un PDF ya leído, el XML reemplaza la lectura del PDF y se usan sus datos (RF-17, RN-04).
- **Aceptación:** subir el XML después del PDF reemplaza la factura; el PDF queda como documento vinculado.
- **Depende de:** nada.
- **Archivos:** `frontend/src/app/clientes/[clienteId]/acciones.ts` (`reemplazarSiEsPdf`).

**E9. Probar el historial de procesamiento por archivo** (S, por probar)
- **Qué pide el cliente:** cada archivo muestra cada cambio de estado con su hora y motivo (RF-06, S2-12).
- **Aceptación:** el historial de un archivo muestra recibido, leyendo y el estado final, con su hora.
- **Depende de:** nada.
- **Archivos:** `frontend/src/app/clientes/[clienteId]/archivos/[archivoId]/page.tsx`.

### Paquete F. Consulta al SAT

**F1. Probar la consulta automática y los reintentos** (S, por probar)
- **Qué pide el cliente:** cada factura se consulta al subirla; si el SAT no responde, se reintenta (RF-21, S2-08).
- **Aceptación:** con el SAT apagado, la consulta reintenta tres veces y deja la factura sin consultar; con el SAT activo, el estado queda guardado con su fecha.
- **Depende de:** nada.
- **Archivos:** `frontend/src/lib/sat.ts`.

**F2. Consulta al SAT del periodo abierto** (ver C8). — ✅ **Listo** con C8 (es la misma tarea)

**F3. Alertar si el emisor está en las listas públicas del SAT (69-B)** (M)
- **Qué pide el cliente:** si el emisor aparece en las listas de contribuyentes con operaciones presuntamente inexistentes, avisar como revisión, no como acusación (RF-24, RN-02 de alertas).
- **Aceptación:** el aviso aparece en la factura con la fecha de la lista consultada.
- **Depende de:** fuente de datos oficial del SAT, descargable.
- **Archivos:** `frontend/src/lib/sat.ts`.

### Paquete G. Seguridad y accesos

**G1. Pruebas de aislamiento entre despachos** (M) — ✅ **Listo** (commit `3148912`)
- **Qué pide el cliente:** un usuario de un despacho no ve ni cambia datos de otro (RNF-08, S1-14). Es imprescindible antes de cualquier entrega.
- **Aceptación:** con dos despachos de prueba, se prueba cada tabla, cada archivo del almacenamiento y cada acción del servidor; ningún acceso cruzado funciona.
- **Depende de:** nada.
- **Archivos:** políticas RLS en `frontend/supabase/`, `frontend/src/app/`.

**G2. Verificación en dos pasos** (M)
- **Qué pide el cliente:** contadores y administradores entran con un segundo factor (RNF-09, S2-15).
- **Aceptación:** al entrar se pide el segundo factor; el administrador puede exigirlo por usuario.
- **Depende de:** nada.
- **Archivos:** `frontend/src/app/login/`, configuración de autenticación en Supabase.

**G3. Revisión de malware en los archivos subidos** (M)
- **Qué pide el cliente:** los archivos se revisan antes de guardarse (RNF-10).
- **Aceptación:** un archivo con código malicioso de prueba se rechaza y no se guarda.
- **Depende de:** nada. Requiere elegir el escáner.
- **Archivos:** `frontend/src/app/clientes/[clienteId]/acciones.ts`.

**G4. Revisar que las claves de servicios no lleguen al navegador** (S) — ✅ **Listo** (commit `6a13b20`)
- **Qué pide el cliente:** ninguna clave secreta aparece en el código que ve el navegador (RNF-11, S4-07).
- **Aceptación:** una búsqueda en el código del navegador no encuentra claves de servicio; se documenta la revisión.
- **Depende de:** nada.
- **Archivos:** todo `frontend/src/`.

**G5. Probar que la bitácora no se modifica** (S, por probar) — ✅ **Listo** (commit `724680b`)
- **Qué pide el cliente:** nadie, ni los usuarios, puede modificar ni borrar la bitácora (RNF-22, S1-05).
- **Aceptación:** un intento de modificar o borrar una fila falla para cualquier usuario de la aplicación.
- **Depende de:** nada.
- **Archivos:** tabla `bitacora` (permisos ya revocados en `02-esquema.sql`).

**G6. Protección contra abuso en el enlace del cliente** (S) — ✅ **Listo** (commit `6dedded`)
- **Qué pide el cliente:** el enlace y la contraseña no deben poder probarse sin límite desde varias direcciones.
- **Aceptación:** además del bloqueo por enlace, hay un límite por dirección IP; se prueba con repeticiones.
- **Depende de:** nada.
- **Archivos:** `frontend/src/app/enviar/[token]/acciones.ts`.

**G7. Probar los permisos del auxiliar** (S, por probar) — ✅ **Listo** (commit `302b99b`)
- **Qué pide el cliente:** el auxiliar captura y consulta, pero no aprueba, no cierra, no ve la bitácora ni cambia clientes (RF-46).
- **Aceptación:** cada acción prohibida falla con un mensaje claro; las permitidas funcionan.
- **Depende de:** nada.
- **Archivos:** `frontend/src/lib/` (permisos), páginas de cada módulo.

**G8. Vista del rol cliente** (M)
- **Qué pide el cliente:** el cliente sube archivos y ve el estado de los suyos, sin sugerencias de IA ni notas internas (RF-46, RN-08, S4-06).
- **Aceptación:** un usuario con rol cliente ve solo sus archivos y su estado; no ve clasificaciones internas.
- **Depende de:** G7.
- **Archivos:** `frontend/src/app/`, nueva ruta para el cliente.

**G9. Ocultar el enlace de envío a los auxiliares** (S) — ✅ **Listo** (commit `113ad1b`)
- **Qué pide el cliente:** solo administrador y contador deben ver el enlace de envío y la contraseña del cliente (RNF-08).
- **Aceptación:** un auxiliar no puede leer el token desde la base ni desde la página.
- **Depende de:** nada.
- **Archivos:** `frontend/supabase/13-enlace-envio.sql`, `frontend/supabase/14-clave-enlace.sql`.

### Paquete H. Clientes, usuarios y roles

**H1. Asignar clientes a cada contador** (M)
- **Qué pide el cliente:** el administrador asigna a cada contador los clientes que atiende; el contador solo ve los suyos (RF-45).
- **Aceptación:** un contador sin asignación no ve un cliente; al asignarlo, sí.
- **Depende de:** G1.
- **Archivos:** `frontend/src/app/usuarios/`, políticas RLS.

**H2. Probar editar y desactivar clientes** (S, por probar) — ✅ **Listo** (commit `772f86f`)
- **Qué pide el cliente:** cambiar la razón social y desactivar un cliente; el cliente desactivado no recibe facturas nuevas.
- **Aceptación:** un cliente desactivado no aparece en el reparto de la bandeja de entrada.
- **Depende de:** nada.
- **Archivos:** `frontend/src/app/clientes/[clienteId]/acciones.ts` (`actualizarCliente`).

**H3. Probar las categorías propias de cada cliente** (S, por probar) — ✅ **Listo** (commit `d61a64c`)
- **Qué pide el cliente:** crear categorías que solo aplican a un cliente, y que aparezcan al corregir sus facturas (RF-29).
- **Aceptación:** la categoría propia aparece en la corrección de sus facturas y no en las de otros clientes.
- **Depende de:** nada.
- **Archivos:** `frontend/src/app/clientes/[clienteId]/acciones.ts` (`guardarCategoriaCliente`).

### Paquete I. Tablero, bandeja y anomalías

**I1. Tablero con faltantes** (M)
- **Qué pide el cliente:** el tablero muestra, por cliente, los XML que faltan (RF-48). Hoy muestra sin leer, por revisar, con error y sin cliente.
- **Aceptación:** la tarjeta de faltantes cuenta lo que se detecta como faltante según el criterio que defina el equipo.
- **Depende de:** definir qué es "faltante" (lo define el contador).
- **Archivos:** `frontend/src/app/dashboard/page.tsx`.

**I2. Aviso al cliente de XML faltantes o ilegibles** (M)
- **Qué pide el cliente:** el sistema puede avisar al cliente cuando falta un XML o una factura es ilegible (RF-49).
- **Aceptación:** se genera el aviso con la lista; se envía por el medio que el despacho elija.
- **Depende de:** I1, J2 (correo).
- **Archivos:** nuevo módulo de avisos.

**I3. Anomalías: monto atípico, factura repetida con otro UUID y pagos en efectivo** (L)
- **Qué pide el cliente:** el sistema alerta de monto fuera de lo normal para ese proveedor, de factura repetida con otro UUID y de pagos en efectivo por encima del límite fiscal, que debe ser configurable (RF-35).
- **Aceptación:** cada alerta aparece en la bandeja con su motivo; el límite de efectivo se cambia desde configuración.
- **Depende de:** nada.
- **Archivos:** `frontend/src/lib/datos.ts`, configuración nueva.

### Paquete J. Enlace del cliente y correo

**J1. Probar el enlace del cliente de principio a fin** (S, por probar)
- **Qué pide el cliente:** el cliente abre el enlace, pone la contraseña, sube XML y ve sus facturas repartidas (RF-04, RNF-17).
- **Aceptación:** el envío completo se hace en menos de un minuto; la contraseña incorrecta cinco veces bloquea quince minutos.
- **Depende de:** nada.
- **Archivos:** `frontend/src/app/enviar/[token]/`.

**J2. Recibir facturas por correo dedicado a cada cliente** (L)
- **Qué pide el cliente:** cada cliente tiene un correo al que llegan sus facturas, y el sistema las lee (RF-01, RF-03).
- **Aceptación:** un correo con un XML adjunto llega al repositorio del cliente correcto.
- **Depende de:** que el equipo elija el servicio de correo y el dominio (fuera de este documento).
- **Archivos:** nuevo módulo de recepción.

### Paquete K. Inteligencia artificial (opcional)

Este paquete solo aplica si el equipo decide usar IA. Sin IA, el sistema ya clasifica con reglas.

**K1. Sugerencia de IA por clave sin regla** (L)
- **Estado:** pospuesta por decisión del dueño.
- **Qué pide el cliente:** para las claves usadas que no tienen regla, la IA propone categoría con confianza y motivo; la sugerencia queda pendiente de aprobación (RF-33, RF-36, RF-38).
- **Aceptación:** cada sugerencia tiene categoría, confianza y motivo; si la IA no tiene información suficiente, lo dice en lugar de adivinar; nada se aplica sin aprobación.
- **Depende de:** que el equipo elija el proveedor de IA y su contrato (no usar los datos para entrenar, RNF-13).
- **Archivos:** `frontend/src/lib/`, tabla nueva de sugerencias.

**K2. Proponer una regla al corregir una sugerencia** (M)
- **Estado:** pospuesta por decisión del dueño.
- **Qué pide el cliente:** si el contador corrige una categoría repetidamente, el sistema propone crear una regla para aprobarla (RF-37).
- **Aceptación:** tras N correcciones iguales (N lo define el equipo), aparece la propuesta de regla.
- **Depende de:** K1 o A6.
- **Archivos:** `frontend/src/app/revision/[facturaId]/`.

**K3. Medir cuántas sugerencias acepta el contador sin cambios** (S)
- **Estado:** pospuesta por decisión del dueño.
- **Qué pide el cliente:** por cliente y por mes (RNF-06).
- **Aceptación:** un reporte muestra el porcentaje de aceptación.
- **Depende de:** K1.
- **Archivos:** nueva ruta de reportes.

**K4. Guardar modelo, versión, instrucción y resultado de cada sugerencia** (S)
- **Estado:** pospuesta por decisión del dueño.
- **Qué pide el cliente:** para revisar después cómo se llegó a cada sugerencia (RNF-20).
- **Aceptación:** cada sugerencia tiene sus cuatro datos guardados.
- **Depende de:** K1.
- **Archivos:** tabla de sugerencias.

### Paquete L. Despliegue y operación

**L1. Despliegue con HTTPS** (M)
- **Qué pide el cliente:** todo el sistema corre bajo HTTPS (RNF-07, S4-08).
- **Aceptación:** el sistema responde solo por HTTPS; el certificado es válido.
- **Depende de:** elegir el lugar de despliegue (fuera de este documento).
- **Archivos:** configuración de despliegue.

**L2. Respaldos diarios y recuperación en menos de cuatro horas** (M)
- **Qué pide el cliente:** respaldos diarios y poder recuperar los datos en menos de cuatro horas (RNF-16).
- **Aceptación:** se restaura un respaldo en una base de prueba en menos de cuatro horas.
- **Depende de:** L1.
- **Archivos:** configuración de respaldos.

**L3. Disponibilidad de 99.5 %** (M)
- **Qué pide el cliente:** el servicio disponible al menos 99.5 % del mes, con cuidado especial del 10 al 17 de cada mes (RNF-15).
- **Aceptación:** existe monitoreo y alerta de caídas; se mide durante un mes.
- **Depende de:** L1.
- **Archivos:** configuración de monitoreo.

**L4. Aviso de privacidad, consentimiento y derechos ARCO** (M)
- **Estado:** aviso de privacidad omitido por decisión del dueño (proyecto escolar, no público).
- **Qué pide el cliente:** el despacho cumple la ley de protección de datos (RNF-12, S4-05).
- **Aceptación:** el aviso se muestra al crear el cliente y el usuario lo acepta; existe un procedimiento para acceso, rectificación, cancelación y oposición.
- **Depende de:** revisión legal del texto (la hace el cliente).
- **Archivos:** `frontend/src/app/clientes/`.

**L5. Retención de cinco años y borrado al término** (M)
- **Qué pide el cliente:** las facturas se conservan al menos cinco años y se borran al terminar ese plazo si el cliente lo pide (RNF-14).
- **Aceptación:** el sistema muestra la fecha de vencimiento de retención por factura y bloquea el borrado antes de tiempo.
- **Depende de:** D5.
- **Archivos:** tabla `factura`.

**L6. Límite de llamadas a IA y registro de costo** (S)
- **Estado:** pospuesta por decisión del dueño.
- **Qué pide el cliente:** limitar las llamadas a IA por documento y registrar el costo por cliente (RNF-25). Solo aplica si se usa IA.
- **Aceptación:** un documento no supera el límite; el costo queda por cliente.
- **Depende de:** K1.
- **Archivos:** `frontend/src/lib/`.

**L7. Español de México y tipo de cambio** (S)
- **Qué pide el cliente:** la interfaz en español de México con pesos; las facturas en otras monedas se convierten con tipo de cambio (RNF-19).
- **Aceptación:** una factura en dólares muestra su equivalente en pesos con el tipo de cambio de su fecha.
- **Depende de:** nada.
- **Archivos:** `frontend/src/lib/formato.ts`.

### Paquete M. Calidad y pruebas

**M1. Ampliar el conjunto de XML de referencia a 50 o más** (M)
- **Qué pide el cliente:** los campos leídos de cada XML deben coincidir al 100 % con el archivo, en un conjunto de XML reales (RNF-04, S2-11).
- **Aceptación:** el conjunto tiene 50 XML con cubrimiento de casos (cancelados, retenciones, varios conceptos, exentos, cedular); la prueba automática compara todos los campos.
- **Depende de:** nada.
- **Archivos:** `frontend/`, pruebas.

**M2. Medir rendimiento de lectura** (M)
- **Qué pide el cliente:** un XML en menos de cinco segundos; un lote de 500 en menos de cinco minutos; un PDF o escaneo en menos de 60 segundos con progreso (RNF-01, RNF-02).
- **Aceptación:** las mediciones quedan registradas con el equipo de prueba.
- **Depende de:** E5 para escaneos.
- **Archivos:** pruebas de rendimiento.

**M3. Medir la precisión de la lectura de escaneos** (M)
- **Qué pide el cliente:** UUID, RFC y total se leen bien en al menos 95 % de un conjunto de escaneos etiquetados a mano (RNF-05).
- **Aceptación:** el conjunto está etiquetado y la medición cumple el umbral; si no, los campos bajo umbral quedan "por confirmar".
- **Depende de:** E5, E6.
- **Archivos:** pruebas de precisión.

**M4. Prueba de carga de listados** (S)
- **Qué pide el cliente:** las búsquedas y listados responden en menos de dos segundos con 100 mil facturas (RNF-03).
- **Aceptación:** la medición con datos de prueba cumple el tiempo.
- **Depende de:** B4.
- **Archivos:** pruebas de carga.

**M5. Prueba de punta a punta con tres clientes y un mes** (L)
- **Qué pide el cliente:** un mes completo de tres clientes, cargado, clasificado, aprobado, resumido y comparado contra una captura manual (S4-09, criterio de la Fase 1).
- **Aceptación:** el resumen de cada cliente coincide con la captura manual.
- **Depende de:** C3, D1, B1.
- **Archivos:** datos de prueba.

**M6. Probar la bitácora de extremo a extremo** (S)
- **Qué pide el cliente:** cada acción importante queda registrada y se puede consultar.
- **Aceptación:** subir, aprobar, corregir, rechazar, exportar y cerrar aparecen en la bitácora con usuario y fecha.
- **Depende de:** D6, D7.
- **Archivos:** `frontend/src/lib/bitacora.ts`.

### Paquete N. Documentación

**N1. Manual de instalación** (S)
- **Qué pide el cliente:** un documento para instalar el sistema desde cero (S4-10).
- **Aceptación:** una persona sin experiencia lo sigue y tiene el sistema funcionando en una máquina nueva.
- **Depende de:** L1.
- **Archivos:** `docs/07-manual-instalacion.md`.

**N2. Manual de usuario con capturas reales** (M)
- **Qué pide el cliente:** un manual breve por rol, con capturas de la aplicación real (S4-10).
- **Aceptación:** cada flujo principal tiene pasos y una captura; el manual se actualiza con cada cambio de pantalla.
- **Depende de:** tareas de la aplicación terminadas.
- **Archivos:** `docs/08-manual-usuario.md`.

**N3. Ensayo de la demostración final** (S)
- **Qué pide el cliente:** una demostración ensayada que muestre el flujo completo sin sorpresas (S4-11).
- **Aceptación:** el ensayo se hace con datos de prueba y dura lo que dura la presentación.
- **Depende de:** M5.
- **Archivos:** guion de demostración.

---

## 3. Orden sugerido de trabajo

1. **Primero, lo que bloquea todo:** G1 (aislamiento), C1 (periodos), C3 (resumen), C4 (IVA acreditable), C7 (pruebas del cálculo).
2. **Para el 4 de diciembre:** C2, C5, C6, D1, B1, A6, A4 y las pruebas de la sección 4 del documento 13.
3. **Después:** B2, B4, D2, D3, D4, C8, C9, C10, E1 a E9, G2 a G9, H1, I1 a I3, J1, L1 a L7, M1 a M6, N1 a N3.
4. **Solo si el equipo lo decide:** J2, K1 a K4, L6.

## 4. Cómo pedirle una tarea a la IA

Usa esta plantilla con el bloque de la tarea:

> Implementa la tarea **[ID]** de `docs/14-lista-completa-de-tareas.md`. Lee la descripción, el criterio de aceptación y los archivos indicados. Respeta las reglas de negocio de la sección 0. No cambies el comportamiento de las tareas que ya están terminadas. Al final, dime qué archivos cambiaste y cómo probarlo en pantalla.

## 5. Fuentes

- Requisitos completos: `Documento de requerimientos funcionales y no funcionales` (RF-01 a RF-50, RNF-01 a RNF-25, RN-01 a RN-08).
- Estado y plan: [docs/12-requisitos-sprints-1-3.md](12-requisitos-sprints-1-3.md) y el plan de sprints v7.
- Pendientes de prueba: [docs/13-pendientes-equipo.md](13-pendientes-equipo.md).

## Avance de las tareas pendientes (rama `tareas-pendientes`, 2 de diciembre de 2026)

Hechas en código y con pruebas automáticas; **ninguna se ha comprobado en pantalla**. Detalle en [54-resultado-recorrido.md](54-resultado-recorrido.md).

| Tarea | Commit |
|---|---|
| T3 | fc7019c |
| T4 | 897a34b |
| T5 | 88a26e4 |
| T8 y T9 | fe650a7 |
| T10 y T11 | e27d82b |
| T12, T13, T15, T19 | ver `git log` («T13, T15 y T19…») |
| T16 y T21 | ver `git log` («T16 y T21…») |
| T14 | ver `git log` («T12 y T14…») |
| T17 | ver `git log` («T17…») |
| T22 a T25 | ver `git log` («T22 a T25…») |
| T13, T14, T17 y T19 (completadas) | ver `git log` («T13, T14, T17 y T19…»); script 51 |
