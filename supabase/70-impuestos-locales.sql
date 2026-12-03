-- Impuestos locales de la factura (complemento ImpuestosLocales: p. ej. la retención cedular del 2 %).
-- Guarda el neto: traslados locales menos retenciones locales, en la moneda de la factura. Así el resumen cuadra el total
-- de la factura con sus conceptos e impuestos y no la marca con "el total no coincide".
-- Ejecutar después de 69-reglas-de-fabrica.sql. Se puede volver a ejecutar sin problema.
alter table public.factura add column if not exists impuestos_locales numeric(14,2) not null default 0;
