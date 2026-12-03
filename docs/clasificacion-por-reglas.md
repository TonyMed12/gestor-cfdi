# Clasificación por reglas: diseño completo y plan de construcción

Documento para armar el motor de clasificación del sistema **sin inteligencia artificial**. La clasificación es el corazón del proyecto: de ella dependen el resumen, la deducibilidad, el IVA acreditable y cuánto trabajo le ahorra el sistema al contador.

Voz impersonal (decisión D-01). Los criterios fiscales marcados con **[validar]** los redactó el equipo de desarrollo y deben confirmarse con un contador antes de usarse como regla definitiva.

---

## 1. Objetivo y principios

**Objetivo:** que cada concepto de cada factura llegue a la bandeja ya con su categoría, su deducibilidad y su IVA acreditable propuestos, con un **motivo legible** de por qué, y que el contador solo apruebe o corrija la excepción.

Principios:
1. **Determinista y explicable.** El mismo concepto siempre da el mismo resultado y siempre dice por qué («Clave 15101505, combustibles: regla base»).
2. **Por capas, de lo más específico a lo más general.** Una decisión del contador siempre gana sobre una regla del sistema.
3. **Nunca adivinar en silencio.** Si dos reglas contradicen, el concepto se marca **dudoso** y sube en la prioridad de revisión; si ninguna aplica, queda **sin clasificar**.
4. **Las reglas son datos, no código.** El contador las ve, las edita y las prueba; no se necesita un desarrollador para cambiar una.
5. **El sistema propone y el contador decide** (RN-05). Solo las capas de confianza alta podrán alimentar la aprobación automática (O-17).
6. **Se mide.** Un conjunto de conceptos etiquetados por el contador dice cuánto acierta el motor y si un cambio lo mejora o lo empeora.

---

## 2. Cómo clasifica hoy y qué falta

Hoy (archivo `src/lib/categorias-por-defecto.ts`, función `elegirCategoria`), por cada concepto y en este orden:

| Paso | Regla | Tamaño |
|---|---|---|
| 1 | Clave asignada a mano por el contador (tabla `clave_categoria`) | Las que el contador cree |
| 2 | Regla por emisor, por RFC (tabla `regla_emisor`) | Las que el contador cree |
| 3 | Regla base por clave exacta del SAT (`reglas-base-claves.ts`) | **424 claves** de un catálogo de decenas de miles |
| 4 | Sugerencia por **división** (los dos primeros dígitos de la clave) | **14 divisiones** de unas 55 |
| 5 | Sin clasificar | El resto |

En facturas emitidas solo se proponen categorías de ingreso («Servicios prestados» si la clave está entre los segmentos 70 y 94; «Ventas de bienes» si no). Hay 15 categorías iniciales: 12 de gasto y 3 de ingreso. La deducibilidad es un solo dato por categoría (`deducible_default`) que la factura puede sobrescribir; el IVA acreditable sigue una regla única (`iva.ts`: 16 % u 8 %, solo si el gasto es deducible).

**Brechas** (en orden de impacto):

| # | Brecha | Consecuencia |
|---|---|---|
| B1 | Cobertura baja: 424 claves exactas y 14 divisiones | La mayoría de los conceptos reales no tiene sugerencia |
| B2 | Solo se usa la clave del SAT. No se usa la descripción, el emisor por nombre o giro, el uso del CFDI, la forma de pago, el monto ni el historial | Se pierde la información más útil, sobre todo cuando la clave es genérica |
| B3 | Los tipos de comprobante no tienen regla propia: una **nómina** emitida por el cliente se trata como ingreso (es un gasto), un egreso no hereda la categoría de la factura que corrige, un pago o traslado no se distingue | Cifras equivocadas en el resumen |
| B4 | Una sola categoría plana, sin subcategorías ni porcentaje deducible | No se pueden representar restaurantes (parcialmente deducibles), inversiones ni nómina |
| B5 | La deducibilidad no considera la forma de pago, el uso del CFDI ni el régimen del cliente | Gastos pagados en efectivo, combustible o consumos aparecen como deducibles al 100 % |
| B6 | Sin motivo ni confianza: la pantalla dice solo el origen («Regla base») | El contador no sabe cuánto fiarse de cada propuesta |
| B7 | No se aprende del trabajo del contador | Cada corrección se repite una y otra vez |
| B8 | Sin medición | No se sabe si la clasificación mejora |

