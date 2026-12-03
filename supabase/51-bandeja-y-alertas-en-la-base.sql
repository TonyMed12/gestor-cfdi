-- T19 y T17: la bandeja se ordena y pagina en la base, y las cifras de alertas se calculan en la base, sin traer todas
-- las facturas a la aplicación. Ejecutar después de 50-nomina.sql. Se puede volver a ejecutar sin problema.
-- No cambia datos ni permisos: las dos funciones corren con los permisos de quien las llama (RLS).
-- Los criterios no se escriben aquí: la aplicación los manda (src/lib/categorias-por-defecto.ts, reglas-base-claves.ts y
-- anomalias.ts). Sin este script la aplicación sigue calculando todo como antes.

begin;

-- Bandeja de revisión (RF-31). p_filtros: cliente, periodo, emisor, receptor, tipo, sat, min, max, ids (las que cuenta
-- una alerta). p_reglas: ingreso (categorías de ingreso), divisiones (con sugerencia por la clave) y base (clave → nombre).
create or replace function public.bandeja_pendientes(
  p_filtros jsonb, p_reglas jsonb, p_orden text default 'prioridad', p_pagina integer default 1, p_por_pagina integer default 10
) returns jsonb
language sql stable security invoker set search_path = '' as $$
with ingreso as (select array(select jsonb_array_elements_text(p_reglas -> 'ingreso')) as nombres),
divisiones as (select array(select jsonb_array_elements_text(p_reglas -> 'divisiones')) as claves),
pendientes as materialized (
  select f.id, f.cliente_id, f.relacion::text as relacion, f.emitido_en, f.total,
         case when f.relacion::text = 'recibida' then f.rfc_emisor else f.rfc_receptor end as contraparte
    from public.factura f
   where f.estado_revision = 'por_revisar'
     and (p_filtros ->> 'cliente' is null or f.cliente_id = (p_filtros ->> 'cliente')::uuid)
     and (p_filtros ->> 'periodo' is null or exists (
           select 1 from public.periodo p where p.id = f.periodo_id and p.mes_anio::text = p_filtros ->> 'periodo'))
     and (p_filtros ->> 'emisor' is null or f.rfc_emisor ilike '%' || (p_filtros ->> 'emisor') || '%'
           or f.nombre_emisor ilike '%' || (p_filtros ->> 'emisor') || '%')
     and (p_filtros ->> 'receptor' is null or f.rfc_receptor ilike '%' || (p_filtros ->> 'receptor') || '%')
     and (p_filtros ->> 'tipo' is null or f.tipo_comprobante = p_filtros ->> 'tipo')
     and (p_filtros ->> 'sat' is null or (p_filtros ->> 'sat' = 'sin_consultar' and f.estado_sat is null)
           or f.estado_sat::text = p_filtros ->> 'sat')
     and (p_filtros ->> 'min' is null or f.total >= (p_filtros ->> 'min')::numeric)
     and (p_filtros ->> 'max' is null or f.total <= (p_filtros ->> 'max')::numeric)
     and (p_filtros -> 'ids' is null or f.id in (select x::uuid from jsonb_array_elements_text(p_filtros -> 'ids') x))
),
manual as materialized (
  select m.clave::text as clave, c.nombre from public.clave_categoria m join public.categoria c on c.id = m.categoria_id
),
emisor as materialized (
  select r.rfc::text as rfc, c.nombre from public.regla_emisor r join public.categoria c on c.id = r.categoria_id
),
-- Cuántas facturas no excluidas tiene cada cliente con cada contraparte de las pendientes: si es 1, es nueva.
conteo as materialized (
  select f.cliente_id, f.relacion::text as relacion,
         case when f.relacion::text = 'recibida' then f.rfc_emisor else f.rfc_receptor end as contraparte, count(*) as veces
    from public.factura f
   where f.estado_revision <> 'excluido' and f.cliente_id in (select cliente_id from pendientes)
   group by 1, 2, 3
),
-- Por factura: ¿algún concepto se clasifica con una regla? ¿alguno se queda sin categoría? Mismo orden que
-- elegirCategoria: en cada paso solo cuenta una categoría del lado correcto (ingreso en emitidas, gasto en recibidas).
conceptos as materialized (
  select x.factura_id, bool_or(x.con_regla) as con_regla,
         bool_or(not x.con_regla and not x.emitida and not x.con_division) as sin_categoria
    from (
      select p.id as factura_id, p.relacion = 'emitida' as emitida,
             coalesce((m.nombre = any (i.nombres)) = (p.relacion = 'emitida'), false)
             or coalesce((e.nombre = any (i.nombres)) = (p.relacion = 'emitida'), false)
             or coalesce(((p_reglas -> 'base' ->> k.clave_prod_serv::text) = any (i.nombres)) = (p.relacion = 'emitida'), false)
               as con_regla,
             left(k.clave_prod_serv::text, 2) = any (d.claves) as con_division
        from pendientes p
        join public.concepto k on k.factura_id = p.id
        cross join ingreso i cross join divisiones d
        left join manual m on m.clave = k.clave_prod_serv::text
        left join emisor e on e.rfc = p.contraparte::text
    ) x
   group by x.factura_id
),
marcadas as (
  select p.id, p.emitido_en, p.total, coalesce(k.sin_categoria, false) as sin_categoria,
         coalesce(n.veces = 1, false) as emisor_nuevo, coalesce(k.con_regla, false) as con_regla
    from pendientes p
    left join conceptos k on k.factura_id = p.id
    left join conteo n on n.cliente_id = p.cliente_id and n.relacion = p.relacion and n.contraparte = p.contraparte
),
ordenadas as materialized (
  select m.*, row_number() over (order by
           case when p_orden = 'prioridad' then (m.sin_categoria or m.emisor_nuevo)::int end desc,
           case when p_orden in ('prioridad', 'fecha_desc') then m.emitido_en end desc,
           case when p_orden = 'fecha_asc' then m.emitido_en end,
           case when p_orden = 'monto_desc' then m.total end desc,
           case when p_orden = 'monto_asc' then m.total end,
           m.id) as lugar
    from marcadas m
),
resumen as (
  select count(*)::int as total, (count(*) filter (where con_regla))::int as por_regla from ordenadas
),
-- Si la página pedida ya no existe, se entrega la última.
pagina as (
  select least(greatest(p_pagina, 1), greatest(1, ceil(total::numeric / p_por_pagina)::int)) as numero from resumen
)
select jsonb_build_object(
  'total', r.total,
  'por_regla', r.por_regla,
  'ids', coalesce((select jsonb_agg(o.id order by o.lugar) from ordenadas o), '[]'::jsonb),
  'filas', coalesce((
    select jsonb_agg(jsonb_build_object('id', o.id, 'sin_categoria', o.sin_categoria, 'emisor_nuevo', o.emisor_nuevo)
                     order by o.lugar)
      from ordenadas o, pagina g
     where o.lugar > (g.numero - 1) * p_por_pagina and o.lugar <= g.numero * p_por_pagina), '[]'::jsonb))
