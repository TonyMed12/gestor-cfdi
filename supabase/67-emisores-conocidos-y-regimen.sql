-- B-20 (CL-13 y CL-14): catálogo de emisores conocidos y régimen fiscal del cliente.
--
--   1) emisor_conocido: emisores cuyo RFC alguien del despacho verificó; clasifican como una regla por emisor cuando no
--      hay una propia. No se precarga ningún RFC: cada uno se captura y se verifica desde la pantalla de reglas.
--   2) clientes.regimen_fiscal (opcional): solo cuando se captura cambia la deducibilidad del resumen.
--   3) bandeja_pendientes, para que ordene con el mismo catálogo.
--
-- Ejecutar después de 66-reglas-aprendidas.sql. Se puede volver a ejecutar sin problema. Si se vuelve a ejecutar
-- 51, 55, 58, 59, 60, 61, 62 o 64, hay que ejecutar otra vez este.

begin;

create table if not exists public.emisor_conocido (
  despacho_id    uuid not null default public.mi_despacho() references public.despacho (id) on delete cascade,
  rfc            varchar(13) not null check (rfc ~ '^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$'),
  nombre         text not null check (btrim(nombre) <> ''),
  categoria_id   uuid not null references public.categoria (id) on delete cascade,
  verificado_por uuid default auth.uid(),
  verificado_en  timestamptz not null default now(),
  primary key (despacho_id, rfc)
);

alter table public.emisor_conocido enable row level security;
grant select, insert, update, delete on public.emisor_conocido to authenticated;

drop policy if exists "ver" on public.emisor_conocido;
create policy "ver" on public.emisor_conocido for select to authenticated
  using (despacho_id = public.mi_despacho() and public.es_personal());

drop policy if exists "crear" on public.emisor_conocido;
create policy "crear" on public.emisor_conocido for insert to authenticated
  with check (
    despacho_id = public.mi_despacho() and public.es_decisor()
    and exists (select 1 from public.categoria c
                where c.id = categoria_id and c.despacho_id = public.mi_despacho() and c.cliente_id is null)
  );

drop policy if exists "editar" on public.emisor_conocido;
create policy "editar" on public.emisor_conocido for update to authenticated
  using (despacho_id = public.mi_despacho() and public.es_decisor())
  with check (
    despacho_id = public.mi_despacho()
    and exists (select 1 from public.categoria c
                where c.id = categoria_id and c.despacho_id = public.mi_despacho() and c.cliente_id is null)
  );

drop policy if exists "borrar" on public.emisor_conocido;
create policy "borrar" on public.emisor_conocido for delete to authenticated
  using (despacho_id = public.mi_despacho() and public.es_decisor());

alter table public.clientes add column if not exists regimen_fiscal varchar(3);
alter table public.clientes drop constraint if exists clientes_regimen_formato;
alter table public.clientes add constraint clientes_regimen_formato check (regimen_fiscal ~ '^6[0-9]{2}$');