---

## 3. Diseño objetivo: ocho capas

Para cada concepto el motor recorre las capas en orden y se queda con la **primera que decide**, pero **evalúa también las siguientes** para detectar contradicciones (sección 5). Cada capa tiene una confianza fija.

| Capa | Nombre | Qué mira | Confianza | Origen |
|---|---|---|---|---|
| 0 | **Naturaleza del comprobante** | Tipo (I, E, P, N, T), emitida o recibida, relación con otro CFDI | no aplica | Reglas de la sección 4.1 |
| 1 | **Clave asignada a mano** | Clave del SAT → categoría elegida por el contador | 100 | `clave_categoria` |
| 2 | **Regla por emisor** | RFC → categoría (del contador, o aprendida y aceptada) | 95 | `regla_emisor` |
| 3 | **Regla específica de concepto** | Clave **y** palabra de la descripción coinciden | 90 | Sección 4.3 |
| 4 | **Regla base por clave exacta** | Clave de 8 dígitos | 85 | `REGLAS_BASE` |
| 5 | **Regla por uso del CFDI** | Inversiones (I01 a I08) y deducciones personales (D01 a D10) | 65 | Sección 4.5 |
| 6 | **Regla por prefijo de clave** | Clase (6 dígitos), familia (4) o segmento (2) | 70 / 60 / 50 | Sección 4.2 |
| 7 | **Regla por palabra clave sola** | Descripción, cuando la clave es genérica o no existe | 55 | Sección 4.4 |
| — | **Sin clasificar** | Nada aplica | — | Queda para el contador |

Niveles de confianza que se muestran: **Alta** (85 o más), **Media** (60 a 84) y **Baja** (menos de 60). Solo las capas 1 a 4 pueden ser Alta.

Después de elegir la categoría, el motor aplica las capas de **deducibilidad e IVA** (sección 6) y devuelve:

```ts
type ResultadoClasificacion = {
  categoria?: string;          // nombre de la categoría (o subcategoría)
  capa: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | null;
  origen: "mano" | "emisor" | "concepto" | "base" | "uso_cfdi" | "prefijo" | "palabra" | "historial";
  reglaId?: string;            // para poder abrirla y editarla
  confianza: number;           // 0 a 100
  motivo: string;              // «Clave 15101505 (combustibles): regla base»
  dudoso: boolean;             // dos capas decentes proponen categorías distintas
  alternativas: { categoria: string; capa: number; motivo: string }[];
  deducible: { porcentaje: number; motivo: string };   // 100, 8.5, 0...
  alertas: string[];           // «Pago en efectivo mayor a 2,000», «Uso del CFDI S01»...
};
```

---

## 4. Las reglas, una por una

### 4.1 Capa 0: naturaleza del comprobante

| Caso | Regla | Dónde cambia respecto a hoy |
|---|---|---|
| Tipo **I** recibida | Gasto: clasificar por las capas 1 a 7 | Igual |
| Tipo **I** emitida | Ingreso: «Servicios prestados» o «Ventas de bienes» por el segmento de la clave; permitir reglas por receptor (cliente final) | Se amplía con reglas por RFC del receptor |
| Tipo **E** (egreso, nota de crédito) | **Hereda la categoría** de la factura que corrige (`CfdiRelacionados`, tipo de relación 01) y **resta**. Sin relacionado: se clasifica como una factura normal, con importe negativo y alerta | Hoy no hereda |
| Tipo **P** (pago) | **No se clasifica**: es el complemento de un pago. Queda fuera del resumen y sirve para marcar la factura PPD como pagada | Ya queda fuera del resumen; falta usarlo para el IVA |
| Tipo **N** (nómina) | La emite el **cliente como patrón**: es un **gasto** de sueldos y salarios aunque sea «emitida». Categoría «Sueldos y salarios»; no usa las categorías de ingreso | **Hoy se trata como ingreso: es un error** |
| Tipo **T** (traslado) | No se clasifica ni suma; solo se conserva | Falta la regla |
| Anticipos (clave `84111506`) y su compensación | Se identifican y se relacionan con la factura final; evitar duplicar el ingreso o el gasto **[validar]** | Falta |
| Moneda distinta de pesos | Clasificar igual; convertir con el tipo de cambio de la factura | Ya existe |

