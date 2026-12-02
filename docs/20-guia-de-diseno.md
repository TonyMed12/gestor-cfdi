# Guía de diseño

Cómo se arma una pantalla de esta aplicación: principios, tokens, componentes, patrón de página, reglas de redacción y qué hacer en cada pantalla que falta rediseñar.

- **Galería viva:** `/guia-diseno` (`src/app/guia-diseno/page.tsx`) muestra todos los componentes con datos inventados. No está en el menú. Si cambias un componente, revisa ahí cómo queda.
- **Código:** tokens en `src/app/globals.css`; componentes en `src/components/ui/`; íconos en `src/components/Iconos.tsx`; menú en `src/components/menu.tsx`.
- **Ya rediseñado (úsalo como modelo):** armazón y menú, `/entrada`, `/categorias`, `/claves`, `/reglas`, `/bitacora`, y los componentes compartidos `SubidorXml`, `TablaFacturas`, `BuscadorUuid`, `Paginacion`, `PanelFiltros`. Segunda fase: `/bandeja` (con vista rápida de la factura en un diálogo, `src/app/bandeja/VistaRapida.tsx`), `/revision/[id]` (documento en pestañas y decisión por pasos) y `/resumen` (cierre de periodo con `Asistente`, `src/app/resumen/CerrarPeriodo.tsx`). También: acceso (`/login`, `/verificacion` con el alta en tres pasos), `/usuarios` y sus páginas hijas, `/configuracion`, `/arco`, `/privacidad`, `/enviar/[token]` y `/portal`. Clientes: `/dashboard` (cifras, «Qué hacer hoy» y tabla con buscador), `/clientes` (alta con `Asistente`, `NuevoClienteForm`), `/clientes/eliminados`, la ficha `/clientes/[id]` repartida en secciones con `PestanasCliente` (`src/app/clientes/[clienteId]/PestanasCliente.tsx`: Archivos · Recibir facturas · Periodos · Faltantes · Ajustes y datos; las tres de la ficha van por `?vista=`), la subida en tres pasos (`SubirArchivos`), la vista previa del original en un diálogo desde la fila (`VistaPreviaRapida.tsx`), `/clientes/[id]/faltantes` (aviso al cliente con `Asistente`), `/clientes/[id]/datos` (eliminación con `Asistente peligro` + `DialogoConfirmacion`) y `/clientes/[id]/periodos`.

## 1. Principios

1. **Cada pantalla dice qué es y qué sigue.** Título, una frase de «qué haces aquí», una sola acción principal y, al final, el aviso «Siguiente paso».
2. **Sobria y densa, no decorada.** Es una herramienta contable. Blanco sobre gris claro, un acento verde, tipografía IBM Plex. Sin degradados, sin ilustraciones, sin sombras fuertes.
3. **El color nunca es la única señal.** Todo estado lleva ícono y texto (`Insignia`). Los importes van en monoespaciado con cifras tabulares, alineados a la derecha.
4. **Nada en hexadecimal.** Las páginas usan clases de token (`bg-surface`, `text-danger-text`). Si falta un color, se agrega el token en `globals.css`.
5. **Accesible por defecto.** Contraste AA, foco visible (ya global), objetivos de clic de 40 px o más, etiquetas en todos los campos, `aria-*` donde haga falta, funciona con teclado y en móvil.
6. **Lenguaje llano.** Se escribe para un contador o un auxiliar, no para un programador. Los términos fiscales llevan su ayuda «¿Qué es esto?».
7. **Rediseñar no cambia el comportamiento.** Mismas acciones, mismos permisos, mismos datos.

## 2. Tokens (`src/app/globals.css`)

Se usan como clases de Tailwind: `bg-…`, `text-…`, `border-…`.

| Grupo | Tokens | Uso |
|---|---|---|
| Superficies | `bg`, `surface`, `surface-muted`, `surface-hover`, `paper` | fondo de la app; tarjetas y campos; cabeceras de tabla y zonas de soltar; fila bajo el cursor; hoja de la vista de factura |
| Bordes | `border`, `border-row`, `border-strong` | contorno de tarjetas; línea entre filas; contorno de campos y botones secundarios |
| Texto | `text`, `text-muted`, `text-soft` | principal; secundario; enlaces del menú |
| Acento | `accent`, `accent-hover`, `accent-soft`, `accent-soft-text`, `accent-tint` | botón primario; su hover; fondo activo; texto sobre fondo activo; fila seleccionada |
| Éxito | `success-soft`, `success-border`, `success-text`, `success` | aprobado, vigente, guardado |
| Aviso | `warn-soft`, `warn-border`, `warn-text`, `warn`, `warn-tint` | pide atención; `warn-tint` es el fondo de avisos largos |
| Error | `danger-soft`, `danger-border`, `danger-text`, `danger`, `danger-hover` | errores, borrar, cancelada |
| Información | `info-soft`, `info-border`, `info-text`, `info` | explicaciones, estados en curso |
| Neutro | `neutral-soft`, `neutral-border`, `neutral-text` | estados sin urgencia, etiquetas |
| Sombras | `shadow-card`, `shadow-pop`, `shadow-modal`, `shadow-paper` | tarjetas; paneles flotantes y avisos breves; diálogo; hoja de factura |
| Radios | `rounded-control` (8 px), `rounded-card` (12 px), `rounded-paper` (6 px) | botones y campos; tarjetas y avisos; hoja de factura |
| Tipografía | `text-display` 28, `text-title` 20, `text-subtitle` 17, `text-body` 15, `text-sm` 14, `text-small` 13, `text-micro` 12 | título de página; título de paso; título de tarjeta; tablas y párrafos; descripciones; insignias y notas; sobretítulos |

