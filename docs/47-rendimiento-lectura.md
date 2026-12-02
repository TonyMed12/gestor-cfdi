# Rendimiento de la lectura (M2)

Tarea M2 de [14-lista-completa-de-tareas.md](14-lista-completa-de-tareas.md) (RNF-01, RNF-02).

**Qué pide el cliente:** un XML en menos de 5 segundos; un lote de 500 en menos de 5 minutos; un PDF o escaneo en menos de 60 segundos con progreso.

**Criterio de aceptación:** las mediciones quedan registradas con el equipo de prueba.

## Resultado en una línea

En el equipo de prueba, **la lectura cumple los tres límites**. Lo medido es el trabajo de leer y validar dentro del servidor; **no incluye** la red, la subida al almacenamiento, la consulta al SAT ni el guardado en la base, que solo se pueden medir con la aplicación desplegada (sección 5). El lote de 500 validado uno por uno, como lo hace hoy la aplicación, consume 3 min 20 s de los 5 minutos solo en validar: cumple, pero con poco margen.

## 1. Equipo de prueba

| | |
|---|---|
| Equipo | HP Victus 15 (laptop) |
| Procesador | AMD Ryzen 5 8645HS, 6 núcleos y 12 hilos, hasta 4.3 GHz |
| Memoria | 16 GB |
| Disco | SSD NVMe de 1 TB |
| Sistema | Windows 11 Home (10.0.26300), 64 bits |
| Node.js | 22.23.0 |
| Fecha | 1 de diciembre de 2026 |

La lectura corre en un solo hilo; con otras tareas pesadas corriendo a la vez en la misma máquina, los tiempos suben.

## 2. Cómo se midió

`pruebas/rendimiento/lectura.mjs`:

```bash
node pruebas/rendimiento/lectura.mjs --pdf --sinteticos --guardar
```

- Genera 500 XML de CFDI 4.0 inventados y **válidos contra el esquema del SAT** (2.2 MB en total, 5 KB en promedio): casi todos con 1 a 5 conceptos, uno de cada diez con 20 y uno de cada cincuenta con 100. Los escribe en una carpeta temporal y los lee del disco como lo haría el servidor. El script comprueba que los 500 se leen sin error ni exclusión.
- Mide lo que exista al ejecutarlo: `leerCfdi` (`src/lib/cfdi.ts`) y, como ya está, la validación contra el XSD (`leerCfdiValidado` y `validarXsd` de `src/lib/validar-xsd.ts`, tarea E1).
- `--pdf`: texto de un PDF con el mismo motor y la misma llamada que `src/lib/pdf.ts`.
- `--sinteticos`: la lectura real de escaneos de la aplicación (`leerPaginasOcr` de `src/lib/leer-documento.ts`) sobre los 60 escaneos sintéticos de `pruebas/precision/conjunto.mjs` (cinco diseños de factura, cada uno limpio y con once defectos: torcido, con ruido, con sombra, oscuro, desenfocado, de baja resolución y tres ilegibles a propósito).
- `--escaneos=carpeta`: OCR de imágenes reales, para cuando exista el conjunto de escaneos reales.

Resultado completo: `pruebas/rendimiento/resultados/lectura-2026-12-02-05-40-52.json`.

## 3. Mediciones

### Un XML (límite: 5 s)

| Medición | Tiempo | Cumple |
|---|---|---|
| `leerCfdi`, primer XML del proceso (incluye cargar el lector) | 93 ms | Sí |
| `leerCfdi`, un XML ya en marcha (mediana de 200) | 0.44 ms | Sí |
| `leerCfdi`, el más lento de 200 | 6.8 ms | Sí |
| `leerCfdi`, un XML de 2,000 conceptos (0.8 MB) | 66 ms | Sí |
| **Con validación XSD** (`leerCfdiValidado`), primer XML (incluye cargar los XSD) | 400 ms | Sí |
| Con validación XSD, un XML ya en marcha (mediana de 20) | 384 ms | Sí |
| Con validación XSD, el más lento de 20 | 438 ms | Sí |
| Con validación XSD, un XML de 2,000 conceptos | 3.28 s | Sí, pero cerca del límite |