### 4.2 Capa 6: prefijos de clave por jerarquía

La clave del SAT tiene cuatro niveles: **segmento** (2 dígitos), **familia** (4), **clase** (6) y **producto** (8). Hoy se usa solo el producto (424 claves) y el segmento (14). Se propone una tabla de reglas por prefijo que se evalúa de lo más largo a lo más corto (**clase, familia y segmento**), generada a partir del catálogo oficial (el archivo `catCFDI_V_4_20261106.xls` está en el historial de git, en `docs/`).

Mapa inicial por **segmento**, para facturas **recibidas**. Es una propuesta de partida **[validar]** y se corrige con el catálogo y con el contador:

| Segmento | Qué cubre | Categoría propuesta |
|---|---|---|
| 10, 11, 12, 13 | Material vivo, mineral, químico, resinas y caucho | Compras de mercancía o insumos |
| 14 | Papel (el de escritura e impresión: papelería; el industrial y de empaque: insumos) | Gastos de oficina y papelería / Compras de mercancía o insumos por clase |
| 15 | Combustibles y lubricantes | Combustible (lubricantes: Mantenimiento y reparaciones) |
| 20 a 24 | Maquinaria y manejo de materiales | Maquinaria y equipo (inversión) |
| 25 | Vehículos y partes | Equipo de transporte (inversión) para el vehículo; Mantenimiento y reparaciones para partes y accesorios |
| 26 | Componentes de energía | Compras de mercancía o insumos |
| 27 | Herramientas | Herramientas y equipo menor |
| 30 | Componentes de construcción | Mantenimiento y reparaciones |
| 31, 32 | Componentes de manufactura y electrónicos | Compras de mercancía o insumos |
| 39, 40 | Iluminación, eléctrico, plomería y climatización | Mantenimiento y reparaciones |
| 41, 42 | Laboratorio y equipo médico | Compras de mercancía o insumos (revisar el giro) |
| 43 | Tecnologías de la información y telecomunicaciones | Equipo de cómputo y software |
| 44 | Equipo de oficina y papelería | Gastos de oficina y papelería |
| 45 | Imprenta, fotografía y audiovisual | Equipo de cómputo y software (equipo) / Publicidad y marketing (impresión) por clase |
| 46 | Seguridad y vigilancia | Seguridad y vigilancia |
| 47 | Limpieza | Limpieza y mantenimiento de oficinas |
| 48 | Equipo de servicio de alimentos | Compras de mercancía o insumos |
| 49 | Deportes y recreación | Gastos no deducibles **[validar]** |
| 50 | Alimentos, bebidas y tabaco | Compras de mercancía o insumos **si el giro lo justifica**; si no, Alimentos y restaurantes. Alerta «revisar giro» |
| 51 | Medicamentos | Compras de mercancía o insumos (giro) / Gastos médicos (persona física) |
| 52 | Electrodomésticos y electrónica de consumo | Mobiliario y equipo (inversión) |
| 53 | Ropa y uniformes | Uniformes (gasto) / Gastos no deducibles si es ropa personal **[validar]** |
| 54 | Joyería | Gastos no deducibles |
| 55 | Publicaciones | Gastos de oficina y papelería (suscripciones) |
| 56 | Muebles | Mobiliario y equipo de oficina (inversión) |
| 60 | Material educativo | Capacitación |
| 70 a 73 | Servicios agrícolas, minería, construcción y manufactura | Mantenimiento y reparaciones (72); servicios en general: Honorarios y servicios profesionales |
| 76, 77 | Limpieza industrial y medio ambiente | Limpieza y mantenimiento de oficinas |
| 78 | Transporte, almacenaje y mensajería | Fletes y paquetería |
| 80 | Gestión, consultoría, legal y personal | Honorarios y servicios profesionales; mercadotecnia: Publicidad y marketing |
| 81 | Ingeniería, investigación y servicios informáticos | Honorarios y servicios profesionales; informáticos: Equipo de cómputo y software (servicios) |
| 82 | Publicidad, edición y diseño | Publicidad y marketing |
| 83 | Servicios públicos y telecomunicaciones | Servicios (luz, agua, internet, teléfono) |
| 84 | Contabilidad, banca y seguros | Honorarios (contabilidad); Comisiones bancarias (banca); Seguros (seguros) |
| 85 | Salud | Gastos médicos |
| 86 | Educación | Capacitación |
| 90 | Restaurantes, hospedaje y viajes | Alimentos y restaurantes / Hospedaje / Viáticos por clase |
| 91 | Servicios personales y domésticos | Gastos no deducibles **[validar]** |
| 93, 94 | Servicios públicos del Estado y organizaciones | Impuestos y derechos (si es de gobierno); Donativos y cuotas (organizaciones) |
| 95 | Terrenos y edificaciones | Inversión en inmuebles |
| `01010101` | «No existe en el catálogo» | Sin clasificar por clave: pasa a las capas 5 y 7 |