Nombres anteriores que siguen funcionando (no los uses en código nuevo): `warn-soft-text` (= `warn-text`), `sat-soft`, `sat-soft-text` (= información).

**Equivalencias para quitar hexadecimales** de las pantallas pendientes:

| Antes | Ahora |
|---|---|
| `border-[#8A96A3]`, `border-[#C9D1DA]` | `border-border-strong` |
| `border-[#EEF1F4]` | `border-border-row` |
| `bg-[#EEF1F4]`, `bg-[#F6F8FA]`, `bg-[#F8FAFB]` | `bg-neutral-soft` o `bg-surface-muted` |
| `text-[#374151]`, `text-[#6B7280]` | `text-text-soft`, `text-text-muted` |
| `text-[#B42318]` | `text-danger-text` (mejor: `<ErrorCampo>` o `<Aviso tono="error">`) |
| `bg-[#FDF0EE]` + `border-[#F3C2BD]` | `<Aviso tono="error">` |
| `bg-[#FFF8E6]`/`[#FFF6E6]` + `border-[#E7C873]` | `<Aviso tono="aviso">` |
| `bg-[#EEF9F5]`/`[#E3F4EF]`/`[#F1FAF7]` + `border-[#B7E4D8]`, `text-[#0F6B57]`/`[#0B4F42]` | `<Aviso tono="exito">` |
| `bg-[#F3FAF8]` | `bg-accent-tint` (o `<Fila seleccionada>`) |
| `bg-[#EEF4FF]` | `bg-info-soft` |
| `text-[30px] font-bold` (h1) | `<EncabezadoPagina>` |
| `text-[15px]`, `text-[13px]` | `text-body`, `text-small` |
| `rounded-xl border border-border bg-surface` | `<Tarjeta>` |

## 3. Componentes

Todos están en `src/components/ui/`. Los marcados **(navegador)** llevan `"use client"`; el resto sirve en componentes del servidor y del navegador.

### Boton — `Boton.tsx`
`Boton` props: `variante` (`primario` | `secundario` | `sutil` | `peligro` | `peligro-sutil`; por defecto `primario`), `tamano` (`sm` 40 px | `md` 44 px | `lg` 48 px), `completo`, `icono`, `iconoFinal`, `cargando`, `textoCargando`, más los de `<button>` (`type` por defecto `"button"`).
`BotonEnlace` props: `href`, `externo`, y los mismos de aspecto; con `download` o `externo` usa `<a>`, si no `next/link`.
`clasesBoton({ variante, tamano, completo, className })` da las clases para otro elemento.
```tsx
<Boton type="submit" cargando={enviando} textoCargando="Guardando…">Guardar cambios</Boton>
<BotonEnlace href="/bitacora/exportar" download variante="secundario" icono={<IconoDescargar size={16} />}>Exportar a CSV</BotonEnlace>
```
Regla: **un solo primario** por pantalla o por tarjeta. Borrar y rechazar usan `peligro` o `peligro-sutil`.

### Insignia — `Insignia.tsx`
`Insignia` props: `tono` (`exito` | `aviso` | `error` | `info` | `neutro`), `icono` (por defecto el del tono; `false` lo quita), `className`.
`InsigniaEstado` props: `tipo` (`revision` | `archivo` | `sat` | `periodo`), `estado`. Toma texto, tono e ícono de los catálogos `ESTADO_REVISION`, `ESTADO_ARCHIVO`, `ESTADO_SAT_INSIGNIA`, `ESTADO_PERIODO` (un solo lugar para nombrar estados). Con `tipo="sat"` antepone «SAT:» y sin estado dice «Sin consultar».
```tsx
<InsigniaEstado tipo="revision" estado={f.estadoRevision} />
<Insignia tono="aviso">PPD sin complemento</Insignia>
```
`Badge` (`src/components/Badge.tsx`, props `variant`: `success` | `warn` | `neutral` | `sat`) sigue existiendo y ahora dibuja una `Insignia` sin ícono. Al rediseñar una pantalla, cámbialo por `Insignia` o `InsigniaEstado` y borra los mapas locales de estados (`estadoLabel`, `ESTADO_ARCHIVO` locales).