La validación XSD es casi todo el tiempo de la lectura: cada llamada vuelve a compilar los esquemas del SAT (unos 10 MB de catálogos), y eso cuesta unos 0.4 s sin importar el tamaño del XML.

### Lote de 500 XML (límite: 5 min = 300 s)

| Medición | Tiempo | Por XML | Cumple |
|---|---|---|---|
| `leerCfdi`, los 500 uno tras otro | 0.24 s | 0.49 ms | Sí |
| Con validación XSD, los 500 **en una sola corrida** (`validarXsd` con la lista completa) | 7.2 s | 14 ms | Sí |
| Con validación XSD, **uno por uno** (`leerCfdiValidado`), estimado con 50 medidos | 200.5 s | 401 ms | Sí, con poco margen |

**Hallazgo:** la aplicación valida hoy uno por uno (`leerCfdiValidado` en `src/app/clientes/[clienteId]/acciones.ts`). Validar el lote en una corrida es **28 veces más rápido** (7.2 s contra 200 s). Con la forma actual, de los 300 segundos permitidos quedan unos 100 para todo lo demás (subir, consultar al SAT, guardar), y en un servidor más lento que este equipo el lote puede pasarse. Recomendación: en las subidas de varios archivos, llamar a `validarXsd` una vez con todos los XML.

### PDF y escaneos (límite: 60 s por archivo)

| Medición | Tiempo | Cumple |
|---|---|---|
| Texto de un PDF de 3 páginas, primera vez (incluye cargar pdfjs) | 208 ms | Sí |
| Texto de un PDF de 3 páginas, ya en marcha | 20 ms | Sí |
| OCR de la aplicación, mediana de 60 escaneos sintéticos | 4.3 s | Sí |
| OCR de la aplicación, percentil 95 | 19.0 s | Sí |
| OCR de la aplicación, el más lento (dos páginas, «muy oscuro»: ilegible a propósito) | 41.3 s | Sí |

El escaneo más lento usa dos tercios del límite: un escaneo malo de tres o más páginas probablemente lo rebasa.

## 4. Qué no se midió

- **Escaneos reales.** Los 60 son sintéticos (PDF de prueba convertidos en imagen con defectos). `pruebas/precision/reales/` todavía no tiene imágenes; cuando las tenga: `node pruebas/rendimiento/lectura.mjs --escaneos=pruebas/precision/reales`.
- **El «progreso»** que pide RNF-02 (que la pantalla muestre avance mientras lee): es de interfaz y no lo mide un script.
- **PDF con la función de la aplicación.** `src/lib/pdf.ts` no se puede cargar fuera de Next.js; se midió su motor (pdfjs) con la misma llamada, sin la interpretación de los campos, que es trabajo de texto y cuesta milisegundos.
- **El tiempo de punta a punta** y **el servidor real** (sección 5).

## 5. Medición de punta a punta (pendiente, con la aplicación desplegada)

Los límites del cliente son de lo que él espera frente a la pantalla. Falta medirlo en el despliegue de Vercel con una base de pruebas:

| Prueba | Cómo | Límite | Resultado |
|---|---|---|---|
| Un XML | Subir uno y cronometrar hasta que aparece «por revisar» (F12 > Red) | 5 s | |
| Lote de 500 XML | Subir los 500 (en grupos que no pasen de 4.5 MB por el límite de Vercel) y cronometrar hasta el último | 5 min | |
| Un PDF con texto | Subir uno de 3 páginas | 60 s | |
| Un escaneo | Subir una foto de factura de 1 página y una de 3 | 60 s | |
| Primera lectura tras 15 minutos sin uso | Igual que «un XML»; mide el arranque en frío de la función | 5 s | |

Para generar los 500 XML en una carpeta: `node pruebas/rendimiento/lectura.mjs --exportar=carpeta`. Llevan el RFC receptor `CEJ190312AB1`, así que el cliente de prueba debe tener ese RFC. Como son inventados, el SAT responderá «no encontrada».

Puntos a vigilar en Vercel: el procesador de una función es más lento que este equipo; la validación XSD pide hasta 2 GB de memoria para compilar los catálogos (hay que ver cuánta usa de verdad y qué memoria tiene la función); y el OCR de un escaneo difícil se acerca al minuto ya en esta laptop.
