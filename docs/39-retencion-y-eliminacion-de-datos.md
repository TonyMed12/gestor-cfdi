# Exportar y eliminar los datos de un cliente, y retención de cinco años (D5 y L5)

Tareas D5 (RF-50, RNF-14) y L5 (RNF-14). Base de datos: `supabase/39-eliminar-datos-y-retencion.sql`.

## 1. La regla (RNF-14)

Las facturas se conservan **cinco años**. Antes de ese plazo solo se borran si **el cliente lo pide al terminar la relación** con el despacho; en ese caso hay que declararlo, con su motivo, y queda registrado. Siempre se exporta antes de borrar.

### Desde cuándo se cuentan los cinco años

El artículo 30 del Código Fiscal de la Federación pide conservar la contabilidad cinco años a partir de que se presentó o debió presentarse la declaración del ejercicio. El sistema toma el **30 de abril del año siguiente al de la emisión** (la fecha límite más tardía: 31 de marzo para personas morales, 30 de abril para personas físicas).

| Factura emitida en | Se conserva hasta | Se puede borrar desde |
|---|---|---|
| 2026 | 30 de abril de 2032 | 1 de mayo de 2032 |
| 2021 | 30 de abril de 2027 | 1 de mayo de 2027 |

El año se toma en hora del centro de México (desfase fijo de −06:00, igual que los periodos). La misma regla está en la base (`public.vence_retencion`) y en la aplicación (`src/lib/retencion.ts`); una prueba comprueba que coinciden.

> **Supuesto por confirmar con el despacho.** Hay casos en que la ley pide más tiempo (por ejemplo, documentos de inversiones, pérdidas fiscales o actos cuyos efectos se prolongan). El sistema aplica la regla general a todas las facturas.

## 2. Qué hace el sistema

| Dónde | Qué |
|---|---|
| Ficha del archivo (`/clientes/<id>/archivos/<archivo>`) | «Conservar hasta» con la fecha de vencimiento de la retención de esa factura. |
| Datos del cliente (`/clientes/<id>/datos`) | Tabla por año de emisión con facturas, fecha de vencimiento y estado; exportación completa; eliminación. |
| Exportación (`/clientes/<id>/datos/exportar`) | Un ZIP con todo lo del cliente. Administrador o contador. |
| Clientes eliminados (`/clientes/eliminados`) | Registro de eliminaciones; reintento del borrado de archivos. Solo el administrador. |
| Base | Una factura en retención no se borra (error `RT001`), venga de quien venga. |

### Exportación

El ZIP trae: `facturas/facturas.csv` y `facturas/conceptos.csv`, `facturas/facturas-<año>.xlsx` (un libro por año), `resumenes/` (Excel y CSV del resumen de cada periodo, igual que el de pantalla), `archivos/` (cada original y un índice), `bitacora.csv` (solo si exporta el administrador) y `LEEME.txt` con los conteos y los archivos que no se pudieron leer.

Se arma por partes: la base se lee por lotes y cada archivo original se descarga y se envía uno por uno, así que no se acumula en memoria. Queda en la bitácora al empezar y al terminar; la eliminación exige el registro de «terminada».

### Eliminación

Solo el administrador, desde `/clientes/<id>/datos`:

1. Descargar la exportación completa (vale 7 días, y solo si no llegaron archivos ni hubo decisiones después).
2. Escribir el RFC del cliente.
3. Si hay facturas en retención: marcar que el cliente pidió el borrado al terminar la relación y escribir el motivo (mínimo 10 caracteres).
4. Confirmar.

La base (`public.eliminar_datos_cliente`) vuelve a revisar todo y borra en una sola transacción: archivos, facturas, conceptos, impuestos, periodos (también los cerrados), categorías propias, reglas, enlace de envío, y cualquier tabla ligada al cliente o a sus facturas. Después la aplicación borra los archivos originales del almacenamiento y el acceso de las cuentas del portal del cliente. Si el borrado de archivos falla, queda pendiente en `/clientes/eliminados` para reintentar.

### Constancia

- **Bitácora:** un registro «Eliminó los datos de un cliente» con quién, cuándo, razón social y RFC, si fue a solicitud del cliente, el motivo, cuántas facturas estaban en retención y cuánto se borró. Además, un registro por cada factura aprobada de un periodo cerrado, con su folio fiscal y el motivo (RN-07).
- **Registro de eliminaciones** (`eliminacion_cliente`): lo mismo, más el estado del borrado de archivos.
- Los registros anteriores de la bitácora sobre ese cliente **se conservan**; solo pierden el vínculo a la factura (que ya no existe). Los que hizo una cuenta del portal del cliente quedan sin autor; la constancia guarda el nombre de esas cuentas.

## 3. Protecciones que siguen igual

La eliminación no desactiva las protecciones; usa excepciones estrechas que solo valen dentro de la transacción que elimina a ese cliente:

- **Bitácora inmutable (script 24):** sigue rechazando todo cambio y borrado. Solo acepta que la base ponga `factura_id` en nulo cuando la factura ya no existe, y quitar el autor cuando es una cuenta del portal de un cliente que se está eliminando.
- **Periodo cerrado (script 22):** un periodo cerrado solo se borra durante la eliminación de su cliente. Las facturas aprobadas de periodos cerrados se borran con su motivo en la bitácora, como pide ese script.
- **Retención:** la protección solo cede durante la eliminación de ese cliente, y para una factura leída de PDF (la reemplaza el XML del mismo folio, RN-04).

Nadie puede fingir una eliminación en curso: la tabla `eliminacion_cliente` solo la escriben las funciones del script 39.

## 4. Tablas nuevas ligadas a clientes o facturas

Para que la eliminación siga funcionando, una tabla nueva debe cumplir una de estas:

- Llave foránea con `on delete cascade` o `on delete set null` hacia `clientes`, `archivo`, `factura`, `periodo`, `concepto` o `categoria` (lo resuelve la base); o
- Llave foránea simple (una columna) sin acción: la función borra sus filas antes, recorriendo las llaves.

No debe: usar llaves de varias columnas sin `cascade`, ni guardar el cliente sin llave foránea (esas filas quedarían huérfanas). Las tablas `usuario`, `despacho`, `bitacora`, `solicitud_arco` y los catálogos nunca se borran por esta vía: si apuntan a datos del cliente sin `cascade` ni `set null`, la eliminación se detiene (error `ED006`) sin borrar nada.

## 5. Orden de los scripts

El script 39 redefine `bitacora_inmutable()` (del 24) y `no_borrar_periodo_cerrado()` (del 22). Si se vuelve a ejecutar el 22 o el 24, hay que ejecutar el 39 después. Si no, la eliminación falla sin borrar nada; no queda nada desprotegido.

## 6. Pruebas

- `node --test pruebas/eliminar-cliente.test.mjs`: contra la base (PGlite). Retención, permisos, exportación previa, borrado completo, constancia y protecciones.
- `node --test pruebas/retencion.test.mjs`: fechas de retención y confirmación.
- `node --test pruebas/exportar-cliente.test.mjs`: contenido del ZIP y envío por partes.

## 7. Límites conocidos

- La exportación no se ha probado contra Supabase real ni con volúmenes grandes (en esta máquina no hay credenciales).
- El sistema no borra solo al vencer la retención: el borrado siempre lo inicia el administrador.
- Los respaldos de la base (L2) conservan los datos hasta que venzan; eso se define en la política de respaldos.