### Tarjeta, TarjetaCifra, RejillaCifras — `Tarjeta.tsx`
`Tarjeta` props: `titulo`, `descripcion`, `acciones`, `relleno` (por defecto `true`; `false` para tablas y listas a sangre), `nivelTitulo` (2 | 3), `id`, `etiqueta` (aria-label si no hay título), `className`.
`TarjetaCifra` props: `etiqueta`, `valor`, `nota`, `tono`, `href` (toda la tarjeta es enlace), `icono`. `RejillaCifras` props: `etiqueta`.
```tsx
<RejillaCifras etiqueta="Resumen de pendientes">
  <TarjetaCifra etiqueta="Por revisar" valor={12} tono="aviso" nota="Apruébalas en la bandeja" href="/bandeja" />
</RejillaCifras>
<Tarjeta titulo="Archivos del cliente" relleno={false} acciones={<Boton>Subir facturas</Boton>}>…</Tarjeta>
```

### Tabla — `Tabla.tsx`
Piezas sobre `<table>` real: `Tabla` (props `etiqueta`, `minAncho` px, `maxAlto` px: con él la cabecera queda fija), `Th` (`alinear`), `ThAcciones` (`texto`), `Fila` (`seleccionada`, `interactiva`), `Td` (`alinear`, `numero`, `mono`, `atenuada`), `TablaCargando` (`columnas`, `filas`).
```tsx
<Tarjeta titulo="Reglas" relleno={false}>
  {reglas.length === 0 ? <EstadoVacio … /> : (
    <Tabla etiqueta="Reglas por emisor" minAncho={520}>
      <thead><tr><Th>RFC</Th><Th alinear="derecha">Total</Th><ThAcciones /></tr></thead>
      <tbody>{reglas.map((r) => (
        <Fila key={r.rfc}><Td mono>{r.rfc}</Td><Td alinear="derecha" numero>{dinero(…)}</Td><Td alinear="derecha">…</Td></Fila>
      ))}</tbody>
    </Tabla>
  )}
  <div className="border-t border-border"><Paginacion … /></div>
</Tarjeta>
```
Reglas: importes y conteos con `numero` y `alinear="derecha"`; RFC, UUID y claves con `mono`. La tabla vacía no se dibuja: en su lugar va `EstadoVacio`. **No pongas `Ayuda` dentro de una tabla** (el contenedor con desplazamiento recorta el panel): ponla en `acciones` de la tarjeta o en el encabezado. Para facturas usa `TablaFacturas` (`src/components/TablaFacturas.tsx`, props `facturas`, `mostrarCliente`).

### Campo — `Campo.tsx`
`CampoTexto`, `CampoSeleccion`, `CampoArea`: props `id` (obligatorio), `etiqueta`, `ayuda`, `error`, `opcional`, `extra` (junto a la etiqueta, por ejemplo una ayuda), `claseCampo` (clases de la envoltura: ancho), más los del control nativo. Enlazan solos `aria-invalid` y `aria-describedby`.
`Campo` (envoltura para un control propio), `Casilla` (`etiqueta`, `ayuda`), `ErrorCampo` (mensaje de error con ícono y `role="alert"`), `clasesControl({ invalido, compacto, className })` para un `<select>` suelto dentro de una tabla.
```tsx
<CampoTexto id="rfc" name="rfc" etiqueta="RFC" extra={<AyudaTermino termino="rfc" />}
  ayuda="12 o 13 caracteres, sin espacios." error={errores.rfc} className="font-mono uppercase" claseCampo="w-full sm:w-[220px]" />
```
`CampoContrasena` — `CampoContrasena.tsx` **(navegador)**: mismas props que `CampoTexto` (sin `type`), con botón «Mostrar / Ocultar». Lo usan el inicio de sesión, el alta de usuario y el enlace del cliente. Para que vuelva a ocultarse después de enviar el formulario, cámbiale la `key`.
```tsx
<CampoContrasena id="contrasena" name="contrasena" etiqueta="Contraseña" required autoComplete="current-password" />
```

### Aviso y BandaResultado — `Aviso.tsx`
`Aviso` props: `tono`, `titulo`, `accion` (botón que resuelve lo que dice), `resultado` (true si responde a algo que la persona acaba de hacer), `compacto`, `className`. Con `tono="error"` usa `role="alert"`.
`BandaResultado` props: `ok`, `error`: región `aria-live` siempre montada para el resultado de una acción.
```tsx
<Aviso tono="aviso" titulo="Quedan 4 facturas por revisar en octubre"
  accion={<BotonEnlace href="/bandeja?…" tamano="sm" variante="secundario">Ver en la bandeja</BotonEnlace>}>
  No se puede cerrar el periodo hasta aprobarlas o rechazarlas.
</Aviso>
<BandaResultado ok={resultado.ok} error={resultado.error} />
```

### Avisos breves (toast) — `Toast.tsx` (navegador)
`avisar(texto, tono = "exito")` desde cualquier componente del navegador. `RegionAvisos` ya está montada en `src/app/layout.tsx`. Los de error no se quitan solos. Úsalo para confirmar algo que no tiene lugar propio en la página («Se guardó la categoría»); si el resultado es largo o pide acción, usa `Aviso`.

