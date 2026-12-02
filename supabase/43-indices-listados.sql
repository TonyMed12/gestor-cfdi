-- M4. Índices para los listados y las búsquedas con 100 mil facturas (RNF-03).
-- Cada índice corresponde a una consulta de src/lib/datos.ts; la medición está en docs/48-carga-listados.md.
-- No cambia datos ni permisos. Se puede volver a ejecutar sin problema. Ejecutar después del 42.
--
-- Solo están los índices que la medición mostró en uso. Con seguridad por fila (RLS), Postgres solo usa un índice
-- cuando la comparación es "a prueba de fugas": igualdad de texto, de UUID o de fechas. Por eso NO se incluyen
-- índices por estado de revisión (tipo enumerado) ni de trigramas para like/ilike: se crearon, se midieron y el
-- planificador no los usó. Lo que sí acelera esas consultas está explicado en docs/48-carga-listados.md.
--
-- En una base con muchos datos y gente trabajando, "create index" bloquea las escrituras de la tabla mientras
-- construye (segundos con 100 mil facturas). Ejecútalo fuera del horario de trabajo, y nunca del 10 al 17 del mes.

-- Búsqueda por folio fiscal completo en todo el despacho (buscarFacturasPorUuid).
-- El único (cliente_id, uuid_fiscal) empieza por el cliente y no sirve cuando se busca sin elegir cliente.
create index if not exists factura_uuid_fiscal_idx on public.factura (uuid_fiscal);

-- "Primera factura de este proveedor" en la bandeja (conteoPorContraparte): facturas por RFC de la contraparte.
create index if not exists factura_emisor_idx on public.factura (rfc_emisor, relacion);
create index if not exists factura_receptor_idx on public.factura (rfc_receptor, relacion);

-- Archivos de un cliente, paginados por fecha de recepción (getArchivos): la página 1 sale sin ordenar todo.
create index if not exists archivo_cliente_recibido_idx on public.archivo (cliente_id, recibido_en desc, id);