Regla de uso: dentro de un segmento se prefiere la **clase** o la **familia** cuando hay una excepción conocida (por ejemplo, 1411 papel de escritura frente a 1412 papel industrial). Cada prefijo guarda su **confianza**: clase 70, familia 60, segmento 50.

### 4.3 Capa 3: regla específica de concepto (clave y palabra a la vez)

Sirve para claves **genéricas** donde la descripción aclara el uso. Ejemplo: una clave de servicios generales con la palabra «mantenimiento» va a Mantenimiento y reparaciones con confianza 90; con «honorarios», a Honorarios. Formato:

```
claves: ["80101500", "80101600"]   (o prefijo "8010")
palabras: ["asesoria", "consultoria"]
categoria: "Honorarios y servicios profesionales"
confianza: 90
```

### 4.4 Capa 7: diccionario de palabras clave

La descripción se normaliza antes de comparar: minúsculas, sin acentos, sin signos, números ignorados. Se compara por **palabra completa** (no por trozo: «papel» no debe activarse con «papelera»). Una regla puede tener palabras que **excluyen** (por ejemplo, «renta» no aplica si aparece «licencia» o «software»). Diccionario inicial **[validar]**:

| Palabras | Categoría | Observación |
|---|---|---|
| gasolina, magna, premium, diesel, combustible | Combustible | Exige pago no en efectivo (sección 6) |
| caseta, peaje, tag, telepeaje | Viáticos y transporte | |
| hotel, hospedaje, habitacion, estancia | Hospedaje | |
| restaurante, alimentos, comida, desayuno, cena, consumo, catering | Alimentos y restaurantes | Deducible parcial (sección 6) |
| telefonia, celular, plan de datos, internet, fibra | Servicios (luz, agua, internet, teléfono) | |
| energia electrica, suministro electrico, kwh | Servicios (luz, agua, internet, teléfono) | |
| agua potable, drenaje, alcantarillado | Servicios (luz, agua, internet, teléfono) | |
| gas lp, gas natural | Servicios (luz, agua, internet, teléfono) | |
| renta, arrendamiento, alquiler | Renta de local o equipo | Excluye: licencia, software, suscripcion |
| licencia, suscripcion, software, hosting, dominio, nube | Equipo de cómputo y software | |
| honorarios, asesoria, consultoria, notarial, legal, contable, auditoria | Honorarios y servicios profesionales | |
| poliza, seguro, prima | Seguros | |
| comision, manejo de cuenta, anualidad, terminal | Comisiones bancarias | |
| publicidad, anuncio, campana, lona, espectacular, impresion | Publicidad y marketing | |
| mantenimiento, reparacion, refaccion, afinacion | Mantenimiento y reparaciones | |
| curso, capacitacion, diplomado, colegiatura | Capacitación | |
| papel, toner, cartucho, folder, pluma, engrapadora | Gastos de oficina y papelería | |
| limpieza, jabon, cloro, desinfectante | Limpieza y mantenimiento de oficinas | |
| paqueteria, mensajeria, envio, guia | Fletes y paquetería | |
| derecho, predial, tenencia, licencia de funcionamiento | Impuestos y derechos | |
| multa, recargo, actualizacion, donativo (sin donataria) | Gastos no deducibles | **[validar]** |