### DialogoConfirmacion — `Dialogo.tsx` (navegador)
Props: `abierto`, `titulo` (la pregunta), `children` (consecuencias), `textoConfirmar` (la acción con sus palabras), `textoCancelar`, `peligro`, `cargando`, `error`, `alConfirmar`, `alCancelar`. Sustituye a `window.confirm` y a los `role="alertdialog"` hechos a mano.
```tsx
<DialogoConfirmacion abierto={confirmando} titulo={`¿Borrar la regla del RFC ${rfc}?`} textoConfirmar="Sí, borrar la regla"
  peligro cargando={enviando} error={error} alConfirmar={borrar} alCancelar={() => setConfirmando(false)}>
  <p className="m-0">Las facturas de este emisor volverán a clasificarse por la clave de cada concepto.</p>
</DialogoConfirmacion>
```

### Pestañas — `Pestanas.tsx` (navegador)
`PestanasEnlace` props: `etiqueta`, `pestanas: { href, etiqueta, activa, cuenta? }[]` — cada pestaña es una URL (el servidor decide el contenido). `Pestanas` props: `etiqueta`, `pestanas: { id, etiqueta, cuenta?, contenido }[]`, `inicial` — cambia de panel sin recargar.

### Página — `Pagina.tsx`
`EncabezadoPagina` props: `titulo`, `descripcion` (una frase), `contexto` (texto sobre el título: el despacho), `migas` (`{ etiqueta, href? }[]`; si hay migas no se muestra `contexto`), `acciones`, `children` (insignias o conteos bajo el título).
`Migas` props: `migas`. `EstadoVacio` props: `icono`, `titulo`, `descripcion`, `accion`, `compacto`. `Esqueleto` (`className`), `EsqueletoPagina` (`cifras`, `filas`) para archivos `loading.tsx`.

### Marco de páginas sin menú — `MarcoPublico.tsx`
Para las páginas que no llevan `AppShell` (`/login`, `/verificacion`, `/enviar/[token]`, `/privacidad`): la marca arriba, el `<h1>`, el contenido en una columna y al pie un enlace discreto al aviso de privacidad (se abre en otra pestaña). Props: `titulo`, `descripcion`, `ancho` (`estrecho` 420 px | `medio` 560 | `amplio` 640 | `lectura` 720; por defecto `estrecho`), `centrado` (columna a media altura), `enlacePrivacidad` (`false` en la propia página del aviso), `notaPie` (frase antes del enlace). Dentro van `Tarjeta`, `Aviso` y formularios como en cualquier página.
```tsx
<MarcoPublico titulo="Iniciar sesión" descripcion="Entra con el correo y la contraseña que te dio tu despacho." centrado>
  <Tarjeta etiqueta="Datos para entrar"><LoginForm /></Tarjeta>
</MarcoPublico>
```

### Recorrido del proceso — `Recorrido.tsx`
`RecorridoProceso` props: `actual` (`recibir` | `leer` | `revisar` | `resumir` | `cerrar`), `enlaces` (destino propio de alguna etapa, por ejemplo con el cliente ya filtrado).
`SiguientePaso` props: `texto`, `detalle`, `href`, `etiqueta` (texto del enlace), `listo` (cambia a «Todo al día»).
```tsx
<RecorridoProceso actual="revisar" enlaces={{ resumir: `/resumen?cliente=${id}` }} />
<SiguientePaso texto="Revisa las 12 facturas pendientes" href="/bandeja" etiqueta="Ir a la bandeja de revisión" />
```

### Asistente por pasos — `Asistente.tsx` (navegador) y `Pasos.tsx`
`Asistente` props: `titulo`, `pasos: PasoAsistente[]`, `paso` y `alCambiarPaso` (solo si lo controlas desde fuera), `textoTerminar`, `alTerminar`, `resumen` (se muestra al terminar), `alCancelar`, `textoCancelar`, `peligro` (opcional: el botón del último paso va en rojo, para tareas que borran o no se pueden deshacer; así lo usa `EliminarDatos`).
`PasoAsistente`: `id`, `titulo` (corto), `encabezado`, `descripcion`, `contenido`, `puedeSeguir`, `motivoBloqueo`, `textoSiguiente`, `alSiguiente`, `sinAtras`. `alSiguiente` y `alTerminar` pueden ser asíncronos: devolver `false` no avanza; devolver un texto no avanza y lo muestra como error.
`IndicadorPasos` props: `pasos: { id, titulo }[]`, `actual`, `etiqueta`, `terminado` — solo el dibujo del progreso, para flujos que se guían solos (así lo usa `SubidorXml`).
```tsx
<Asistente titulo="Cerrar el periodo de octubre 2026" textoTerminar="Cerrar el periodo"
  alTerminar={async () => { const r = await cerrarPeriodo(id, mes); return r.error ?? true; }}
  resumen={<Aviso tono="exito" resultado titulo="Octubre 2026 quedó cerrado">…</Aviso>}
  pasos={[
    { id: "sat", titulo: "Consultar al SAT", contenido: <ReconsultarPeriodo … />, puedeSeguir: consultado, motivoBloqueo: "Consulta al SAT para continuar." },
    { id: "pendientes", titulo: "Resolver pendientes", contenido: … , puedeSeguir: pendientes === 0 },
    { id: "exportar", titulo: "Exportar", contenido: … },
    { id: "cerrar", titulo: "Cerrar", contenido: … },
  ]} />
```

