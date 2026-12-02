# Conjunto de referencia de lectura (tarea M1)

**Estos 68 XML son sintéticos.** Son CFDI 4.0 **inventados**, sin valor fiscal: los RFC, nombres, UUID, sellos y certificados no existen y el SAT los reportará como no encontrados. Se armaron porque no había XML reales disponibles; cubren la estructura real del CFDI (cumplen el esquema oficial del SAT), pero **no sustituyen la prueba con XML reales** que pide la tarea (RNF-04). Más abajo dice cómo añadirlos.

La prueba [`pruebas/conjunto-referencia.test.mjs`](../conjunto-referencia.test.mjs):

1. Comprueba que hay 50 XML o más, que cada uno tiene su esperado y que están cubiertos los casos de la tarea.
2. Valida todos contra el esquema oficial (E1, `src/lib/validar-xsd.ts`): deben cumplirlo, salvo los marcados como inválidos a propósito, que deben rechazarse con el motivo exacto.
3. Lee cada uno con `leerCfdi` (`src/lib/cfdi.ts`) y compara **todos los campos**: los de la factura, cada concepto, cada impuesto y el motivo de exclusión. Si el lector devuelve un campo que no está en el esperado, la prueba falla.
4. Comprueba que los rechazados se rechazan con su motivo (`leerCfdiValidado`).

```bash
node --test pruebas/conjunto-referencia.test.mjs
```

## Archivos

- `generar.mjs`: los casos, escritos como datos con los importes puestos a mano. De cada caso salen, por caminos separados, el XML y lo que el lector debe devolver. **El esperado no se obtiene corriendo `leerCfdi`.** El script revisa además que cada caso cuadre (conceptos = subtotal; subtotal − descuento + impuestos = total), salvo los que descuadran a propósito.
- `xml/`: los 68 XML generados.
- `esperado.json`: por cada XML, `caso` (qué prueba), `cubre` (etiquetas), `estadoSat`, `xsd` (motivo del esquema si es inválido a propósito) y `factura` + `conceptos` + `exclusion`, o `error` si se rechaza.

Para cambiar o añadir un caso sintético: edita `generar.mjs` y corre `node pruebas/conjunto-referencia/generar.mjs` (vuelve a escribir `xml/` y `esperado.json`).

## Cobertura

| Caso | Archivos |
|---|---|
| Ingresos (PUE, PPD, público en general, receptor extranjero) | 01, 03, 18, 19 |
| Retenciones de ISR e IVA (10 %, dos terceras partes, 4 %, RESICO 1.25 %) | 02, 31, 34, 35, 36, 37 |
| Varios conceptos | 04, 06, 09, 18, 37, 43, 50 |
| Descuentos | 05, 06, 23, 29 |
| Tasa 0 %, exento, no objeto (01), sin desglose (03) | 07, 08, 09, 10, 11, 19, 56 |
| IEPS por tasa y por cuota; IVA fronterizo 8 % | 12, 13, 14 |
| Moneda extranjera, con y sin tipo de cambio | 15, 16, 17, 19, 28 |
| Notas de crédito y CFDI relacionados (01, 03, 04, 07, varios grupos) | 20, 21, 22, 23, 24 |
| Traslado | 25 |
| Pagos (una parcialidad, varios pagos y documentos, en dólares) | 26, 27, 28 |
| Nómina (ordinaria con deducciones, aguinaldo) | 29, 30 |
| Impuesto cedular y otros impuestos locales (retenidos y trasladados) | 31, 32, 33 |
| Cuenta predial, a cuenta de terceros, información aduanera, partes | 34, 39, 40, 41 |
| Decimales, redondeo, sin nodo Impuestos del comprobante | 42, 43, 44 |
| Serie, folio, unidad en texto, caracteres especiales, UUID en minúsculas, BOM | 45, 46, 47, 48 |
| Cancelados (el XML no cambia: el estado lo da el SAT, `estadoSat: "cancelada"`) | 51, 52, 53 |
| Complementos (donatarias, leyendas fiscales, instituciones educativas), addenda, complemento sin esquema | 54, 55, 56, 57, 58 |
| Se guardan pero quedan excluidos porque no cuadran | 59, 60 |
| Rechazados: sin timbre, CFDI 3.3, no es CFDI, XML mal formado | 61, 66, 67, 68 |
| **Inválidos a propósito contra el esquema** (moneda, atributo faltante, RFC, clave de producto) | 62, 63, 64, 65 |

## Limitaciones

- Los sellos son texto inventado: no se prueba la verificación criptográfica (el sistema no la hace; el estado lo confirma la consulta al SAT).
- El esquema del SAT no revisa reglas de negocio (por ejemplo, que la tasa exista en `c_TasaOCuota` o que el uso del CFDI corresponda al régimen). Algún XML sintético podría no pasar la validación de un PAC aunque cumpla el esquema.
- Que una factura esté cancelada no se ve en el XML. `estadoSat` documenta el caso; la exclusión de canceladas se prueba en `pruebas/conjunto-resumen.test.mjs` y `pruebas/resumen.test.mjs`.

## Cómo añadir XML reales

1. Crea la carpeta `pruebas/conjunto-referencia/reales/xml/` y copia ahí los XML (tal como se descargaron del SAT o del PAC, sin editarlos). Si contienen datos de clientes, **no los subas al repositorio**: añade `pruebas/conjunto-referencia/reales/` a `.gitignore`.
2. Para cada XML, escribe a mano su entrada en `pruebas/conjunto-referencia/reales/esperado.json`, con el mismo formato que `esperado.json` (un arreglo de `{ archivo, caso, cubre, estadoSat, xsd, factura, conceptos, exclusion }`). Los valores se copian **leyendo el XML o su PDF**, no pegando lo que devuelve el programa. `emitido_en` y `timbrado_en` son la fecha del XML más `-06:00`; `unidad` es el atributo `Unidad` o, si no viene, `ClaveUnidad`; los traslados exentos no se listan en `impuestos`.
3. Copia `pruebas/conjunto-referencia.test.mjs` como `pruebas/conjunto-referencia-reales.test.mjs` y cambia la carpeta (`./conjunto-referencia/reales/`). Si el archivo `esperado.json` no existe, haz que la prueba se salte (`test.skip`).
4. Un XML real que no pase el esquema oficial es un hallazgo: revisa si el SAT publicó catálogos nuevos (`node scripts/descargar-xsd.mjs` los actualiza) antes de darlo por inválido.