from resumen r
$$;

-- Facturas por revisar con alertas (monto atípico, repetida, efectivo) o con emisor en la lista 69-B sin aclarar.
-- Devuelve solo esas. p_criterio: historial_minimo, desviaciones, piso_relativo, dias_repetida, forma_efectivo, limite.
create or replace function public.alertas_pendientes(p_criterio jsonb) returns jsonb
language sql stable security invoker set search_path = '' as $$
with pendientes as materialized (
  select f.id, f.cliente_id, f.relacion::text as relacion, f.tipo_comprobante, f.moneda, f.total, f.emitido_en, f.forma_pago,
         upper(f.uuid_fiscal) as uuid, upper(f.rfc_emisor) as rfc_emisor, upper(f.rfc_receptor) as rfc_receptor,
         upper(case when f.relacion::text = 'recibida' then f.rfc_emisor else f.rfc_receptor end) as contraparte
    from public.factura f
   where f.estado_revision = 'por_revisar'
),
historial as materialized (
  select f.id, f.cliente_id, f.relacion::text as relacion, f.tipo_comprobante, f.moneda, f.total, f.emitido_en,
         upper(f.uuid_fiscal) as uuid, upper(f.rfc_emisor) as rfc_emisor, upper(f.rfc_receptor) as rfc_receptor,
         upper(case when f.relacion::text = 'recibida' then f.rfc_emisor else f.rfc_receptor end) as contraparte
    from public.factura f
   where f.estado_revision <> 'excluido' and f.cliente_id in (select cliente_id from pendientes)
),
-- Monto atípico: mediana y desviación absoluta mediana de las otras facturas de ingreso con la misma contraparte.
pares as materialized (
  select p.id, p.total, h.total as otro
    from pendientes p
    join historial h on h.cliente_id = p.cliente_id and h.contraparte = p.contraparte and h.relacion = p.relacion
                    and h.moneda = p.moneda and h.id <> p.id
   where p.tipo_comprobante = 'I' and h.tipo_comprobante = 'I' and h.total > 0
),
centros as materialized (
  select id, min(total) as total, percentile_cont(0.5) within group (order by otro::float8) as centro
    from pares group by id
  having count(*) >= (p_criterio ->> 'historial_minimo')::int
),
atipicas as (
  select c.id
    from centros c join pares x on x.id = c.id
   group by c.id, c.total, c.centro
  having abs(c.total::float8 - c.centro) > (p_criterio ->> 'desviaciones')::float8 * greatest(
    1.4826::float8 * percentile_cont(0.5) within group (order by abs(x.otro::float8 - c.centro)),
    (p_criterio ->> 'piso_relativo')::float8 * c.centro)
),
repetidas as (
  select distinct p.id
    from pendientes p
    join historial h on h.cliente_id = p.cliente_id and h.rfc_emisor = p.rfc_emisor and h.rfc_receptor = p.rfc_receptor
                    and h.total = p.total and h.moneda = p.moneda and h.tipo_comprobante = p.tipo_comprobante
                    and h.id <> p.id and h.uuid <> p.uuid
   where abs(extract(epoch from (h.emitido_en - p.emitido_en))) <= (p_criterio ->> 'dias_repetida')::int * 86400
),
efectivo as (
  select id from pendientes
   where relacion = 'recibida' and tipo_comprobante = 'I' and moneda = 'MXN'
     and forma_pago = p_criterio ->> 'forma_efectivo' and total > (p_criterio ->> 'limite')::numeric
),
anomalas as (select id from atipicas union select id from repetidas union select id from efectivo),
listadas as (
  select p.id from pendientes p
   where p.relacion = 'recibida' and exists (
     select 1 from public.lista_69b l
      where l.rfc = p.rfc_emisor and lower(l.situacion) !~ '(desvirtuado|sentencia)')
)
select jsonb_build_object(
  'anomalias', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'clienteId', p.cliente_id) order by p.id)
                           from pendientes p join anomalas a on a.id = p.id), '[]'::jsonb),
  'lista69b', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'clienteId', p.cliente_id) order by p.id)
                          from pendientes p join listadas a on a.id = p.id), '[]'::jsonb))
$$;

revoke execute on function public.bandeja_pendientes(jsonb, jsonb, text, integer, integer) from public, anon;
revoke execute on function public.alertas_pendientes(jsonb) from public, anon;
grant execute on function public.bandeja_pendientes(jsonb, jsonb, text, integer, integer) to authenticated;
grant execute on function public.alertas_pendientes(jsonb) to authenticated;

commit;
