-- Verificación en dos pasos (G2, RNF-09) y constancia de archivos rechazados por seguridad (G3, RNF-10).
--
-- A) Verificación en dos pasos
-- Antes de este script: la cuenta entraba solo con correo y contraseña.
-- La aplicación usa el segundo factor de Supabase Auth (código de 6 dígitos de una app como Google Authenticator;
-- en Supabase se llama MFA TOTP). Este script agrega lo que toca a la base:
-- 1) usuario.exigir_dos_pasos: el administrador lo marca por persona (Usuarios). Por omisión, no se exige: así nadie
--    queda fuera al ejecutar el script. Se recomienda marcarlo para administradores y contadores.
-- 2) Si a una persona se le exige y su sesión no pasó el segundo paso (nivel "aal2" de Supabase), la base la trata
--    como si no tuviera despacho ni rol: public.mi_despacho() y public.mi_rol() devuelven nulo, y con eso todas las
--    políticas (que se apoyan en ellas) le niegan leer y escribir. Solo puede leer su propia fila de usuario, que la
--    aplicación necesita para mandarla a la pantalla de verificación.
--    Esto protege también el acceso directo a la base con una sesión de un solo paso, no solo las pantallas.
-- La columna usuario.dos_pasos_activo (script 02) ya no se usa: el estado real del segundo factor vive en Supabase Auth.
--
-- En el panel de Supabase (una vez): Authentication > Sign In / Providers > Multi-Factor > "TOTP (App Authenticator)"
-- debe estar en "Enabled" (lo está por omisión en proyectos nuevos). No hace falta SMS ni teléfono.
--
-- B) Archivos rechazados
-- Los archivos se revisan antes de guardarse (src/lib/malware.ts y, si está configurado, ClamAV). Uno rechazado no
-- se guarda en ningún lado; aquí queda solo la constancia: nombre, tamaño, huella, motivo, por dónde llegó y quién.
-- La escribe el servidor (clave de servicio) y solo la lee el administrador del despacho.
--
-- Ejecutar después de 33-asignacion-de-clientes.sql. Se puede volver a ejecutar sin problema.

begin;

-- A) ---------------------------------------------------------------------------------------------------------------
alter table public.usuario add column if not exists exigir_dos_pasos boolean not null default false;

-- ¿La sesión actual ya pasó el segundo paso? Lo dice el propio token de la sesión (auth.jwt()), que firma Supabase.
create or replace function public.sesion_con_dos_pasos() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
$$;
revoke execute on function public.sesion_con_dos_pasos() from public, anon;
grant execute on function public.sesion_con_dos_pasos() to authenticated;

-- Igual que en el script 02, más la condición del segundo paso.
create or replace function public.mi_despacho() returns uuid
language sql stable security definer set search_path = '' as $$
  select despacho_id from public.usuario
  where id = auth.uid() and activo and rol <> 'cliente'
    and (not exigir_dos_pasos or public.sesion_con_dos_pasos())
$$;

create or replace function public.mi_rol() returns public.rol_usuario
language sql stable security definer set search_path = '' as $$
  select rol from public.usuario
  where id = auth.uid() and activo
    and (not exigir_dos_pasos or public.sesion_con_dos_pasos())
$$;

-- B) ---------------------------------------------------------------------------------------------------------------
create table if not exists public.archivo_rechazado (
  id            uuid primary key default gen_random_uuid(),
  despacho_id   uuid references public.despacho (id),
  cliente_id    uuid references public.clientes (id) on delete cascade,
  usuario_id    uuid references public.usuario (id) on delete set null,
  origen        varchar(10) not null check (origen in ('ficha', 'entrada', 'enlace', 'portal', 'correo')),
  nombre        text not null,
  tamano        bigint not null,
  huella_sha256 varchar(64) not null,
  regla         text not null,   -- qué regla lo rechazó (eicar, pdf_javascript, zip_bomba, clamav:<firma>…)
  motivo        text not null,   -- el texto que vio quien lo subió
  creado_en     timestamptz not null default now()
);
create index if not exists archivo_rechazado_despacho on public.archivo_rechazado (despacho_id, creado_en desc);

-- El despacho se toma del cliente cuando el servidor solo conoce al cliente (enlace, portal).
create or replace function public.archivo_rechazado_despacho() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.despacho_id is null and new.cliente_id is not null then
    new.despacho_id := (select c.despacho_id from public.clientes c where c.id = new.cliente_id);
  end if;
  return new;
end $$;
revoke execute on function public.archivo_rechazado_despacho() from public, anon, authenticated;

drop trigger if exists archivo_rechazado_despacho on public.archivo_rechazado;
create trigger archivo_rechazado_despacho
  before insert on public.archivo_rechazado
  for each row execute function public.archivo_rechazado_despacho();

alter table public.archivo_rechazado enable row level security;
drop policy if exists "administrador ve los rechazados" on public.archivo_rechazado;
create policy "administrador ve los rechazados" on public.archivo_rechazado for select to authenticated
  using (despacho_id = public.mi_despacho() and public.es_admin());
-- Sin políticas para escribir: solo el servidor.
revoke all on public.archivo_rechazado from anon;
revoke insert, update, delete, truncate on public.archivo_rechazado from authenticated;

commit;

-- Comprobación (opcional, solo lectura): a quién se le exige el segundo paso.
--   select nombre, rol, exigir_dos_pasos from public.usuario where activo order by rol, nombre;
-- Archivos rechazados del último mes:
--   select creado_en, origen, nombre, motivo from public.archivo_rechazado
--   where creado_en > now() - interval '30 days' order by creado_en desc;
