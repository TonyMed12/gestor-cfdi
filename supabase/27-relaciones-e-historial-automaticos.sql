-- CFDI relacionados que se enlazan solos (E2, RF-12, S2-07) e historial completo de cada archivo (E9, RF-06, S2-12).
--
-- Antes de este script (lo encontraron pruebas/relaciones-historial-pdf-sql.test.mjs):
-- - El vínculo entre una nota de crédito y su factura original lo completaba la aplicación con varias consultas
--   sueltas, y solo al leer un XML. Si la original llegaba como PDF, el vínculo no se completaba; y con muchos
--   miles de facturas la consulta que lo completaba dejaba de caber (lista de ids en la dirección) y fallaba callada.
-- - El historial lo escribía la aplicación en cada paso, y había pasos que no lo escribían: un archivo subido
--   desde la ficha del cliente no dejaba «recibido»; un PDF no dejaba «leyendo»; reintentar una lectura,
--   aprobar la factura o una cancelación ante el SAT cambiaban el estado sin dejar rastro.
--
-- Qué hace:
-- 1) Relaciones: al guardar una relación, la base busca la factura original en el repositorio del mismo cliente
--    y la enlaza. Al guardar una factura (de XML o de PDF), la base completa las relaciones de ese cliente que
--    la estaban esperando. El folio fiscal se compara sin distinguir mayúsculas.
-- 2) Historial: cada alta de archivo y cada cambio de estado (o de motivo de error) deja una fila con su hora,
--    lo haga quien lo haga. La aplicación sigue escribiendo sus filas (traen motivos que el archivo no guarda,
--    como «Leída de PDF»): si repite el mismo estado en menos de 10 segundos, las dos filas se funden en una.
-- 3) Repara lo que ya existe: enlaza relaciones pendientes y añade el «recibido» que falte, con la hora de
--    recepción del archivo.
--
-- Ejecutar después de 26-categorias-de-cliente.sql. Se puede volver a ejecutar sin problema.

begin;

-- 1) Relaciones -------------------------------------------------------------------------------------------------

create index if not exists factura_relacion_uuid_idx on public.factura_relacion (upper(uuid_relacionado));

-- Al guardar una relación: el folio va en mayúsculas y, si la original ya está en el repositorio del cliente, se enlaza.
create or replace function public.factura_relacion_enlazar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.uuid_relacionado := upper(new.uuid_relacionado);
  if new.factura_relacionada_id is null then
    select o.id into new.factura_relacionada_id
    from public.factura f
    join public.factura o on o.cliente_id = f.cliente_id and upper(o.uuid_fiscal) = new.uuid_relacionado
    where f.id = new.factura_id;
  end if;
  return new;
end $$;
revoke execute on function public.factura_relacion_enlazar() from public, anon, authenticated;

drop trigger if exists factura_relacion_enlazar on public.factura_relacion;
create trigger factura_relacion_enlazar
  before insert or update of uuid_relacionado, factura_relacionada_id on public.factura_relacion
  for each row execute function public.factura_relacion_enlazar();

-- Al guardar una factura: completa las relaciones del mismo cliente que apuntaban a su folio fiscal.
create or replace function public.factura_completar_relaciones() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.factura_relacion fr
  set factura_relacionada_id = new.id
  from public.factura f
  where f.id = fr.factura_id
    and f.cliente_id = new.cliente_id
    and upper(fr.uuid_relacionado) = upper(new.uuid_fiscal)
    and fr.factura_relacionada_id is distinct from new.id;
  return null;
end $$;
revoke execute on function public.factura_completar_relaciones() from public, anon, authenticated;

drop trigger if exists factura_completar_relaciones on public.factura;
create trigger factura_completar_relaciones
  after insert on public.factura
  for each row execute function public.factura_completar_relaciones();

-- Reparación: relaciones que ya estaban guardadas sin enlazar.
update public.factura_relacion fr
set factura_relacionada_id = o.id
from public.factura f, public.factura o
where f.id = fr.factura_id
  and o.cliente_id = f.cliente_id
  and upper(o.uuid_fiscal) = upper(fr.uuid_relacionado)
  and fr.factura_relacionada_id is null;

-- 2) Historial ----------------------------------------------------------------------------------------------------

-- Una fila que repite el estado de la última (en menos de 10 segundos) se funde con ella; gana el motivo que venga.
create or replace function public.archivo_historial_sin_repetir() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_ultima public.archivo_historial;
begin
  -- Varias filas de una misma transacción traerían la misma hora (now()): se usa la del reloj para ordenarlas.
  if new.ocurrido_en = transaction_timestamp() then
    new.ocurrido_en := clock_timestamp();
  end if;
  select * into v_ultima from public.archivo_historial h
  where h.archivo_id = new.archivo_id
  order by h.ocurrido_en desc, h.id desc
  limit 1;
  if found and v_ultima.estado = new.estado
     and new.ocurrido_en >= v_ultima.ocurrido_en
     and new.ocurrido_en - v_ultima.ocurrido_en < interval '10 seconds' then
    if new.motivo is not null and new.motivo is distinct from v_ultima.motivo then
      update public.archivo_historial set motivo = new.motivo where id = v_ultima.id;
    end if;
    return null;
  end if;
  return new;
end $$;
revoke execute on function public.archivo_historial_sin_repetir() from public, anon, authenticated;

drop trigger if exists archivo_historial_sin_repetir on public.archivo_historial;
create trigger archivo_historial_sin_repetir
  before insert on public.archivo_historial
  for each row execute function public.archivo_historial_sin_repetir();

-- Cada alta y cada cambio de estado del archivo queda en su historial.
create or replace function public.archivo_registrar_historial() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT'
     or new.estado is distinct from old.estado
     or (new.estado = 'error' and new.motivo_error is distinct from old.motivo_error) then
    insert into public.archivo_historial (archivo_id, estado, motivo, ocurrido_en)
    values (new.id, new.estado, case when new.estado = 'error' then new.motivo_error end, clock_timestamp());
  end if;
  return null;
end $$;
revoke execute on function public.archivo_registrar_historial() from public, anon, authenticated;

drop trigger if exists archivo_registrar_historial on public.archivo;
create trigger archivo_registrar_historial
  after insert or update of estado, motivo_error on public.archivo
  for each row execute function public.archivo_registrar_historial();

-- Reparación: archivos sin su «recibido» (los que se subieron desde la ficha del cliente).
insert into public.archivo_historial (archivo_id, estado, ocurrido_en)
select a.id, 'recibido', a.recibido_en
from public.archivo a
where not exists (select 1 from public.archivo_historial h where h.archivo_id = a.id and h.estado = 'recibido');

commit;

-- Comprobaciones (deben devolver 0):
--   select count(*) from public.archivo a
--   where not exists (select 1 from public.archivo_historial h where h.archivo_id = a.id);
--   select count(*) from public.factura_relacion fr join public.factura f on f.id = fr.factura_id
--   join public.factura o on o.cliente_id = f.cliente_id and upper(o.uuid_fiscal) = upper(fr.uuid_relacionado)
--   where fr.factura_relacionada_id is null;
