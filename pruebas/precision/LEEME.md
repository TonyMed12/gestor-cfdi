# Precisión de la lectura de escaneos (M3, RNF-05)

Objetivo del cliente: **UUID, RFC y total se leen bien en al menos 95 % de un conjunto de escaneos etiquetados a mano.**

**Estado: el umbral todavía no se ha medido con escaneos reales.** No tenemos facturas escaneadas reales, así que
`src/lib/precision-ocr.ts` tiene los tres campos "sin medir" y, por regla, **toda factura leída por OCR se guarda
"por confirmar"**: no entra a ningún resumen hasta que el administrador o el contador revisan los datos contra la
imagen y la confirman (pantalla del archivo). Lo mismo aplicará a cualquier campo que, ya medido, quede bajo 95 %.

## Qué hay aquí

| Archivo | Para qué |
|---|---|
| `medir.mjs` | Mide y reporta por campo. Escribe `resultados/<conjunto>.json`. |
| `conjunto.mjs`, `degradar.mjs` | Conjunto **sintético**: los PDF de `pruebas/pdf-sinteticos` convertidos en imagen a 200 ppp y estropeados (giro, ruido, sombra, oscuro, desenfoque, baja resolución; y tres ilegibles a propósito). Sale de semillas: siempre es el mismo y no se guardan imágenes. |
| `reales/etiquetas.json` | Etiquetas del conjunto **real** (hoy vacío). Los escaneos van en la misma carpeta. |
| `resultados/` | Última medición de cada conjunto, con el equipo en que se corrió. |

## Cómo medir

```
node pruebas/precision/medir.mjs sintetico            # ~105 casos, varios minutos
node pruebas/precision/medir.mjs sintetico --rapido   # la mitad de los casos
node pruebas/precision/medir.mjs sintetico --escribir # además deja las imágenes en pruebas/precision/sintetico/ para verlas
node pruebas/precision/medir.mjs reales               # el conjunto real
```

Sale con código 1 si algún campo queda bajo el umbral. Por cada campo reporta:

- **Precisión**: casos legibles donde el campo se leyó exactamente igual que la etiqueta (RFC: emisor y receptor).
  Un escaneo legible que no se pudo leer como factura cuenta como fallo en los tres campos.
- **Mal sin marcar**: fallos en los que además la confianza del campo era alta (85 o más). Es el número que más
  importa: un dato mal leído y sin marca es el que puede pasar inadvertido. Los demás fallos salen marcados para revisión.
- **Ilegibles a propósito**: deben quedar sin factura y con aviso de calidad ("imagen borrosa", "muy oscura",
  "resolución baja"), nunca leídos mal en silencio.

## El conjunto sintético NO sustituye al real

Sirve para vigilar que la lectura no empeore al cambiar el código, no para afirmar que se cumple el 95 %:

- Las imágenes salen de PDF generados por nosotros (letra de computadora nítida, cuatro tipos de letra, cinco diseños).
  Un escaneo real trae sellos, firmas, dobleces, logotipos, manchas, papel de color, impresión de matriz o térmica,
  fotos con perspectiva y sombras de la mano. Nada de eso está simulado.
- Los defectos son matemáticos (giro, ruido uniforme, desenfoque de caja). Un escáner o una cámara se comportan distinto.
- Los RFC de prueba cumplen el dígito verificador; hay RFC reales antiguos que no.

## Cómo armar el conjunto real (pendiente)

1. Reunir al menos 100 escaneos y fotos reales de facturas, de varios emisores y calidades (con permiso del cliente;
   son datos fiscales: **no se suben al repositorio**; `reales/` debe quedar fuera de git salvo `etiquetas.json` de ejemplo).
2. Copiarlos a `pruebas/precision/reales/` (PDF escaneado, JPG o PNG).
3. Etiquetar **a mano, leyendo el XML o el documento, no la salida del OCR**, en `reales/etiquetas.json`:

```json
[
  {
    "archivo": "factura-001.jpg",
    "uuid": "3F2504E0-4F89-11D3-9A0C-0305E82C3301",
    "rfc_emisor": "EKU9003173C9",
    "rfc_receptor": "XAXX010101000",
    "total": "1160.00",
    "grupo": "foto de celular",
    "legible": true
  }
]
```

   `grupo` (opcional) agrupa el reporte; `legible: false` marca los que una persona tampoco puede leer (deben quedar por revisión).
4. Correr `node pruebas/precision/medir.mjs reales`.
5. Copiar la precisión de cada campo a `PRECISION_REAL` en `src/lib/precision-ocr.ts` (por ejemplo `uuid: 0.97`) y
   ajustar la prueba `pruebas/confianza.test.mjs` que hoy afirma que no hay medición. Los campos con 95 % o más dejan de
   forzar "por confirmar"; los demás lo siguen forzando.
6. Con los resultados reales, revisar los límites de calidad de imagen (`LIMITES` en `src/lib/imagen.ts`) y el
   mínimo de confianza (`CONFIANZA_MINIMA` en `src/lib/confianza.ts`), que hoy están ajustados solo con el conjunto sintético.
