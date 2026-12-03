-- B-23 (docs/clasificacion-por-reglas.md, sección 6): tope de deducción de la inversión en automóviles. No trae ningún
-- valor: lo captura el administrador (por validar con el contador). Solo se agregan filas; así un periodo cerrado
-- conserva el tope que estaba vigente cuando se cerró.
--
-- Ejecutar después de 71-trazabilidad-de-clasificacion.sql. Se puede volver a ejecutar sin problema.

begin;

create table if not exists public.tope_automovil (
  id          uuid primary key default gen_random_uuid(),
  despacho_id uuid not null default public.mi_despacho() references public.despacho (id) on delete cascade,
  monto       numeric(14,2) check (monto > 0), -- nulo: sin tope
  desde       date, -- aplica a las facturas emitidas desde este día
  creado_en   timestamptz not null default now(),
  creado_por  uuid default auth.uid(),
  check ((monto is null) = (desde is null))
);

create index if not exists tope_automovil_despacho on public.tope_automovil (despacho_id, creado_en desc);

alter table public.tope_automovil enable row level security;
revoke insert, update, delete on public.tope_automovil from anon, authenticated;
grant select, insert on public.tope_automovil to authenticated;

drop policy if exists "ver" on public.tope_automovil;
create policy "ver" on public.tope_automovil for select to authenticated
  using (despacho_id = public.mi_despacho() and public.es_personal());

drop policy if exists "crear" on public.tope_automovil;
create policy "crear" on public.tope_automovil for insert to authenticated
  with check (despacho_id = public.mi_despacho() and public.es_admin());

-- La fecha de captura la pone la base: de ella depende qué tope conserva un periodo cerrado.
create or replace function public.tope_automovil_sellar() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.creado_en := now();
  new.creado_por := coalesce(auth.uid(), new.creado_por);
  return new;
end $$;
revoke execute on function public.tope_automovil_sellar() from public, anon, authenticated;

drop trigger if exists tope_automovil_sellar on public.tope_automovil;
create trigger tope_automovil_sellar before insert on public.tope_automovil
  for each row execute function public.tope_automovil_sellar();

commit;
