-- M4. Datos de prueba para medir los listados con 100 mil facturas (RNF-03).
--
-- SOLO PARA UNA BASE DE PRUEBAS. Nunca en la base del despacho: crea 40 clientes inventados y 100,000 facturas.
--
-- Cómo usarlo en Supabase (proyecto de pruebas, con los scripts de supabase/ ya ejecutados y tu usuario creado):
--   1. SQL Editor > pega este archivo completo > Run. Tarda de uno a tres minutos.
--      Si el editor corta por tiempo, ejecútalo con psql:  psql "$URL_DE_LA_BASE" -f pruebas/rendimiento/generar-facturas.sql
--   2. Entra a la aplicación con tu usuario: los clientes "Cliente de carga NN" son del primer despacho de la base.
--   3. Mide como indica docs/48-carga-listados.md.
--   4. Para borrarlo: pruebas/rendimiento/borrar-facturas.sql (o borra el proyecto de pruebas).
--
-- Qué genera (todo inventado, repetible: siempre los mismos datos):
--   - 40 clientes con RFC CRG260101001 a CRG260101040, en el primer despacho que exista.
--   - 100,000 archivos XML y sus 100,000 facturas (2,500 por cliente), repartidas en 24 meses (2025-01 a 2026-12).
--     85 % recibidas de 3,000 proveedores distintos; 15 % emitidas.
--     94 % aprobadas, 3 % por revisar (3,000 en la bandeja), 2 % rechazadas y 1 % por confirmar.
--   - 200,000 conceptos (de 1 a 3 por factura) y 200,000 impuestos (IVA 16 %).
--
-- Los disparadores se apagan durante la carga (session_replication_role = replica) para que tarde minutos y no
-- horas; por eso el script asigna él mismo el periodo de cada factura, igual que lo haría el disparador.
-- listados.mjs cambia las cantidades de la primera línea del bloque para pruebas cortas (--facturas=).

do $$
declare
  v_facturas  int := 100000;  -- total de facturas
  v_clientes  int := 40;      -- clientes entre los que se reparten
  v_despacho  uuid;
  v_usuario   uuid;
