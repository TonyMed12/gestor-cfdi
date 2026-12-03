-- 54. O-14: un periodo solo se cierra si cada factura incluida tiene una consulta reciente al SAT.
-- Excepción: el servicio no respondió y en la bitácora quedó el cierre con su motivo (detalle.motivo_sin_sat).
-- Se aplica a las sesiones de usuario (auth.uid()). Ejecutar después de 53-bitacora-dos-pasos.sql. Repetible.
begin;

create or replace function public.horas_vigencia_sat() returns integer
language sql immutable set search_path = '' as $$ select 24 $$;

create or replace function public.exigir_consulta_sat_al_cerrar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.estado <> 'cerrado' and new.estado = 'cerrado' and auth.uid() is not null
     and exists (
       select 1 from public.factura f
       where f.periodo_id = new.id and f.estado_revision = 'clasificado'
         and (f.fecha_consulta_sat is null
              or f.fecha_consulta_sat < now() - make_interval(hours => public.horas_vigencia_sat()))
     )
     and not exists (
       select 1 from public.bitacora b
       where b.accion = 'cerro_periodo' and b.usuario_id = auth.uid()
         and b.detalle ->> 'periodo_id' = new.id::text
         and length(trim(coalesce(b.detalle ->> 'motivo_sin_sat', ''))) >= 5
         and b.ocurrido_en > now() - interval '10 minutes'
     ) then
    raise exception 'Hay facturas sin una consulta reciente al SAT.' using errcode = 'PC004';
  end if;
  return new;
end $$;
revoke execute on function public.exigir_consulta_sat_al_cerrar() from public, anon, authenticated;

drop trigger if exists periodo_exigir_consulta_sat on public.periodo;
create trigger periodo_exigir_consulta_sat
  before update of estado on public.periodo
  for each row execute function public.exigir_consulta_sat_al_cerrar();

commit;
