-- T16 (RF-29): borrar categorías sin dejar nada suelto. Ejecutar después de 48-bitacora-mas-acciones.sql. Se puede
-- repetir.
--
-- Una categoría que se usa solo se borra eligiendo otra de destino: pasan a ella las claves del SAT, las reglas y los
-- conceptos de facturas que siguen sin decidir o excluidas en un mes abierto. Las facturas aprobadas y las de meses
-- cerrados no se tocan: si alguna usa la categoría, no se puede borrar.
-- Errores: CA001 sin permiso · CA002 no existe · CA003 la usan facturas aprobadas o de meses cerrados ·
--          CA004 está en uso y falta el destino · CA005 el destino no sirve.

begin;

create or replace function public.uso_categoria(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare c public.categoria;
begin
  if coalesce(public.mi_rol()::text, '') not in ('administrador', 'contador') then
    raise exception 'Solo el administrador o el contador pueden cambiar categorías.' using errcode = 'CA001';
  end if;
  select * into c from public.categoria
   where id = p_id and despacho_id = public.mi_despacho()
     and (cliente_id is null or public.cliente_es_mio(cliente_id));
  if not found then raise exception 'No se encontró la categoría.' using errcode = 'CA002'; end if;
  return jsonb_build_object(
    'pendientes', (select count(distinct f.id) from public.concepto k
        join public.factura f on f.id = k.factura_id left join public.periodo p on p.id = f.periodo_id
        where k.categoria_id = p_id and f.estado_revision <> 'clasificado' and coalesce(p.estado::text, '') <> 'cerrado'),
    'fijas', (select count(distinct f.id) from public.concepto k
        join public.factura f on f.id = k.factura_id left join public.periodo p on p.id = f.periodo_id
        where k.categoria_id = p_id and (f.estado_revision = 'clasificado' or p.estado::text = 'cerrado')),
    'claves', (select count(*) from public.clave_categoria where categoria_id = p_id),
    'reglas', (select count(*) from public.regla_emisor where categoria_id = p_id)
            + (select count(*) from public.regla where categoria_id = p_id));
end $$;

create or replace function public.eliminar_categoria(p_id uuid, p_destino uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare uso jsonb; c public.categoria;
begin
  uso := public.uso_categoria(p_id); -- revisa permiso y que la categoría sea del despacho
  select * into c from public.categoria where id = p_id for update;
  if (uso->>'fijas')::int > 0 then
    raise exception 'La usan facturas aprobadas o de meses cerrados.' using errcode = 'CA003';
  end if;
  if (uso->>'pendientes')::int + (uso->>'claves')::int + (uso->>'reglas')::int > 0 then
    if p_destino is null then raise exception 'Elige la categoría de destino.' using errcode = 'CA004'; end if;
    -- El destino de una categoría del despacho es otra del despacho; el de una de cliente, del despacho o del mismo cliente.
    if p_destino = p_id or not exists (
      select 1 from public.categoria d where d.id = p_destino and d.despacho_id = c.despacho_id
        and (d.cliente_id is null or d.cliente_id = c.cliente_id)) then
      raise exception 'Esa categoría no sirve como destino.' using errcode = 'CA005';
    end if;
    update public.concepto k set categoria_id = p_destino
      from public.factura f
     where f.id = k.factura_id and k.categoria_id = p_id;
    update public.clave_categoria set categoria_id = p_destino where categoria_id = p_id;
    update public.regla_emisor set categoria_id = p_destino where categoria_id = p_id;
    update public.regla set categoria_id = p_destino where categoria_id = p_id;
  end if;
  delete from public.categoria where id = p_id;
end $$;

revoke execute on function public.uso_categoria(uuid) from public, anon;
revoke execute on function public.eliminar_categoria(uuid, uuid) from public, anon;
grant execute on function public.uso_categoria(uuid) to authenticated;
grant execute on function public.eliminar_categoria(uuid, uuid) to authenticated;

commit;