### 4.5 Capa 5: uso del CFDI (catálogo c_UsoCFDI)

El **receptor** declara para qué usará la factura; es una pista fuerte, sobre todo de **inversiones**:

| Uso | Significado | Efecto propuesto |
|---|---|---|
| G01 | Adquisición de mercancías | Compras de mercancía o insumos (confianza 65) |
| G02 | Devoluciones, descuentos o bonificaciones | Tratar como egreso |
| G03 | Gastos en general | Sin efecto: se decide por clave, descripción o emisor |
| I01 | Construcciones | Inversión en inmuebles |
| I02 | Mobiliario y equipo de oficina por inversiones | Mobiliario y equipo (inversión) |
| I03 | Equipo de transporte | Equipo de transporte (inversión; topes **[validar]**) |
| I04 | Equipo de cómputo y accesorios | Equipo de cómputo y software (inversión) |
| I05 | Dados, troqueles, moldes, matrices y herramental | Maquinaria y equipo (inversión) |
| I06, I07 | Comunicaciones telefónicas y satelitales | Servicios (luz, agua, internet, teléfono) |
| I08 | Otra maquinaria y equipo | Maquinaria y equipo (inversión) |
| D01 a D10 | Deducciones personales (médicos, funerales, donativos, intereses, SAR, seguros, transporte escolar, ahorro, colegiaturas) | **Deducción personal**: no entra al resumen empresarial; se separa **[validar]** |
| S01 | Sin efectos fiscales | No deducible; no acredita IVA |
| CP01 | Pagos | Complemento de pago |
| CN01 | Nómina | Sueldos y salarios |

### 4.6 Reglas por emisor (capa 2)

- Se mantienen las del contador por RFC.
- **Catálogo de emisores conocidos** que viene precargado y se puede editar: suministro eléctrico, telefonía, bancos y aseguradoras, gasolineras, paquetería, plataformas de publicidad, autoridades fiscales (derechos e impuestos) y seguridad social. Se llena con RFC **verificados** uno por uno antes de publicarse; ninguno se escribe de memoria.
- **Reglas aprendidas** (sección 7): sugeridas por el sistema, aceptadas por el contador.

### 4.7 Reglas por monto: gasto o inversión

Un equipo de cómputo, un mueble o una herramienta de monto bajo es un **gasto del periodo**; de monto alto es una **inversión** (activo fijo) **[validar]**. El umbral es configurable por despacho, con un valor inicial que fija el contador. La depreciación queda fuera del alcance: el sistema solo **etiqueta** la inversión.

---

## 5. Contradicciones, desempate y «dudoso»

1. Se evalúan **todas** las capas aplicables, no solo la primera.
2. Si la primera capa que decide y otra capa de **confianza 65 o más** proponen categorías **distintas**, el resultado queda **dudoso**: se propone la de la primera capa, se guarda la alternativa y la factura sube de prioridad con la alerta «Clasificación dudosa: la clave sugiere X y la descripción sugiere Y».
3. Si coinciden, la confianza **sube** (por ejemplo +5, con tope de 99) y el motivo lo dice («clave y descripción coinciden»).
4. Una decisión del contador (capas 1 y 2) **nunca** se marca como dudosa.
5. Cada vez que el contador corrige un resultado, la corrección se guarda con la capa y la regla que había propuesto: es el insumo de la sección 7 y de la medición de la sección 10.

---

## 6. Deducibilidad e IVA por reglas

Hoy hay un solo dato por categoría. Se propone calcularla con **reglas apiladas** **[todas por validar con un contador]**:

