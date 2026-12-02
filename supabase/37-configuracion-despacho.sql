-- Configuración del despacho (I3, RF-35): por ahora, el límite de pagos en efectivo que dispara la alerta.
--
-- Qué hace:
-- 1) Crea la tabla configuracion_despacho, con una fila por despacho. Si un despacho no tiene fila, la aplicación usa
--    los valores por defecto (límite de efectivo: $2,000.00; ver src/lib/anomalias.ts).
-- 2) Permisos: todo el personal del despacho la lee (la bandeja necesita el límite); solo el administrador la crea
--    o la cambia, y solo la de su despacho. Nadie la borra desde la aplicación.
-- 3) La base anota quién la cambió y cuándo.
-- El límite solo produce avisos en la bandeja y en la revisión: no bloquea ni aprueba nada.
--
-- Ejecutar después de 36-lista-69b.sql. Se puede volver a ejecutar sin problema.

begin;

create table if not exists public.configuracion_despacho (
  despacho_id      uuid primary key references public.despacho (id) on delete cascade,
  limite_efectivo  numeric(14,2) not null default 2000 check (limite_efectivo > 0),
  actualizado_en   timestamptz not null default now(),
  actualizado_por  uuid references public.usuario (id)
);

alter table public.configuracion_despacho enable row level security;

drop policy if exists "ver" on public.configuracion_despacho;
create policy "ver" on public.configuracion_despacho for select to authenticated
  using (despacho_id = public.mi_despacho() and public.es_personal());
drop policy if exists "crear" on public.configuracion_despacho;
create policy "crear" on public.configuracion_despacho for insert to authenticated
  with check (despacho_id = public.mi_despacho() and public.es_admin());
drop policy if exists "editar" on public.configuracion_despacho;
create policy "editar" on public.configuracion_despacho for update to authenticated
  using (despacho_id = public.mi_despacho() and public.es_admin())
  with check (despacho_id = public.mi_despacho());

-- Quién y cuándo: lo pone la base, no quien escribe.
create or replace function public.configuracion_sellar() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.actualizado_en := now();
  new.actualizado_por := coalesce(auth.uid(), new.actualizado_por);
  return new;
end $$;
revoke execute on function public.configuracion_sellar() from public, anon, authenticated;

drop trigger if exists configuracion_sellar on public.configuracion_despacho;
create trigger configuracion_sellar
  before insert or update on public.configuracion_despacho
  for each row execute function public.configuracion_sellar();

commit;

-- Comprobación (opcional, solo lectura): límite de cada despacho y quién lo cambió.
--   select d.nombre, c.limite_efectivo, c.actualizado_en, u.nombre as cambiado_por
--   from public.configuracion_despacho c join public.despacho d on d.id = c.despacho_id
--   left join public.usuario u on u.id = c.actualizado_por;
