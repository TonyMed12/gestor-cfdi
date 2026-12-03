# Pendientes de la Parte B (para revisión)

Fecha: 3 de diciembre de 2026. Las tareas B-10 a B-20 tienen código y pruebas automáticas. Esto es lo que falta, lo que
se resolvió distinto al diseño y lo que no se ha comprobado.

## 1. Scripts de Supabase

**Falta aplicar en la base compartida el script `73`** (descuento por concepto, tope diario de arrendamiento y políticas
de lectura). La aplicación funciona sin él, pero no guarda los descuentos, no deja capturar topes de automóviles y siete
políticas de lectura (`categoria`, `concepto`, `factura`, `impuesto`, `periodo`, `regla` y `sugerencia`) siguen sin
`es_personal()`; hoy no abren acceso, porque `mi_despacho()` ya excluye al rol cliente.

Hasta el `72` quedaron aplicados el 3 de diciembre. De `60`, `61`, `62` y `64` no se ejecutaron las versiones intermedias
de `bandeja_pendientes`: quedó la del `67`, que las reemplaza (del `62` sí se aplicó `alertas_pendientes`).

En otra instalación, ejecutar en orden los que falten. Si se repite uno anterior, hay que repetir los posteriores.

## 2. Depende de un contador

- [ ] **Conjunto de referencia (B-13):** faltan los 300 conceptos etiquetados. `pruebas/clasificacion/conjunto.json`
  tiene 53 casos provisionales que no etiquetó un contador, así que las metas (cobertura 90 %, precisión Alta 97 %,
  global 85 %) **no están demostradas**. Informe de errores:
  `node --experimental-strip-types pruebas/clasificacion/medir.mjs`.
- [ ] Validar los porcentajes deducibles (por ejemplo, restaurantes al 8.5 %) y las reglas de efectivo y uso del CFDI.
- [ ] Validar el efecto de cada régimen fiscal: hoy solo 605 y 616 cambian cifras (cuentan como 0 %).
- [ ] Validar la lista de categorías, sus grupos y las palabras y prefijos propuestos.
- [ ] Revisar la clase de la clave `80141629`: la clave sugiere «Publicidad y marketing» y en una factura real con uso
  G01 resultó dudosa.

## 3. Comprobación en la aplicación (3 de diciembre, cuenta de contador)

- [x] `/categorias` muestra grupos y porcentajes. La herencia de una subcategoría se probó en la base.
- [x] `/reglas`: guardar y borrar una regla por palabras; probar, guardar, desactivar y borrar una por monto; probar,
  guardar y restaurar un uso del CFDI; apagar y encender una regla de fábrica.
- [x] Con una factura falsa del cliente de prueba (noviembre 2026): la regla por monto cambió la propuesta, se aprobó,
  quedó la traza de sus tres conceptos y el resumen la sumó.
- [x] En la base, con cada rol y deshaciendo los cambios: solo el administrador captura el tope y nadie lo edita; nadie
  escribe la traza desde su sesión; el disparador de la aprobación automática deja la suya.
- [ ] Emisores conocidos desde la pantalla (en la base se probó el alta).
- [ ] Sugerencias por historial: crear, ignorar, confirmar y la desactivación tras dos correcciones.
- [ ] Régimen fiscal y tope de automóviles en `/configuracion` (requiere cuenta de administrador).
- [ ] «IVA pendiente» en el resumen, el Excel y el PDF de un periodo con una compra PPD sin complemento.

## 4. Lo que estaba pendiente para la Parte A

Resuelto en `B-25`; conviene que lo revise quien lleva esa parte, porque toca sus archivos.

- [x] La revisión calcula la deducibilidad igual que el resumen: porcentajes, efectivo, topes e IVA pendiente.
- [x] El menú dice «Reglas de clasificación».
- [x] Descuentos por concepto restados en el resumen (facturas guardadas con el script `73`).
- [x] Confianza en la bandeja (insignia y filtro) y conceptos con categoría propuesta en el tablero (sección 9.3).
- [x] Complementos de pago sin el símbolo «¤» y aprobación en lote con menos consultas.
- [ ] Revisar la tarjeta «IVA pendiente» de `src/app/resumen/page.tsx`.

## 5. Del diseño

Ver `docs/clasificacion-por-reglas.md`. Programado con pruebas automáticas; usa los scripts `70` a `72`.

- [x] Regla por monto: gasto o inversión según un umbral del despacho (sección 4.7). Pestaña «Monto» en `/reglas`.
- [x] Tabla de trazabilidad de cada decisión, `clasificacion_concepto` (sección 9.1). Aún no hay pantalla que la muestre.
- [x] Pestañas por tipo en la pantalla de reglas; reglas editables por uso del CFDI y por monto (sección 9.3).
- [x] Tope de deducción de la inversión en automóviles (sección 6), en `/configuracion`.
- [x] Tope del arrendamiento diario de automóviles (`73`); solo cuando la factura trae la cantidad en días.
- [ ] El contador debe validar los umbrales por monto y el tope de automóviles: no se escribió ningún valor.

## 6. Resuelto distinto al diseño

| Tema | Cómo quedó |
|---|---|
| Subcategorías | `padre_id` con un solo nivel; la subcategoría hereda grupo y porcentaje al crearse, no cuando cambia la de arriba |
| Reglas por monto y por uso | Tablas aparte `regla_monto` y `regla_uso` (no tipos dentro de `regla_clasificacion`) |
| Trazabilidad | Se guarda al aprobar, no en cada evaluación; sin `regla_id` |
| Tope de automóviles | Vehículos de pasajeros sin minibuses ni autobuses; el tope es por unidad o por día y los periodos cerrados conservan el que tenían |
| Confianza en la bandeja | No cambia el orden: la prioridad sigue siendo por alertas, sin categoría o dudosa |
| Reglas de fábrica | Tabla aparte `regla_base` (no dentro de `regla_clasificacion`); el diccionario de palabras sigue en el código |
| Reglas aprendidas | Las sugerencias salen solo por emisor (no por emisor y clave), en `/reglas`, con las 1000 decisiones más recientes |
| Emisores conocidos | El catálogo empieza vacío: cada RFC se captura y se verifica; ninguno se escribió de memoria |
| IVA en PPD | Queda pendiente completo hasta que haya un complemento; no se reparte según lo pagado |