begin
  if exists (select 1 from public.clientes where rfc like 'CRG260101%') then
    raise exception 'Los datos de carga ya existen. Bórralos antes con pruebas/rendimiento/borrar-facturas.sql';
  end if;
  select id into v_despacho from public.despacho order by creado_en, id limit 1;
  if v_despacho is null then
    raise exception 'No hay ningún despacho. Ejecuta los scripts de supabase/ y crea tu usuario antes de cargar datos.';
  end if;
  select id into v_usuario from public.usuario where despacho_id = v_despacho order by (rol = 'administrador') desc, id limit 1;
  if v_usuario is null then
    raise exception 'El despacho no tiene usuarios. Crea el primer usuario antes de cargar datos.';
  end if;

  set local session_replication_role = replica;

  insert into public.clientes (id, despacho_id, razon_social, rfc, creado_por)
  select md5('carga-cliente-' || n)::uuid, v_despacho, 'Cliente de carga ' || lpad(n::text, 2, '0'),
         'CRG260101' || lpad(n::text, 3, '0'), v_usuario
  from generate_series(1, v_clientes) n;

  -- Una fila por factura con todo lo que comparten archivo, periodo, factura y conceptos.
  -- a, b, c y d son números "al azar" pero repetibles (salen de md5 del número de factura): así el cliente, el
  -- proveedor, el estado y la fecha no dependen unos de otros.
  create temporary table carga on commit drop as
  select
    i,
    md5('carga-archivo-' || i)::uuid as archivo_id,
    md5('carga-factura-' || i)::uuid as factura_id,
    md5('carga-cliente-' || (1 + i % v_clientes))::uuid as cliente_id,
    'CRG260101' || lpad((1 + i % v_clientes)::text, 3, '0') as rfc_cliente,
    'Cliente de carga ' || lpad((1 + i % v_clientes)::text, 2, '0') as nombre_cliente,
    -- Proveedor o comprador: 3,000 distintos, con RFC de persona moral inventado.
    'PRV' || (100101 + a % 3000)::text || 'AB' || (a % 10)::text as rfc_tercero,
    'Proveedor de carga ' || lpad((a % 3000)::text, 4, '0') || ' SA de CV' as nombre_tercero,
    case when b % 100 < 85 then 'recibida' else 'emitida' end as relacion,
    case when c % 100 < 3 then 'por_revisar' when c % 100 = 3 then 'por_confirmar'
         when c % 100 in (4, 5) then 'excluido' else 'clasificado' end as estado,
    -- Fecha de emisión: 24 meses, de día en el centro de México para que el mes no dependa de la zona horaria.
    timestamptz '2025-01-01 08:00:00-06' + (d % 729) * interval '1 day' + (a % 600) * interval '1 minute' as emitido_en,
    (50000 + (b * 7907::bigint) % 5000000)::numeric / 100 as subtotal,
    upper(md5('carga-uuid-' || i)) as m
  from (
    select i,
           ('x' || substr(h, 1, 6))::bit(24)::int as a, ('x' || substr(h, 7, 6))::bit(24)::int as b,
           ('x' || substr(h, 13, 6))::bit(24)::int as c, ('x' || substr(h, 19, 6))::bit(24)::int as d
    from (select i, md5('carga-' || i) as h from generate_series(1, v_facturas) i) x
  ) y;

  insert into public.periodo (cliente_id, mes_anio)
  select distinct cliente_id, to_char(emitido_en at time zone interval '-06:00', 'YYYY-MM') from carga
  on conflict (cliente_id, mes_anio) do nothing;

  insert into public.archivo (id, cliente_id, despacho_id, subido_por, tipo, estado, huella_sha256, ruta_original, recibido_en, motivo_error)
  select archivo_id, cliente_id, v_despacho, v_usuario, 'xml',
         (case estado when 'clasificado' then 'clasificado' when 'excluido' then 'error' else 'por_revisar' end)::public.estado_archivo,
         md5('carga-huella-a-' || i) || md5('carga-huella-b-' || i),
         cliente_id || '/' || archivo_id || '/factura-' || i || '.xml',
         emitido_en + interval '2 days',
         case when estado = 'excluido' then 'Rechazada: dato de carga' end
  from carga;

  insert into public.factura (id, archivo_id, cliente_id, periodo_id, uuid_fiscal, tipo_comprobante, relacion,
    rfc_emisor, nombre_emisor, rfc_receptor, nombre_receptor, uso_cfdi, forma_pago, metodo_pago, subtotal, total, moneda,
    estado_sat, fecha_consulta_sat, estado_revision, motivo_exclusion, emitido_en, timbrado_en)
  select c.factura_id, c.archivo_id, c.cliente_id, p.id,
         substr(c.m, 1, 8) || '-' || substr(c.m, 9, 4) || '-4' || substr(c.m, 14, 3) || '-8' || substr(c.m, 18, 3) || '-' || substr(c.m, 21, 12),
         case when c.i % 50 = 0 then 'E' else 'I' end, c.relacion::public.relacion_factura,
         case when c.relacion = 'recibida' then c.rfc_tercero else c.rfc_cliente end,
         case when c.relacion = 'recibida' then c.nombre_tercero else c.nombre_cliente end,
         case when c.relacion = 'recibida' then c.rfc_cliente else c.rfc_tercero end,
         case when c.relacion = 'recibida' then c.nombre_cliente else c.nombre_tercero end,
         'G03', '03', 'PUE', c.subtotal, round(c.subtotal * 1.16, 2), 'MXN',
         (case when c.i % 200 = 7 then 'cancelada' else 'vigente' end)::public.estado_sat, c.emitido_en + interval '2 days',
         c.estado::public.estado_revision, case when c.estado = 'excluido' then 'Dato de carga' end,
         c.emitido_en, c.emitido_en + interval '1 minute'
  from carga c
  join public.periodo p on p.cliente_id = c.cliente_id and p.mes_anio = to_char(c.emitido_en at time zone interval '-06:00', 'YYYY-MM');

  -- De 1 a 3 conceptos por factura (2 en promedio); el importe se reparte en partes iguales.
  insert into public.concepto (id, factura_id, clave_prod_serv, descripcion, cantidad, unidad, importe, objeto_impuesto)
  select md5('carga-concepto-' || c.i || '-' || k)::uuid, c.factura_id,
         (array['14111507', '44103103', '43211503', '81112100', '80131500', '15101514', '90101501', '78101800'])[1 + (c.i + k) % 8],
         'Concepto de carga ' || k, 1, 'Pieza', round(c.subtotal / (1 + c.i % 3), 2), '02'
  from carga c cross join lateral generate_series(1, 1 + c.i % 3) k;

  insert into public.impuesto (id, concepto_id, tipo, impuesto, tasa, importe)
  select md5('carga-impuesto-' || c.i || '-' || k)::uuid, md5('carga-concepto-' || c.i || '-' || k)::uuid,
         'trasladado', 'IVA', 0.16, round(c.subtotal / (1 + c.i % 3) * 0.16, 2)
  from carga c cross join lateral generate_series(1, 1 + c.i % 3) k;

  raise notice 'Carga lista: % facturas en % clientes del despacho %', v_facturas, v_clientes, v_despacho;
end $$;

-- Estadísticas al día: sin esto el planificador elige mal los índices justo después de una carga grande.
analyze public.clientes;
analyze public.archivo;
analyze public.periodo;
analyze public.factura;
analyze public.concepto;
analyze public.impuesto;
