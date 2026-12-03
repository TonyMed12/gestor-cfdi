# Prompt: cliente ficticio y entorno simulado de pruebas

Este documento se puede entregar tal cual a una persona o a otra IA. Pide construir un **cliente inventado con todo su material** (facturas XML, PDF, fotos, ZIP, una lista 69-B de práctica y un SAT simulado) para recorrer la plataforma de principio a fin y comparar lo que **debe** dar contra lo que **da**.

## ¿Sirve para el proyecto? Sí

- Es la forma de comprobar que el flujo completo funciona sin esperar facturas reales (T1 de [53-prompt-tareas-pendientes.md](53-prompt-tareas-pendientes.md)).
- Deja un resultado **calculado a mano** contra el cual verificar el resumen (RF-39, RNF-04, criterio de la fase 1) y un guion para la demostración.
- Hoy hay dos conjuntos: [pruebas/conjunto-resumen/](../pruebas/conjunto-resumen/LEEME.md) (11 XML de octubre) y `pruebas/conjunto-referencia/` (68 XML). Faltan PDF y fotos que se parezcan a un caso real, las alertas (monto atípico, repetida, efectivo), la lista 69-B, los estados del SAT y los roles. Eso es lo que agrega este cliente.
- **Sobre la lista 69-B:** sí conviene incluirla (RF-24 está construido pero nunca se ha visto funcionar). Pero **no uses el RFC ni el nombre de un contribuyente real de la lista** dentro de facturas inventadas: es un dato real de una persona real. Se hace con un **RFC ficticio y una lista de práctica** (ver el caso F). Para probar con la lista oficial, existe la tarea T7 del otro documento.

---

## Prompt

Eres un desarrollador que continúa un proyecto existente. Trabajas sobre `main` actualizado, en una rama `pruebas/cliente-ficticio`, con un commit por entrega y **sin coautoría** (`Co-Authored-By`) en ningún commit. No hagas `push`. No agregues dependencias nuevas sin avisar. No toques `src/` salvo que una prueba revele un error real (en ese caso, repórtalo en lugar de arreglarlo a escondidas).

### Contexto del proyecto
Lector y clasificador de facturas (CFDI 4.0) para despachos contables en México. Next.js 16 + Supabase. El sistema recibe XML, PDF, fotos y ZIP; valida y consulta el estado ante el SAT; clasifica (clave a mano, regla por emisor, 430 reglas base, sugerencia por la clave del SAT); el contador aprueba; resume por cliente y periodo; exporta y cierra. Roles: administrador, contador, auxiliar, cliente (portal). No hay IA ni aviso de privacidad (decisiones del dueño). Lee antes: `docs/49-guion-demostracion.md`, `pruebas/conjunto-resumen/LEEME.md`, `pruebas/pdf-sinteticos/generar.mjs`, `pruebas/precision/` (`degradar.mjs`), `src/lib/cfdi.ts`, `src/lib/anomalias.ts`, `src/lib/sat.ts` y `src/lib/lista-69b.ts`.

### Objetivo
Crear en `pruebas/cliente-ficticio/` un entorno simulado y **reproducible** (misma semilla, mismos archivos siempre) de un cliente inventado, con su resultado esperado calculado a mano.

### El cliente inventado
- **Razón social:** Distribuidora Aurora del Norte, S.A. de C.V. (persona moral, régimen 601, uso de CFDI G03 en sus compras). Vende abarrotes al mayoreo en Monterrey y presta un servicio de fletes.
- **RFC:** inventa uno con la función `rfcValido` de `pruebas/pdf-sinteticos/generar.mjs` (dígito verificador correcto), con letras de su nombre (por ejemplo `DAN` + fecha de constitución + homoclave). Antes de usarlo, asegúrate de que no coincida con ninguno de los RFC de la lista 69-B oficial ni con los de `pruebas/`.
- **Periodos:** **octubre de 2026** (ya trabajado y **cerrado**, 4 facturas aprobadas) y **noviembre de 2026** (el mes abierto con todos los casos).
- **Contrapartes** (proveedores y clientes inventados, cada uno con RFC válido inventado y nombre ficticio): un proveedor de papelería, una gasolinera, un arrendador persona física, un despacho de honorarios, un restaurante, un proveedor de equipo de cómputo, un proveedor extranjero que factura en dólares, una empresa de fletes subcontratada, tres clientes que le compran y **un emisor que estará en la lista 69-B de práctica** (caso F).
- **Un segundo cliente pequeño** (otra razón social y RFC inventados, 3 facturas) para probar el aislamiento entre clientes y la asignación del auxiliar.

### Casos que debe cubrir (un archivo por caso, nombre `NN-descripcion`)
Para cada uno entrega el archivo, el **resultado esperado** (estado, categoría y origen propuestos, alertas, estado SAT, en qué periodo cae y si entra al resumen) y por qué.