### Ayuda «¿Qué es esto?» — `Ayuda.tsx` (navegador) y `glosario.ts`
`AyudaTermino` props: `termino`, `etiqueta` (texto visible; sin él, solo el ícono), `alinear` (`izquierda` | `derecha`). `Ayuda` props: `titulo`, `children`, `etiqueta`, `alinear` para un texto propio.
Términos del glosario: `cfdi`, `uuid`, `rfc`, `estadoSat`, `pue`, `ppd`, `complementoPago`, `ivaTrasladado`, `ivaAcreditable`, `retencion`, `deducible`, `claveSat`, `usoCfdi`, `regimenFiscal`, `notaCredito`, `categoria`, `periodo`, `periodoCerrado`, `porConfirmar`, `excluida`, `tipoCambio`, `lista69b`, `alertaFactura`, `faltante`. Para uno nuevo agrega la entrada en `glosario.ts`.

### VistaFactura — `VistaFactura.tsx`
La «hoja de papel» armada con los datos leídos. Props: `factura: DatosVistaFactura`, `tamano` (`completa` | `miniatura`), `maxConceptos`. Adaptadores: `datosDeFactura(factura: Factura)` y `datosDeDetalle(detalle: DetalleCfdi, { estadoSat, fuente })`. El estado ante el SAT aparece como sello.
```tsx
<VistaFactura factura={datosDeFactura(factura)} />
<VistaFactura factura={datosDeDetalle(d, { estadoSat: sat?.estado, fuente: esPdf ? "pdf" : "xml" })} />
<VistaFactura factura={datosDeFactura(f)} tamano="miniatura" />
```
Campos opcionales de `DatosVistaFactura` (los llena `datosDeFactura`; `datosDeDetalle` no): `tipoCambio` (`number | null`; con `null` en una factura en otra moneda la hoja dice «falta capturarlo»; sin enviarlo no se menciona), `tipoCambioOrigen` (`xml` | `manual`) y `pagos` (`{ parcialidades, pagado, saldoInsoluto }` de una factura PPD; con 0 parcialidades dice «sin complemento de pago»). Con tipo de cambio, bajo el total aparece su equivalente en pesos.

### VistaPreviaArchivo — `VistaPreviaArchivo.tsx` (navegador)
El archivo original: PDF incrustado, imagen con zoom, XML con formato; con estados de carga y error, «Abrir en otra pestaña» y «Descargar». Props: `tipo` (`pdf` | `imagen` | `xml`), `nombre`, `obtenerUrl` (acción que firma una URL nueva) o `url`, `alto` (px), `cargarAlAbrir` (`false`: espera a que la persona pida la vista).
```tsx
// Página del servidor: la acción se pasa ya ligada a la ruta del archivo.
<VistaPreviaArchivo tipo={archivo.tipo} nombre={nombre} obtenerUrl={urlArchivo.bind(null, archivo.ruta_original)} />
```
Notas: la URL firmada vence en 60 segundos, por eso cada acción pide una nueva. La política de contenido de `next.config.ts` ya permite el dominio de Supabase en `frame-src`, `img-src` y `connect-src`; si el almacenamiento cambia de dominio hay que agregarlo. En algunos teléfonos el PDF incrustado no se ve: el componente lo avisa y ofrece abrirlo aparte. La descarga usa el parámetro `download` de las URL firmadas de Supabase. Reemplaza a `VerArchivo` donde haya espacio para ver el documento; `VerArchivo` puede quedarse para un enlace suelto en una fila.

### TarjetaArchivo e IconoArchivo — `TarjetaArchivo.tsx`
`TarjetaArchivo` props: `nombre`, `tipo` (si falta se deduce de la extensión), `estado` (estado del archivo, se dibuja con `InsigniaEstado`), `detalle`, `aviso` (motivo del error en texto), `href`, `acciones`, `miniatura` (por ejemplo `<VistaFactura tamano="miniatura" />`), `variante` (`fila` | `tarjeta`). `IconoArchivo` props: `tipo`, `nombre`, `grande`.

### Compartidos ya unificados (`src/components/`)
`AppShell` (`active`, `ancho`: `normal` | `completo`), `Paginacion`, `PanelFiltros`, `BuscadorUuid`/`ResultadosUuid`, `TablaFacturas`, `SubidorXml` (ahora en tres pasos; mismas props `enviar`, `etiqueta`, `aceptar`, `pista`). Sus props no cambiaron. `SubidorXml` ganó una opcional, `pasosPrevios` (`{ id, titulo }[]`): pasos que la persona ya hizo antes de llegar al subidor; se dibujan como hechos en el indicador y cuentan en el título («Paso 2 de 4»). Así el enlace del cliente muestra un solo recorrido: contraseña → elegir → revisar → resultado.

