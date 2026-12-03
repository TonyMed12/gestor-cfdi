-- LIMPIAR PARA EMPEZAR DE CERO sin borrar lo que no debe borrarse.
-- Borra: facturas (con conceptos, impuestos y sugerencias), archivos, periodos, historiales, lecturas, bitácora,
--        correos recibidos, archivos rechazados y las reglas creadas en las pruebas (por emisor, por clave, propias y
--        aprendidas).
-- Conserva: los clientes, los usuarios (incluido el administrador), el despacho, las categorías, los catálogos del SAT,
--           las reglas de fábrica, la lista 69-B y la configuración del despacho.
-- No usa TRUNCATE ... CASCADE (eso fue lo que vació categorías y usuarios con 99b). Solo DELETE de las tablas nombradas.
-- Las tablas que no existan en tu base (por scripts que no se hayan ejecutado) se omiten.
-- La bitácora es inmutable por diseño (script 24): sus triggers (y los de las tablas con candados de cierre) se apagan SOLO
-- durante esta limpieza y se reactivan al final, dentro de la misma transacción.
-- Los archivos del bucket de Storage "facturas" no se borran por SQL: vaciar Storage > facturas a mano.
-- IRREVERSIBLE. Solo para una base de pruebas. Ejecutar en el SQL Editor de Supabase.

begin;

do $$
declare
  t text;
  apagar text[] := array['bitacora', 'factura', 'concepto', 'archivo', 'periodo'];
  borrar text[] := array[
    'bitacora',
    'clasificacion_historial', 'factura_relacion', 'archivo_historial',
    'sugerencia', 'impuesto', 'concepto', 'nomina', 'pago_documento',
    'correccion_lectura', 'lectura_documento',
    'factura', 'archivo', 'periodo',
    'archivo_rechazado', 'correo_recibido', 'intento_enlace',
    'regla_emisor_descartada', 'regla_emisor', 'regla_clasificacion', 'regla', 'clave_categoria'
  ];
begin
  foreach t in array apagar loop
    if to_regclass('public.' || t) is not null then execute format('alter table public.%I disable trigger user', t); end if;
  end loop;

  foreach t in array borrar loop
    if to_regclass('public.' || t) is not null then execute format('delete from public.%I', t); end if;
  end loop;

  foreach t in array apagar loop
    if to_regclass('public.' || t) is not null then execute format('alter table public.%I enable trigger user', t); end if;
  end loop;
end $$;

commit;

-- Comprobación: clientes, usuarios, categorías y reglas de fábrica deben ser mayores que 0; lo demás, 0.
select
  (select count(*) from public.clientes)    as clientes_conservados,
  (select count(*) from public.usuario)     as usuarios_conservados,
  (select count(*) from public.categoria)   as categorias_conservadas,
  (select count(*) from public.regla_base)  as reglas_de_fabrica,
  (select count(*) from public.factura)     as facturas,
  (select count(*) from public.archivo)     as archivos,
  (select count(*) from public.periodo)     as periodos,
  (select count(*) from public.bitacora)    as bitacora;
