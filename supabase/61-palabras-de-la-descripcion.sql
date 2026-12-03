-- B-11 (CL-03): la bandeja toma en cuenta las reglas por la descripción del concepto (clave y palabra, y palabra
-- sola), igual que la aplicación, que las manda en p_reglas -> 'palabras' (src/lib/clasificacion/palabras.ts).
--
-- Ejecutar después de 60-prefijos-de-clave.sql. Se puede volver a ejecutar sin problema. Si se vuelve a ejecutar
-- 51, 55, 58, 59 o 60, hay que ejecutar otra vez este.

begin;

create or replace function public.bandeja_pendientes(
  p_filtros jsonb, p_reglas jsonb, p_orden text default 'prioridad', p_pagina integer default 1, p_por_pagina integer default 10
) returns jsonb
language sql stable security invoker set search_path = '' as $$
with ingreso as (select array(select jsonb_array_elements_text(p_reglas -> 'ingreso')) as nombres),
divisiones as (select array(select jsonb_array_elements_text(p_reglas -> 'divisiones')) as claves),
alertas as materialized (
  select case when p_reglas ? 'criterio' then public.alertas_pendientes(p_reglas -> 'criterio') -> 'urgentes'
              else '{}'::jsonb end as urgentes
),
palabras as materialized (
  select (w ->> 'capa')::int as capa, w -> 'prefijos' as prefijos, w ->> 'si' as si, w ->> 'no' as no
    from jsonb_array_elements(coalesce(p_reglas -> 'palabras', '[]'::jsonb)) w
),
pendientes as materialized (
  select f.estado_sat::text as sat, f.id, f.cliente_id, f.relacion::text as relacion, f.tipo_comprobante as tipo, f.emitido_en, f.total,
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
-- Facturas que corrigen las notas de crédito pendientes (relación 01 ya enlazada).
originales as materialized (
  select p.id as nota, o.id, o.estado_revision::text as estado,
         case when o.relacion::text = 'recibida' then o.rfc_emisor else o.rfc_receptor end as contraparte,
         o.relacion::text as relacion
    from pendientes p
    join public.factura_relacion r on r.factura_id = p.id and r.tipo_relacion = '01'
    join public.factura o on o.id = r.factura_relacionada_id and o.relacion::text = p.relacion
   where p.tipo = 'E' and o.tipo_comprobante not in ('P', 'T')
),
a_clasificar as (
  select id, relacion, contraparte::text as contraparte from pendientes
  union
  select id, relacion, contraparte::text from originales
),
-- Por factura: ¿algún concepto se clasifica con una regla? ¿alguno se queda sin categoría? Mismo orden que
-- elegirCategoria: en cada paso solo cuenta una categoría del lado correcto (ingreso en emitidas, gasto en recibidas).
conceptos as materialized (
  select x.factura_id, bool_or(x.con_regla) as con_regla,
         bool_or(not x.con_regla and not x.emitida and not x.con_division) as sin_categoria,
         bool_or(x.con_regla or x.emitida or x.con_division) as con_categoria
    from (
      select p.id as factura_id, p.relacion = 'emitida' as emitida,
             coalesce((m.nombre = any (i.nombres)) = (p.relacion = 'emitida'), false)
             or coalesce((e.nombre = any (i.nombres)) = (p.relacion = 'emitida'), false)
             or coalesce(((p_reglas -> 'base' ->> k.clave_prod_serv::text) = any (i.nombres)) = (p.relacion = 'emitida'), false)
             or exists (
               select 1 from palabras w
                where w.capa = 3 and p.relacion <> 'emitida' and t.texto ~ w.si and (w.no is null or t.texto !~ w.no)
                  and (w.prefijos is null or exists (
                        select 1 from jsonb_array_elements_text(w.prefijos) pr where k.clave_prod_serv::text like pr || '%'))) as con_regla,
             -- Gana el prefijo más largo de la clave, aunque diga «sin sugerencia» (nulo).
             case when not p_reglas ? 'prefijos' then left(k.clave_prod_serv::text, 2) = any (d.claves)
                  when p_reglas -> 'prefijos' ? left(k.clave_prod_serv::text, 6)
                    then p_reglas -> 'prefijos' ->> left(k.clave_prod_serv::text, 6) is not null
                  when p_reglas -> 'prefijos' ? left(k.clave_prod_serv::text, 4)
                    then p_reglas -> 'prefijos' ->> left(k.clave_prod_serv::text, 4) is not null
                  else p_reglas -> 'prefijos' ->> left(k.clave_prod_serv::text, 2) is not null end
             or exists (
               select 1 from palabras w
                where w.capa = 7 and p.relacion <> 'emitida' and t.texto ~ w.si and (w.no is null or t.texto !~ w.no)
                  and (w.prefijos is null or exists (
                        select 1 from jsonb_array_elements_text(w.prefijos) pr where k.clave_prod_serv::text like pr || '%'))) as con_division
        from a_clasificar p
        join public.concepto k on k.factura_id = p.id
        -- La descripción como la normaliza la aplicación: minúsculas, sin acentos y solo letras.
        cross join lateral (select btrim(regexp_replace(lower(translate(k.descripcion,
          'ÁÀÄÂÉÈËÊÍÌÏÎÓÒÖÔÚÙÜÛÑÇáàäâéèëêíìïîóòöôúùüûñç', 'AAAAEEEEIIIIOOOOUUUUNCaaaaeeeeiiiioooouuuunc')),
          '[^a-z]+', ' ', 'g')) as texto) t
        cross join ingreso i cross join divisiones d
        left join manual m on m.clave = k.clave_prod_serv::text
        left join emisor e on e.rfc = p.contraparte::text
    ) x
   group by x.factura_id
),
-- Notas que heredan: la original aprobada guarda su categoría; las demás se clasifican con las reglas.
heredan as materialized (
  select distinct o.nota as id
    from originales o
    left join conceptos k on k.factura_id = o.id
   where case when o.estado = 'clasificado'
              then exists (select 1 from public.concepto c where c.factura_id = o.id and c.categoria_id is not null)
              else coalesce(k.con_categoria, false) end
),
-- Capa 0: pagos y traslados no se clasifican; la nómina emitida y las notas que heredan ya tienen categoría.
marcadas as (
  select p.id, p.emitido_en, p.total,
         case when p.sat = 'cancelada' then 'Cancelada ante el SAT' else a.urgentes ->> p.id::text end as motivo_alta,
         case when p.tipo in ('P', 'T') or (p.tipo = 'N' and p.relacion = 'emitida') or h.id is not null then false
              else coalesce(k.sin_categoria, false) end as sin_categoria,
         coalesce(n.veces = 1, false) as emisor_nuevo,
         case when p.tipo in ('P', 'T') then false
              when (p.tipo = 'N' and p.relacion = 'emitida') or h.id is not null then true
              else coalesce(k.con_regla, false) end as con_regla
    from pendientes p
    cross join alertas a
    left join heredan h on h.id = p.id
    left join conceptos k on k.factura_id = p.id
    left join conteo n on n.cliente_id = p.cliente_id and n.relacion = p.relacion and n.contraparte = p.contraparte
),
ordenadas as materialized (
  select m.*, row_number() over (order by
           case when p_orden = 'prioridad' then (m.motivo_alta is not null)::int end desc,
           case when p_orden = 'prioridad' then m.sin_categoria::int end desc,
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
    select jsonb_agg(jsonb_build_object('id', o.id, 'sin_categoria', o.sin_categoria, 'emisor_nuevo', o.emisor_nuevo,
                                        'motivo_alta', o.motivo_alta)
                     order by o.lugar)
      from ordenadas o, pagina g
     where o.lugar > (g.numero - 1) * p_por_pagina and o.lugar <= g.numero * p_por_pagina), '[]'::jsonb))
from resumen r
$$;

commit;