### Menú (`src/components/menu.tsx`, `datos-menu.ts`, `Sidebar.tsx`)
`MENU` es una lista de grupos con enlaces `{ href, etiqueta, icono, roles?, contador? }`. Sin `roles` lo ve el personal (administrador, contador, auxiliar); el rol `cliente` solo ve `/portal`. Para una pantalla nueva: una línea en su grupo. El enlace marcado es el más específico que contiene la URL actual; si ninguno la contiene, el que la página pasa en `<AppShell active>`. El nombre, el rol y el número de facturas por revisar se leen en el navegador con la sesión de la persona (`useDatosMenu`), porque `AppShell` también se usa dentro de componentes del navegador. El menú solo oculta enlaces: el permiso real lo revisan la página y la acción.

## 4. Patrón de página

```tsx
<AppShell active="/clientes">
  <EncabezadoPagina
    migas={[{ etiqueta: "Clientes", href: "/clientes" }, { etiqueta: cliente.razonSocial }]}
    titulo={cliente.razonSocial}
    descripcion="Los archivos de este cliente y lo que falta por hacer con ellos."
    acciones={<Boton icono={<IconoSubir size={16} />}>Subir facturas</Boton>}
  >
    <span className="font-mono">{cliente.rfc}</span>
  </EncabezadoPagina>

  <RecorridoProceso actual="leer" />          {/* solo en pantallas del flujo */}
  <Aviso tono="aviso" titulo="…" accion={…}>…</Aviso>   {/* lo que pide atención, antes del contenido */}
  <RejillaCifras etiqueta="…">…</RejillaCifras>           {/* si hay cifras */}

  <Tarjeta titulo="Archivos" relleno={false}>
    {lista.length === 0 ? <EstadoVacio … accion={…} /> : <Tabla …>…</Tabla>}
  </Tarjeta>

  <SiguientePaso texto="…" href="…" etiqueta="…" />
</AppShell>
```

Orden fijo: encabezado → recorrido → avisos → cifras → contenido → siguiente paso. Separación entre bloques: la da `AppShell` (24 px); no agregues márgenes.

- **Encabezado:** primer nivel con `contexto` (nombre del despacho); páginas hijas con `migas`. Una frase que empieza por lo que la persona hace o ve. Una acción principal.
- **Recorrido:** `/entrada` → `recibir`; ficha y detalle de archivo → `leer`; bandeja y revisión → `revisar`; resumen → `resumir`; cierre de periodo → `cerrar`. Catálogos y administración no lo llevan.
- **Estado vacío:** qué pasa, por qué y el botón para resolverlo. Distingue «no hay nada todavía» de «ningún resultado con estos filtros» (ahí la acción es «Quitar filtros»).
- **Sin permiso:** se muestra la pantalla en consulta con `<Aviso tono="info" titulo="Solo consulta">` que dice quién sí puede.
- **Carga:** `loading.tsx` con `<AppShell><EsqueletoPagina /></AppShell>`; dentro de tablas, `TablaCargando`.
- **Resultado de una acción:** junto a donde se hizo (`BandaResultado`, `ErrorCampo`), o `avisar()` si no tiene lugar propio. El error siempre dice qué hacer después.
- **Móvil:** las rejillas usan `auto-fit`; los formularios, `flex-wrap`; las tablas se desplazan dentro de su tarjeta. Prueba a 360 px de ancho.

## 5. Redacción

- **Tono:** de tú, directo, sin tecnicismos de sistema. «No se pudo leer el archivo», no «Error 500 al parsear».
- **Títulos:** sustantivos («Bandeja de revisión»). **Descripciones:** una frase que diga qué se hace ahí.
- **Botones:** verbo + objeto: «Subir facturas», «Agregar regla», «Cerrar el periodo». Nunca «Aceptar», «OK» ni «Enviar» a secas. En confirmaciones, «Sí, borrar la regla» / «Cancelar».
- **En curso:** gerundio con puntos suspensivos: «Guardando…», «Enviando…».
- **Éxito:** en pasado y con el dato: «Se asignó «Papelería» a 3 claves.»
- **Error:** qué pasó + qué hacer: «No se pudo guardar. Vuelve a intentarlo.» Si es de permiso, quién sí puede.
- **Vacío:** «Aún no hay…» + cómo empezar.
- **Estados:** siempre con los mismos nombres (los de `Insignia.tsx`): Por confirmar, Por revisar, Aprobada, Excluida; Recibido, Leyendo, Clasificado, Con error, Sin cliente; SAT: Vigente, Cancelada, No encontrada, Sin consultar; Abierto, Cerrado.
- **Números:** «1 factura» / «3 facturas» (cuida el singular). Importes con `dinero()`; fechas con día, mes abreviado y año («7 oct 2026»); periodos con `nombreMes()` («octubre 2026»).
- **Comillas:** angulares «así» para nombres de botones y categorías.
- **Términos fiscales:** la primera vez que aparecen en una pantalla llevan `AyudaTermino`.
- **No se menciona inteligencia artificial**: las sugerencias son «automáticas» (por clave, por regla).

## 6. Qué hacer en cada pantalla pendiente