| Regla | Efecto |
|---|---|
| Categoría | Define el **porcentaje deducible** base: 100 %, 0 % o parcial |
| Forma de pago **01 efectivo** y total mayor a 2,000 pesos | No deducible y no acredita IVA, con alerta (límite configurable) |
| Combustible pagado en efectivo, **de cualquier monto** | No deducible |
| **Alimentos y restaurantes** | Deducible solo al 8.5 % (el IVA sigue el mismo porcentaje) |
| Uso del CFDI **S01** | No deducible |
| Uso del CFDI **D01 a D10** | Deducción personal; fuera del resumen empresarial |
| Inversión en automóviles | Tope de deducción de la inversión y del arrendamiento diario |
| Método **PPD** sin complemento de pago | El IVA acreditable queda **pendiente** hasta que haya complemento |
| ObjetoImp **01** (no objeto de impuesto) | Sin IVA que acreditar |
| IVA a tasa 0 %, exento o fuera de 16 % y 8 % | Sin IVA acreditable (ya existe) |
| Factura cancelada o no vigente | Fuera de todo (ya existe) |
| **Régimen del cliente** | Los gastos se tratan distinto para ISR según el régimen (general de personas morales, actividad empresarial, RESICO). Se agrega el régimen al cliente y se documenta qué cambia |

El porcentaje deducible se aplica al **importe**; el IVA acreditable se calcula sobre la parte deducible. El resultado trae el **motivo** («Restaurante: deducible al 8.5 %»).

---

## 7. Aprendizaje por historial, sin IA

No es aprendizaje automático: es una **regla estadística simple y transparente**.

- Cuando para un mismo emisor (o para un emisor y una clave) el contador aprobó la **misma categoría** al menos **5 veces seguidas sin corregirla**, el sistema **sugiere** crear la regla por emisor: «Las últimas 5 facturas de este emisor se aprobaron en Servicios; ¿crear la regla?».
- Nada se aplica solo: la regla sugerida se acepta o se ignora (ya existe el flujo de T21 al corregir).
- La regla aprendida entra a la capa 2 con confianza 85 hasta que el contador la confirme; entonces pasa a 95.
- Si el contador corrige dos veces una regla aprendida, se desactiva y se avisa.

---

## 8. Categorías y subcategorías

Hoy: 15 categorías planas. Se propone un segundo nivel y un porcentaje deducible por categoría. **[validar con el contador cuál es el catálogo final]**

| Grupo | Subcategorías | % deducible inicial |
|---|---|---|
| Ingresos | Servicios prestados · Ventas de bienes · Otros ingresos | n. a. |
| Costo de ventas | Compras de mercancía o insumos | 100 |
| Gastos de operación | Gastos de oficina y papelería · Limpieza y mantenimiento de oficinas · Mantenimiento y reparaciones · Herramientas y equipo menor | 100 |
| Servicios | Servicios (luz, agua, internet, teléfono) · Renta de local o equipo | 100 |
| Profesionales | Honorarios y servicios profesionales · Capacitación | 100 |
| Viáticos y transporte | Combustible · Viáticos y transporte · Hospedaje · Fletes y paquetería | 100 (combustible con pago en efectivo: 0) |
| Alimentos | Alimentos y restaurantes | 8.5 |
| Finanzas | Comisiones bancarias · Seguros | 100 |
| Mercadotecnia | Publicidad y marketing | 100 |
| Seguridad | Seguridad y vigilancia | 100 |
| Inversiones | Equipo de cómputo y software · Mobiliario y equipo · Equipo de transporte · Maquinaria y equipo · Inversión en inmuebles | etiqueta de inversión |
| Personal | Sueldos y salarios (nómina) | 100 |
| Impuestos | Impuestos y derechos | según el caso |
| Otros | Donativos y cuotas · Gastos médicos (deducción personal) · Gastos no deducibles | 0 o personal |

Cambios de modelo: `categoria` gana `padre_id` (subcategoría), `porcentaje_deducible`, y un `tipo` (ingreso, gasto, inversión, nómina). Las **categorías propias de cada cliente** (que ya existen) pueden colgar de un grupo.

---

## 9. Datos, almacenamiento y pantallas

### 9.1 Tablas nuevas (scripts de `supabase/`, desde el 52)