**A. XML correctos (noviembre de 2026)**
1. Ingreso emitido por fletes: varios conceptos, IVA 16 %, forma de pago 03, método PUE.
2. Ingreso emitido con retenciones (cliente que retiene ISR e IVA) y otro con exento.
3. Gasto de papelería: dos conceptos, clave del SAT que toma una **regla base** (A2).
4. Gasto de gasolina con tasa de IEPS.
5. Renta pagada a persona física con retención de ISR (10 %) e IVA (2/3).
6. Honorarios profesionales con retenciones.
7. Compra con tasa 0 % y otra con tasa fronteriza del 8 %.
8. Egreso: **nota de crédito** con `CfdiRelacionados` hacia una factura emitida (la resta debe verse en el resumen).
9. Factura en **dólares** con tipo de cambio (entra convertida a pesos).
10. **PPD** (pago en parcialidades) **con** su complemento de pago (tipo P) relacionado, y **otra PPD sin complemento** (debe alertar RF-41).
11. Un CFDI de **nómina** (tipo N) de ejemplo.
12. Una factura con 40 conceptos y otra con 3 tasas de impuesto distintas (stress de lectura).

**B. XML que deben rechazarse o marcarse (con su mensaje esperado)**
13. XML mal formado.
14. XML que no es un CFDI.
15. CFDI donde los conceptos **no suman** el total.
16. CFDI que no pasa el esquema (falta un atributo obligatorio).
17. CFDI cuyo **receptor no es el cliente** (RN-03): debe quedar en «Sin cliente» o rechazado con motivo.
18. El **mismo XML** subido dos veces (duplicado por huella) y **otro XML con el mismo UUID** pero contenido distinto.

**C. Alertas (RF-35)**: diseña según `src/lib/anomalias.ts`; crea el historial necesario en octubre y meses anteriores del mismo emisor para que se dispare cada una.
19. **Monto atípico** (un emisor habitual que de pronto factura diez veces su promedio).
20. **Factura repetida con otro UUID** (mismo emisor, receptor, monto y fecha cercana).
21. **Pago en efectivo** sobre el límite configurable (por omisión 2,000 pesos), forma de pago 01.
22. **Emisor nuevo** (primera vez que aparece).

**D. Estados ante el SAT** (ver el SAT simulado más abajo): una factura vigente, una **cancelada**, una **no encontrada** y un fallo temporal (la consulta se reintenta).

**E. PDF y fotos**
23. PDF con texto **y su XML** (se vinculan por UUID, el XML manda, RN-04).
24. PDF con texto **sin XML** (queda «Por confirmar»; luego llega el XML y lo reemplaza).
25. PDF con texto cuyos datos no cuadran.
26. PDF que **no es una factura** (un estado de cuenta, por ejemplo).
27. Foto o escaneo legible; el mismo escaneo girado 90° y 180°; uno borroso; uno con poca luz; uno ilegible (debe avisar calidad insuficiente). Usa `pruebas/precision/degradar.mjs` y `pruebas/pdf-sinteticos/generar.mjs`.
28. Un **ZIP** con 6 archivos mezclados (XML, PDF, un JPG y un `.exe` renombrado) y un ZIP vacío.
29. Un archivo de **prueba antimalware EICAR** (la cadena estándar de prueba, inofensiva) guardada como `.pdf`; debe rechazarse. Es opcional.

**F. Lista 69-B de práctica**
30. Un emisor con RFC **ficticio** (válido de forma) que aparece en `lista-69b-practica.csv` con situación **Presunto**, otro con **Definitivo** y otro con **Desvirtuado** (este último no debería alarmar igual). Una factura de cada uno, dirigidas al cliente. El archivo `lista-69b-practica.csv` debe copiar **exactamente** el formato del oficial descrito en `src/lib/lista-69b.ts` (codificación Latin-1, fila 1 «Información actualizada al…», fila 2 título, fila 3 encabezados, luego un contribuyente por fila). Los nombres de contribuyente son inventados.
**Advertencia que debe ir en el LEEME:** importar este CSV en `/configuracion` **reemplaza** la lista completa del despacho (así lo hace `reemplazar_lista_69b`). Para volver a la oficial se importa de nuevo la del SAT.

**G. Clasificación**
31. Conceptos sin regla ni clave conocida (deben salir «Sin categoría»), otros con regla base, otros con clave asignada a mano, y una factura emitida (solo toma categorías de ingreso).
32. Un emisor al que se le crea una **regla por emisor** durante la prueba, y la siguiente factura suya debe salir con ese origen.

