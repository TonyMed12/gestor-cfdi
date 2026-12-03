# Pendientes de la Parte B (para revisión)

Fecha: 3 de diciembre de 2026. Las tareas B-10 a B-20 tienen código y pruebas automáticas. Esto es lo que falta, lo que
se resolvió distinto al diseño y lo que no se ha comprobado.

## 1. Antes de usar lo nuevo: scripts de Supabase

Ejecutar **en orden** los que falten: `57`, `58`, `59`, `60`, `61`, `62`, `63`, `64`, `65`, `66`, `67`, `68`, `69`.
Si se vuelve a ejecutar uno anterior, hay que repetir los posteriores. Sin ellos, las funciones nuevas salen vacías o no
dejan guardar.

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

## 3. Sin comprobar en la aplicación

En el navegador solo se revisó que carguen bandeja, revisión, reglas, categorías, claves y resumen, contra una base sin
los scripts nuevos. Falta probar a mano, ya con los scripts:

- [ ] Grupos, porcentajes y subcategorías en `/categorias`.
- [ ] Guardar, probar (con cambios), desactivar y borrar reglas propias en `/reglas`.
- [ ] Emisores conocidos, y apagar o encender reglas de fábrica.
- [ ] Sugerencias por historial: crear, ignorar, confirmar y la desactivación tras dos correcciones.
- [ ] Régimen fiscal en `/configuracion` (requiere cuenta de administrador).
- [ ] «IVA pendiente» en el resumen, el Excel y el PDF de un periodo con una compra PPD sin complemento.

## 4. Pendiente para la Parte A

- [ ] La revisión (`RevisionClient.tsx`, `deduccionesDeFactura`) sigue calculando la deducibilidad como todo o nada y
  no considera porcentajes, reglas ni el IVA pendiente: sus cifras pueden no coincidir con las del resumen.
- [ ] Revisar el cambio hecho en `src/app/resumen/page.tsx`: la tarjeta «IVA pendiente».
- [ ] La página `/reglas` ahora se titula «Reglas de clasificación»: revisar la etiqueta del menú.

## 5. Del diseño, sin hacer

Ver `docs/clasificacion-por-reglas.md`.

- [ ] Regla por monto: gasto o inversión según un umbral del despacho (sección 4.7).
- [ ] Tabla de trazabilidad de cada decisión, `clasificacion_concepto` (sección 9.1).
- [ ] Pestañas por tipo en la pantalla de reglas; reglas editables por uso del CFDI y por monto (sección 9.3).
- [ ] Tope de deducción de automóviles (sección 6).

## 6. Resuelto distinto al diseño

| Tema | Cómo quedó |
|---|---|
| Subcategorías | `padre_id` con un solo nivel; la subcategoría hereda grupo y porcentaje al crearse, no cuando cambia la de arriba |
| Reglas de fábrica | Tabla aparte `regla_base` (no dentro de `regla_clasificacion`); el diccionario de palabras sigue en el código |
| Reglas aprendidas | Las sugerencias salen solo por emisor (no por emisor y clave), en `/reglas`, con las 1000 decisiones más recientes |
| Emisores conocidos | El catálogo empieza vacío: cada RFC se captura y se verifica; ninguno se escribió de memoria |
| IVA en PPD | Queda pendiente completo hasta que haya un complemento; no se reparte según lo pagado |