| Tabla | Para qué | Columnas principales |
|---|---|---|
| `regla_clasificacion` | Todas las reglas editables, de cualquier capa | `id`, `despacho_id` (nulo: global), `tipo` (`concepto`, `prefijo`, `palabra`, `uso_cfdi`, `monto`), `patron`, `palabras`, `excluye`, `categoria_id`, `confianza`, `prioridad`, `activa`, `origen` (`base`, `contador`, `aprendida`), `creada_por`, `version` |
| `clasificacion_concepto` | Traza de cada decisión | `concepto_id`, `regla_id`, `capa`, `confianza`, `motivo`, `dudoso`, `alternativas` (jsonb), `version_reglas`, `evaluada_en` |
| `emisor_conocido` | Catálogo precargado de emisores | `rfc`, `nombre`, `categoria_id`, `verificado_por`, `verificado_en` |

Las tablas `clave_categoria` y `regla_emisor` se conservan (capas 1 y 2). `REGLAS_BASE` y `CATEGORIA_POR_DIVISION` se **migran** como filas de `regla_clasificacion` con `origen = base`.

### 9.2 Etapas para no romper nada

- **Etapa 1, motor puro:** módulo `src/lib/clasificacion/` en TypeScript, sin dependencias, con las reglas en archivos de datos, que devuelve `ResultadoClasificacion`. Se prueba solo, con el conjunto de la sección 10. La pantalla ya usa `elegirCategoria`; se cambia por el motor con el mismo contrato.
- **Etapa 2, reglas en la base:** las reglas pasan a la tabla y se editan desde pantalla.
- **Etapa 3, trazabilidad y aprendizaje.**

### 9.3 Pantallas

1. **Revisión:** junto a cada concepto, la categoría, un indicador de confianza (Alta, Media, Baja) y el **motivo** en una línea; si es dudoso, la alternativa y un botón «Usar la alternativa».
2. **Bandeja:** columna y filtro por confianza; las dudosas y de confianza baja arriba (se alinea con la prioridad de C-07).
3. **Reglas:** una sola pantalla con pestañas por tipo (emisor, clave, palabras, uso del CFDI), con buscador, activar o desactivar, y **«Probar»**: elegir una regla o una palabra y ver qué conceptos ya guardados cambiarían de categoría **antes** de guardarla.
4. **Claves del SAT:** conserva la asignación manual; muestra el prefijo (clase, familia, segmento) y la regla que aplicaría.
5. **Categorías:** jerarquía con porcentaje deducible.
6. **Tablero:** porcentaje de conceptos clasificados y de aceptados sin cambios (se alinea con RNF-06).

---

## 10. Medición: el conjunto de referencia

1. **Conjunto dorado:** 300 conceptos reales o ficticios **etiquetados por un contador** con su categoría correcta, repartidos entre los tipos de comprobante, claves genéricas y específicas, emisores conocidos y desconocidos. Archivo `pruebas/clasificacion/conjunto.json`.
2. **Prueba automática** que corre el motor contra el conjunto y falla si bajan las métricas.
3. **Métricas objetivo:**
   - **Cobertura** (conceptos con categoría propuesta): 90 % o más. Hoy se estima muy por debajo.
   - **Precisión de las propuestas de confianza Alta:** 97 % o más.
   - **Precisión global:** 85 % o más.
   - **Aceptadas sin cambios en la operación:** 70 % o más (el mismo criterio de la fase 3 del documento de requisitos).
4. **Informe de errores:** tabla de los conceptos mal clasificados con la capa que los produjo, para decidir si se corrige la regla o el catálogo.
5. **Casos de aceptación** que el motor debe pasar desde la primera etapa:

