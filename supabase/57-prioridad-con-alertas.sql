-- 57. C-07: las facturas con alerta (lista 69-B, monto atípico, repetida, efectivo) o canceladas ante el SAT van
-- primero en la bandeja, junto a las que tienen conceptos sin categoría. La aplicación manda las que tienen alerta en
-- p_reglas.alertas (las calcula alertas_pendientes, script 51). Ejecutar después de 56. Repetible.
begin;

create or replace function public.bandeja_pendientes(
  p_filtros jsonb, p_reglas jsonb, p_orden text default 'prioridad', p_pagina integer default 1, p_por_pagina integer default 10
) returns jsonb
language sql stable security invoker set search_path = '' as $$
with ingreso as (select array(select jsonb_array_elements_text(p_reglas -> 'ingreso')) as nombres),
divisiones as (select array(select jsonb_array_elements_text(p_reglas -> 'divisiones')) as claves),
pendientes as materialized (
  select f.id, f.cliente_id, f.relacion::text as relacion, f.emitido_en, f.total,
         coalesce(f.estado_sat::text = 'cancelada', false)
           or coalesce((p_reglas -> 'alertas') ? f.id::text, false) as con_alerta,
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
  select p.id, p.emitido_en, p.total, p.con_alerta, coalesce(k.sin_categoria, false) as sin_categoria,
         coalesce(n.veces = 1, false) as emisor_nuevo, coalesce(k.con_regla, false) as con_regla
    from pendientes p
    left join conceptos k on k.factura_id = p.id
    left join conteo n on n.cliente_id = p.cliente_id and n.relacion = p.relacion and n.contraparte = p.contraparte
),
ordenadas as materialized (
  select m.*, row_number() over (order by
           case when p_orden = 'prioridad' then (m.sin_categoria or m.con_alerta)::int end desc,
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

commit;