create or replace function public.bandeja_pendientes(
  p_filtros jsonb, p_reglas jsonb, p_orden text default 'prioridad', p_pagina integer default 1, p_por_pagina integer default 10
) returns jsonb
language sql stable security invoker set search_path = '' as $$
with ingreso as (select array(select jsonb_array_elements_text(p_reglas -> 'ingreso')) as nombres),
divisiones as (select array(select jsonb_array_elements_text(p_reglas -> 'divisiones')) as claves),
-- Las tablas de reglas que manda la aplicación, una sola vez.
base_reglas as materialized (
  select key as clave, value as categoria from jsonb_each_text(coalesce(p_reglas -> 'base', '{}'::jsonb))
),
prefijos_reglas as materialized (
  select key as prefijo, value as categoria from jsonb_each_text(coalesce(p_reglas -> 'prefijos', '{}'::jsonb))
),
alertas as materialized (
  select u.key::uuid as id, u.value as motivo
    from jsonb_each_text(case when p_reglas ? 'criterio' then public.alertas_pendientes(p_reglas -> 'criterio') -> 'urgentes'
                              else '{}'::jsonb end) u
),
palabras as materialized (
  select (r.w ->> 'capa')::int as capa, r.w -> 'prefijos' as prefijos, r.w ->> 'si' as si, r.w ->> 'no' as no,
         r.w ->> 'categoria' as categoria, r.orden::int as orden
    from jsonb_array_elements(coalesce(p_reglas -> 'palabras', '[]'::jsonb)) with ordinality r(w, orden)
),
pendientes as materialized (
  select f.estado_sat::text as sat, f.id, f.cliente_id, f.relacion::text as relacion, f.tipo_comprobante as tipo, f.uso_cfdi::text as uso, f.emitido_en, f.total,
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
-- La regla por emisor del despacho gana sobre el catálogo de emisores conocidos.
emisor as materialized (
  select r.rfc::text as rfc, c.nombre from public.regla_emisor r join public.categoria c on c.id = r.categoria_id
  union all
  select k.rfc::text, c.nombre from public.emisor_conocido k join public.categoria c on c.id = k.categoria_id
   where not exists (select 1 from public.regla_emisor r where r.despacho_id = k.despacho_id and r.rfc = k.rfc)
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
         o.relacion::text as relacion, o.uso_cfdi::text as uso
    from pendientes p
    join public.factura_relacion r on r.factura_id = p.id and r.tipo_relacion = '01'
    join public.factura o on o.id = r.factura_relacionada_id and o.relacion::text = p.relacion
   where p.tipo = 'E' and o.tipo_comprobante not in ('P', 'T')
),
a_clasificar as (
  select id, relacion, contraparte::text as contraparte, uso from pendientes
  union
  select id, relacion, contraparte::text, uso from originales
),
-- Todas las propuestas de cada concepto, como en el motor (src/lib/clasificacion/motor.ts): en cada capa solo cuenta
-- una categoría del lado correcto (ingreso en emitidas, gasto en recibidas).
lineas as materialized (
  select p.id as factura_id, k.id as concepto_id, k.clave_prod_serv::text as clave, p.relacion = 'emitida' as emitida,
         p.contraparte::text as contraparte, p.uso,
         -- La descripción como la normaliza la aplicación: minúsculas, sin acentos y solo letras.
         btrim(regexp_replace(lower(translate(k.descripcion,
           'ÁÀÄÂÉÈËÊÍÌÏÎÓÒÖÔÚÙÜÛÑÇáàäâéèëêíìïîóòöôúùüûñç', 'AAAAEEEEIIIIOOOOUUUUNCaaaaeeeeiiiioooouuuunc')),
           '[^a-z]+', ' ', 'g')) as texto
    from a_clasificar p
    join public.concepto k on k.factura_id = p.id
),
-- Las reglas por texto se evalúan una vez por cada pareja distinta de clave y descripción.
hallazgos as materialized (
  select d.clave, d.texto, w.capa, w.orden, w.categoria,
         case when w.capa = 3 then 90 when d.clave = '01010101' then 60 else 55 end as confianza
    from (select distinct clave, texto from lineas) d
    join palabras w on d.texto ~ w.si and (w.no is null or d.texto !~ w.no)
     and (w.prefijos is null or exists (select 1 from jsonb_array_elements_text(w.prefijos) pr where d.clave like pr || '%'))
),
propuestas as materialized (
  select l.factura_id, l.concepto_id, x.capa, x.orden, x.confianza, x.categoria
    from lineas l
    left join manual m on m.clave = l.clave
    left join emisor e on e.rfc = l.contraparte
    left join base_reglas br on br.clave = l.clave
    -- Gana el prefijo más largo de la clave, aunque diga «sin sugerencia» (nulo).
    left join prefijos_reglas p6 on p6.prefijo = left(l.clave, 6)
    left join prefijos_reglas p4 on p4.prefijo = left(l.clave, 4)
    left join prefijos_reglas p2 on p2.prefijo = left(l.clave, 2)
    cross join lateral (
      select case when p6.prefijo is not null then 70 when p4.prefijo is not null then 60 else 50 end as confianza,
             case when not p_reglas ? 'prefijos'
                    then case when p_reglas -> 'divisiones' ? left(l.clave, 2) then '(sugerencia)' end
                  when p6.prefijo is not null then p6.categoria
                  when p4.prefijo is not null then p4.categoria
                  else p2.categoria end as categoria
    ) g
    cross join lateral (
      values (1, 0, 100, m.nombre::text),
             (2, 0, 95, e.nombre::text),
             (4, 0, 85, br.categoria),
             (5, 0, 65, p_reglas -> 'usos' ->> l.uso),
             (6, 0, g.confianza,
                    case when not l.emitida then g.categoria
                         when left(l.clave, 2) between '70' and '94' then 'Servicios prestados'
                         else 'Ventas de bienes' end)
      union all
      select h.capa, h.orden, h.confianza, h.categoria from hallazgos h where h.clave = l.clave and h.texto = l.texto
    ) x(capa, orden, confianza, categoria)
    cross join ingreso i
   where x.categoria is not null and (x.categoria = any (i.nombres)) = l.emitida
),
primeras as materialized (
  select distinct on (concepto_id) concepto_id, capa, categoria from propuestas order by concepto_id, capa, orden
),
-- Sección 5: dudoso si otra capa de confianza 65 o más propone otra cosa, o si la descripción contradice a la elegida
-- y ninguna palabra la respalda. Una decisión del contador (capas 1 y 2) nunca es dudosa.
dudas as materialized (
  select f.concepto_id,
         f.capa > 2 and (
           bool_or(x.categoria <> f.categoria and x.confianza >= 65)
           or (f.capa <= 6 and coalesce(bool_or(x.categoria <> f.categoria) filter (where x.capa = 7), false)
               and not coalesce(bool_or(x.categoria = f.categoria) filter (where x.capa = 7), false))
         ) as dudoso
    from primeras f
    join propuestas x on x.concepto_id = f.concepto_id
   group by f.concepto_id, f.capa
),
conceptos as materialized (
  select l.factura_id,
         coalesce(bool_or(f.capa <= 4), false) as con_regla,
         bool_or(f.concepto_id is null and not l.emitida) as sin_categoria,
         bool_or(f.concepto_id is not null or l.emitida) as con_categoria,
         coalesce(bool_or(d.dudoso), false) as dudosa
    from lineas l
    left join primeras f on f.concepto_id = l.concepto_id
    left join dudas d on d.concepto_id = l.concepto_id
   group by l.factura_id
),
-- Notas que heredan: la original aprobada guarda su categoría; las demás se clasifican con las reglas. Si las
-- originales traen más de una categoría, la nota queda dudosa.
heredan as materialized (
  select o.nota as id, count(distinct h.categoria) > 1 as dudosa
    from originales o
    cross join lateral (
      select c.categoria_id::text as categoria from public.concepto c
       where o.estado = 'clasificado' and c.factura_id = o.id and c.categoria_id is not null
      union all
      select coalesce((select cat.id::text from public.categoria cat where cat.nombre = f.categoria and cat.cliente_id is null limit 1), f.categoria)
        from public.concepto c
        join primeras f on f.concepto_id = c.id
       where o.estado <> 'clasificado' and c.factura_id = o.id
    ) h
   group by o.nota
  having count(h.categoria) > 0
),
-- Capa 0: pagos y traslados no se clasifican; la nómina emitida y las notas que heredan ya tienen categoría.
marcadas as (
  select p.id, p.emitido_en, p.total,
         case when p.sat = 'cancelada' then 'Cancelada ante el SAT' else a.motivo end as motivo_alta,
         case when p.tipo in ('P', 'T') or (p.tipo = 'N' and p.relacion = 'emitida') or h.id is not null then false
              else coalesce(k.sin_categoria, false) end as sin_categoria,
         case when p.tipo in ('P', 'T') or (p.tipo = 'N' and p.relacion = 'emitida') then false
              when h.id is not null then h.dudosa
              else coalesce(k.dudosa, false) end as dudosa,
         coalesce(n.veces = 1, false) as emisor_nuevo,
         case when p.tipo in ('P', 'T') then false
              when (p.tipo = 'N' and p.relacion = 'emitida') or h.id is not null then true
              else coalesce(k.con_regla, false) end as con_regla
    from pendientes p
    left join alertas a on a.id = p.id
    left join heredan h on h.id = p.id
    left join conceptos k on k.factura_id = p.id
    left join conteo n on n.cliente_id = p.cliente_id and n.relacion = p.relacion and n.contraparte = p.contraparte
),
ordenadas as materialized (
  select m.*, row_number() over (order by
           case when p_orden = 'prioridad' then (m.motivo_alta is not null)::int end desc,
           case when p_orden = 'prioridad' then (m.sin_categoria or m.dudosa)::int end desc,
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
                                        'motivo_alta', o.motivo_alta, 'dudosa', o.dudosa)
                     order by o.lugar)
      from ordenadas o, pagina g
     where o.lugar > (g.numero - 1) * p_por_pagina and o.lugar <= g.numero * p_por_pagina), '[]'::jsonb))
from resumen r
$$;

commit;