En todas: cambiar el encabezado por `EncabezadoPagina`, las secciones por `Tarjeta`, las tablas por `Tabla`, los `Badge` y mapas locales de estado por `InsigniaEstado`, los botones a mano por `Boton`/`BotonEnlace`, los campos por `Campo*`, los hexadecimales por tokens (tabla de la sección 2), `window.confirm` y los `alertdialog` a mano por `DialogoConfirmacion`, y los párrafos de «no hay…» por `EstadoVacio`. No tocar acciones ni permisos.

| Pantalla | Recorrido | Qué armar |
|---|---|---|
| **Tablero** `/dashboard` | — | `RejillaCifras` con una `TarjetaCifra` por pendiente (sin leer, por revisar, con error, faltantes), cada una con `href` y `tono="aviso"` si es mayor que cero. Alertas de anomalías y lista 69-B como `Aviso tono="aviso"`/`"error"` con `accion` hacia la factura o el cliente. Tabla de clientes con `Tabla` (conteos con `numero`), fila «Al día» con `Insignia tono="exito"`; el buscador con `CampoTexto`. Al final `SiguientePaso` con lo más urgente (o `listo`). |
| **Clientes** `/clientes` | — | Lista en `Tabla` o rejilla de tarjetas. **Alta de cliente** (`NuevoClienteForm`) como `Asistente`: 1) RFC y razón social, 2) cómo recibirá facturas (enlace, correo), 3) resumen con botones «Subir sus facturas» y «Copiar enlace». `EstadoVacio` con «Agregar el primer cliente». |
| **Ficha del cliente** `/clientes/[id]` | `leer` | `EncabezadoPagina` con migas, RFC en `mono` y acción «Subir facturas». Separar en `PestanasEnlace` (`?vista=`): Archivos · Periodos · Faltantes · Ajustes. **Subir archivos** (`SubirArchivos`): mismos tres pasos que `SubidorXml` con `IndicadorPasos` (elegir → revisar lista → resultado), resultados por archivo con `TarjetaArchivo variante="fila"`. Archivos: `Tabla` o lista de `TarjetaArchivo` con `miniatura={<VistaFactura tamano="miniatura" />}` cuando hay factura leída. Ajustes: editar cliente, categorías propias, enlace de envío (`EnlaceEnvio`), correo para facturas (`CorreoEntrante`, `DireccionCorreo`) y consulta al SAT, cada uno en su `Tarjeta`. `CompletarDesdeXml` como `Aviso tono="info"` con su acción. |
| **Faltantes** `/clientes/[id]/faltantes` | `leer` | Lista de lo que falta en `Tabla`; el aviso al cliente (`AvisoCliente`) como `Asistente` corto: revisar la lista → revisar el mensaje → enviado (resumen con a quién y cuándo). Glosario: agregar `faltante`. |
| **Datos del cliente** `/clientes/[id]/datos` | — | Exportar: `Tarjeta` con `BotonEnlace download`. Eliminar (`EliminarDatos`): `Asistente` de tres pasos (qué se borra → exportar antes → escribir el nombre para confirmar) con `textoTerminar="Eliminar los datos del cliente"` y `DialogoConfirmacion peligro` al final. |
| **Detalle de archivo** `/clientes/[id]/archivos/[archivoId]` | `leer` | Dos columnas en escritorio (`AppShell ancho="completo"`): izquierda `VistaPreviaArchivo` (original), derecha `VistaFactura` con `datosDeDetalle`. En móvil, `Pestanas`: Original · Datos leídos · Historial. La **corrección de lectura con la imagen al lado** usa esta misma disposición: `VistaPreviaArchivo` fija a la izquierda y el formulario con `Campo*` a la derecha; los campos «PENDIENTE» con `error`. Errores del archivo con `Aviso tono="error"` y su botón (`ReprocesarPdf`, `ReintentarLectura`). Historial y relaciones en `Tarjeta` con `Tabla`. |
| **Periodos** `/clientes/[id]/periodos` y `[mesAnio]` | `resumir` | Lista de meses en `Tabla` con `InsigniaEstado tipo="periodo"` y conteos por estado; detalle del mes con `RejillaCifras` y `TablaFacturas`. `AyudaTermino termino="periodoCerrado"`. |
| **Bandeja de revisión** `/bandeja` | `revisar` | `TarjetaCifra` con el total pendiente; filtros en `PanelFiltros` (ya unificado). Cada fila: miniatura `VistaFactura`, emisor, total, `InsigniaEstado`, y las alertas de `AlertasFila` (anomalías, 69-B, PPD sin complemento, falta tipo de cambio) como `Insignia tono="aviso"`/`"error"` con texto. Aprobación en lote (`AprobacionEnLote`) como barra superior de la tarjeta, igual que la de `TablaClaves`, con `DialogoConfirmacion` y `BandaResultado`. Vacío: `SiguientePaso listo` + enlace al resumen. |
| **Revisión** `/revision/[id]` | `revisar` | Dos columnas (`ancho="completo"`): izquierda `VistaFactura` (y `Pestanas` para ver el original con `VistaPreviaArchivo`); derecha la decisión. Avisos de `AvisosFactura` con `Aviso` (PPD sin complemento con `AyudaTermino termino="ppd"`, anomalías, 69-B, periodo cerrado). Tipo de cambio y equivalente en pesos (`ExtrasFactura`) en una `Tarjeta` con `CampoTexto` e importes en `mono`. Conceptos en `Tabla` con `CampoSeleccion` compacto. Un solo primario «Aprobar»; «Corregir» secundario; «Rechazar» `peligro-sutil` con `CampoArea` para el motivo. Deducible e IVA acreditable con `AyudaTermino`. Después de decidir, `SiguientePaso` «Siguiente factura». Es componente del navegador: todos los `ui/` funcionan ahí. |
| **Resumen** `/resumen` | `resumir` / `cerrar` | Selector (`SelectorResumen`) con `CampoSeleccion`. `RejillaCifras` (ingresos, gastos, IVA trasladado, IVA acreditable, retenciones) con `AyudaTermino` en `acciones` de la tarjeta. Avisos de `AvisosResumen` (PPD sin complemento, moneda sin tipo de cambio, faltantes) con `Aviso` y `accion`. Tablas por categoría con totales en `numero`. Exportar: `BotonEnlace download` secundarios. **Cerrar periodo** (`CerrarPeriodo`) como `Asistente`: consultar al SAT → resolver pendientes (bloquea con `motivoBloqueo` y enlace a la bandeja filtrada) → exportar → cerrar (`textoTerminar="Cerrar el periodo"`), con `resumen` final. Periodo cerrado: `InsigniaEstado tipo="periodo"` y `Aviso tono="info"`. |
| **Inicio de sesión** `/login` | — | Tarjeta centrada (máx. 420 px) con `Logo`, `CampoTexto` de correo y contraseña, `Boton completo tamano="lg"` «Entrar», error con `Aviso tono="error"`. Enlace discreto a `/privacidad` al pie. Sin `AppShell`. |
| **Verificación en dos pasos** `/verificacion` | — | `Asistente` de alta: escanear el código → escribir el código de 6 dígitos (`CampoTexto inputMode="numeric"` en `mono`) → listo. Al entrar con el factor ya activo: una sola tarjeta con el campo del código. |
| **Usuarios** `/usuarios` | — | Alta (`NuevoUsuarioForm`) en `Tarjeta` con `Campo*`; rol con `CampoSeleccion` y `ayuda` que diga qué puede cada rol. Tabla con `Insignia` de rol y de activo/inactivo; activar/desactivar con `DialogoConfirmacion`. Acceso y dos pasos (`AccesoUsuario`) con `Casilla`. **Asignación de clientes** (`/usuarios/[id]/clientes`): migas, lista de `Casilla` con buscador y barra de guardado. **Archivos rechazados** (`/usuarios/rechazados`): `Tabla` con `IconoArchivo` y el motivo en texto. |
| **Clientes eliminados** `/clientes/eliminados` | — | `Tabla` con fecha, quién y motivo; `ReintentarArchivos` como `Boton secundario` con `BandaResultado`. |
| **Solicitudes ARCO** `/arco` | — | Lista en `Tabla` con `Insignia` del estado y días restantes (`tono="aviso"` cerca del plazo). Registrar y responder (`FormulariosArco`) con `Campo*`; responder como `Asistente` si tiene más de un paso. |
| **Configuración** `/configuracion` | — | Una `Tarjeta` por ajuste (`FormLimiteEfectivo`, `FormLista69b`), cada una con su `ayuda` y `BandaResultado`. Glosario: agregar `lista69b`. |
| **Enlace del cliente** `/enviar/[token]` | — | Sin `AppShell`. Columna de 640 px con `Logo`, título y para quién es. `DesbloquearForm` con `CampoTexto` y `Boton completo`. `SubidorXml` ya trae los tres pasos. Enlace vencido o cliente inactivo: `Aviso tono="aviso"` que diga a quién pedir uno nuevo. Texto para alguien que no es contador. |
| **Portal del cliente** `/portal` | — | `AppShell active="/portal"` (el menú del rol cliente solo trae ese enlace). Subida (`SubirPortal`) con los tres pasos; lista de sus archivos con `TarjetaArchivo` e `InsigniaEstado tipo="archivo"`. No mostrar categorías sugeridas ni notas internas. |
| **Aviso de privacidad** `/privacidad` | — | Pública, sin `AppShell`: columna de lectura (máx. 72 caracteres), `text-body`, títulos `text-title`. |

## 7. Lista de comprobación antes de entregar una pantalla

- [ ] Encabezado con `EncabezadoPagina`, una sola acción principal.
- [ ] Ningún color hexadecimal ni `text-[..px]` suelto.
- [ ] Todo estado con `Insignia`/`InsigniaEstado` (ícono + texto).
- [ ] Estado vacío con explicación y botón.
- [ ] Errores en lenguaje llano y con qué hacer después.
- [ ] Botones y casillas de 40 px o más; todo se alcanza con teclado.
- [ ] Se ve bien a 360 px de ancho.
- [ ] `npx tsc --noEmit`, `npx eslint <archivos>` y `node --test "pruebas/*.test.mjs"` sin errores nuevos.