### SAT simulado
Crea `pruebas/cliente-ficticio/sat-simulado.mjs`: un servidor HTTP mínimo, sin dependencias, que responde al mismo SOAP que `src/lib/sat.ts` (lee `expresionImpresa`, saca el UUID y contesta con un `<Estado>` de `Vigente`, `Cancelado` o `No Encontrado` según una tabla `uuid → estado` en `estados-sat.json`; con un UUID marcado `falla-una-vez`, la primera consulta devuelve 500 y la segunda funciona). Se usa con `SAT_URL_CONSULTA=http://localhost:4010/` en `.env.local`. Documenta cómo arrancarlo y que **solo funciona con la app corriendo en la misma máquina o con un túnel**: la app publicada en Vercel no alcanza `localhost`.

### Resultado esperado
- `esperado.json` con el resumen de noviembre **calculado a mano** (mismo formato que `pruebas/conjunto-resumen/esperado.json`): ingresos, gastos, gastos deducibles, IVA trasladado, IVA acreditable, retenciones a favor y por enterar, por categoría. Si algo cambia en una regla, se corrige a mano, **nunca copiando lo que da el programa**.
- `facturas.json` con lo que la base guardaría y el XML no trae (estado de revisión, estado SAT, marca de deducible, claves asignadas a mano), como en el conjunto existente.
- La cuenta de qué facturas entran al resumen y cuáles quedan fuera, con su motivo (canceladas, por revisar, por confirmar, tipo P, duplicadas, de otro cliente).

### Guion de uso
`guion-prueba.md`: pasos numerados para recorrer la plataforma con este material, cada uno con la **casilla del resultado esperado** (☐ pasó / ☐ no pasó):
1. Crear en `/usuarios`: un contador (con ambos clientes asignados), un auxiliar (solo el pequeño) y un usuario del portal del cliente. Las contraseñas de prueba **no se escriben en ningún archivo del repositorio**.
2. Dar de alta los dos clientes con sus RFC.
3. Importar `lista-69b-practica.csv` en `/configuracion`.
4. Subir octubre, aprobar y **cerrar** el periodo; intentar cambiar una factura cerrada (debe pedir motivo y quedar en la bitácora).
5. Subir noviembre por tipo de archivo, en el orden de los casos; para cada uno, qué se debe ver en la bandeja de entrada, en la ficha del cliente, en la bandeja de revisión y en el detalle.
6. Aprobar, corregir (con historial) y rechazar; aprobar en lote; crear la regla por emisor.
7. Comparar el resumen de noviembre con `esperado.json`; exportar a Excel, CSV y PDF y comparar las cifras.
8. Entrar como auxiliar y como usuario del portal; comprobar que ven solo lo suyo y que el auxiliar no ve la bitácora ni la configuración.
9. Búsqueda por folio fiscal (completo y parcial) de una factura de cada estado.
10. Enlace del cliente: subir un XML con el enlace y la contraseña.

### Prueba automática
`pruebas/cliente-ficticio.test.mjs` (sin base de datos), a imitación de la del conjunto del resumen: lee cada XML con `leerCfdi`, comprueba los rechazos esperados (B), calcula el resumen con `calcularResumen` y compara con `esperado.json`; también que cada PDF sintético se lea con los datos esperados y que `lista-69b-practica.csv` la lea `leerLista69b` con el número de filas y la fecha correctos. `npm test` debe seguir sin fallos.

### Generador
`pruebas/cliente-ficticio/generar.mjs`, con semilla fija, que escriba todo el material (XML, PDF, imágenes, ZIP, CSV y `estados-sat.json`) en `pruebas/cliente-ficticio/material/`. Debe poder borrarse y regenerarse con el mismo resultado byte a byte (salvo las fechas de generación, que no deben aparecer). Los XML llevan sello y certificado de relleno: **no se validará el sello** y el SAT real los marcaría «no encontrada»; dilo en el LEEME.

### Cómo entregar
1. Un `LEEME.md` con la historia del cliente, la tabla de casos (número, archivo, qué prueba, resultado esperado) y los avisos anteriores.
2. Todo lo anterior, en `pruebas/cliente-ficticio/`.
3. Un informe corto: qué casos no se pudieron construir o dependen de algo que falta, y **cualquier error real que hayas encontrado en la plataforma** al probarlo (con el archivo que lo provoca y el resultado esperado frente al obtenido).

### Criterios de aceptación
- `npm test`, `npx tsc --noEmit` y `npx eslint src pruebas` sin errores.
- Los 32 casos tienen su archivo y su resultado esperado.
- `generar.mjs` reproduce el material idéntico dos veces seguidas.
- Ningún dato real: ni RFC, ni nombre, ni UUID de personas o empresas reales. Los RFC inventados tienen el formato válido pero no se toman de ningún listado.
- Ninguna contraseña ni clave en el repositorio.