| Entrada | Resultado esperado |
|---|---|
| Recibida, clave de combustibles, forma de pago 03 | Combustible, Alta, deducible 100 % |
| Recibida, clave de combustibles, forma de pago 01 | Combustible, deducible 0 %, alerta de efectivo |
| Recibida, restaurante, 03 | Alimentos y restaurantes, deducible 8.5 % |
| Recibida, clave genérica de servicios, descripción «asesoría contable» | Honorarios, Media o Alta por clave y palabra |
| Recibida, uso I04, clave de computadoras | Equipo de cómputo y software, etiqueta de inversión |
| Emitida tipo N (nómina) | Sueldos y salarios (gasto), no ingreso |
| Egreso con relacionado de la categoría X | Categoría X, importe negativo |
| Pago (tipo P) | Sin clasificación, fuera del resumen |
| Clave `01010101`, descripción «renta de oficina» | Renta de local o equipo, Media por palabra |
| Clave de seguros con descripción «mantenimiento» | Dudoso: seguros contra mantenimiento |
| Emisor con regla del contador distinta de la clave | La del contador, Alta, sin dudoso |
| Clave sin ninguna regla ni descripción útil | Sin clasificar |

---

## 11. Plan de construcción

| Id | Tarea | Qué entrega | Horas |
|---|---|---|---|
| CL-01 | Tipos y esqueleto del motor | `src/lib/clasificacion/` con las capas, `ResultadoClasificacion` y pruebas del contrato | 4 |
| CL-02 | Prefijos por jerarquía | Tabla de reglas por clase, familia y segmento, generada del catálogo; sustituye a las 14 divisiones | 6 |
| CL-03 | Palabras clave y reglas de concepto | Diccionario de la sección 4.4 y las reglas de la 4.3, con normalización y exclusiones | 4 |
| CL-04 | Naturaleza del comprobante | Nómina como gasto, egreso que hereda la categoría, pago y traslado sin clasificar | 5 |
| CL-05 | Uso del CFDI y forma de pago | Capa 5 y alertas de efectivo y de uso S01 | 3 |
| CL-06 | Motivo, confianza y dudoso | Cálculo, textos legibles y desempate de la sección 5 | 5 |
| CL-07 | Pantalla de revisión con motivo | Indicador de confianza, motivo y alternativa | 4 |
| CL-08 | Conjunto dorado y métricas | 300 casos, prueba automática e informe de errores | 6 |
| CL-09 | Deducibilidad por reglas | Porcentaje, efectivo, combustible, restaurantes, S01 y PPD (sección 6) | 6 |
| CL-10 | Categorías con subcategorías | Script de base, jerarquía y porcentaje deducible, y pantalla de categorías | 8 |
| CL-11 | Reglas en la base y pantalla de reglas | `regla_clasificacion`, migración de las 424 y 14, y la pantalla con «Probar» | 10 |
| CL-12 | Aprendizaje por historial | Regla sugerida tras 5 aciertos seguidos | 6 |
| CL-13 | Emisores conocidos | Catálogo verificado y su pantalla | 4 |
| CL-14 | Perfil fiscal del cliente | Régimen del cliente y su efecto en la deducibilidad | 4 |

**Etapas recomendadas:**
- **Mínimo para la entrega (unas 24 a 28 horas):** CL-01, CL-02, CL-03, CL-04, CL-06, CL-07 y CL-08. Es lo que más sube la cobertura y corrige el error de la nómina, sin tocar la base de datos.
- **Siguiente (unas 20 horas):** CL-05, CL-09 y CL-10.
- **Después:** CL-11 a CL-14.

---

## 12. Fuera de alcance y riesgos

- **Fuera de alcance:** inteligencia artificial, depreciación de activos fijos, cálculo definitivo de impuestos y declaraciones.
- **Riesgo fiscal:** todo lo marcado **[validar]** puede cambiar con una reforma o resolución miscelánea. Los límites (2,000 pesos, 8.5 %, topes de automóviles) deben ser **configurables** y estar fechados.
- **Riesgo de datos:** una regla mal escrita afecta a todas las facturas futuras; por eso la pantalla de reglas debe poder **probar** antes de guardar y todo cambio queda en la bitácora.
- **Riesgo de cobertura:** sin el catálogo oficial cargado, CL-02 no puede generar prefijos; confirmar que el catálogo `catCFDI` está disponible.
- **Dependencia con otras observaciones:** C-07 (prioridad por confianza), O-13 (grupos y subcategorías en pantalla), O-17 (la aprobación automática solo usa capas de confianza Alta), RNF-06 (porcentaje de aceptadas sin cambios).
