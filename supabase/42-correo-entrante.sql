-- Recibir facturas por un correo dedicado a cada cliente (J2, RF-01, RF-03).
--
-- Qué hace:
-- 1) correo_cliente: la dirección de cada cliente es facturas+<alias>@<dominio>. Aquí vive el alias (16 caracteres al
--    azar). Tabla sin políticas, como enlace_acceso (script 14): ningún usuario la lee ni la escribe; solo el servidor
--    con la clave de servicio, que antes comprueba que quien pregunta es administrador o contador del despacho.
-- 2) correo_recibido: un registro por cada correo que llegó a la dirección de un cliente, con su remitente, asunto,
--    estado (procesando, recibido, parcial, rechazado), el motivo del rechazo y lo que pasó con cada adjunto.
--    - Idempotencia: un mismo mensaje (mensaje_id) solo se registra una vez por cliente; un reintento del servicio de
--      correo choca con la llave única y no vuelve a guardar nada.
--    - Lo ven el administrador y el contador del despacho del cliente (no el auxiliar, igual que la dirección).
--      Nadie lo escribe desde su sesión: solo el servidor.
--    - Un correo a una dirección que no existe no se registra (no se sabe de qué despacho sería).
-- 3) archivo.origen acepta 'correo', además de los valores que ya hubiera.
-- 4) Bitácora: los archivos que llegan por correo no tienen usuario. El script 41 ya admite registros sin usuario
--    para los envíos por enlace (los escribe el servidor, con el despacho del cliente); aquí se admiten también los
--    del correo (detalle.origen = 'correo', con el remitente). El administrador del despacho los ve como los demás.
--
-- Ejecutar después de 41-bitacora-envios-por-enlace.sql. Se puede volver a ejecutar sin problema.
-- Importante: este script redefine public.bitacora_sin_usuario() (script 41). Si se vuelve a ejecutar el 41, hay que
-- volver a ejecutar este después; si no, lo que llegue por correo se guarda igual pero no queda en la bitácora.
-- Las dos tablas se borran con el cliente (on delete cascade).

begin;

-- 1) Alias de la dirección de cada cliente.
create table if not exists public.correo_cliente (
  cliente_id  uuid primary key references public.clientes (id) on delete cascade,
  alias       varchar(32) not null unique check (alias ~ '^[a-z0-9]{12,32}$'),
  creado_en   timestamptz not null default now()
);
alter table public.correo_cliente enable row level security;
-- Sin políticas a propósito. Y sin permisos para los usuarios.
revoke all on public.correo_cliente from anon, authenticated;

-- 2) Correos recibidos y rechazados.
create table if not exists public.correo_recibido (
  id            uuid primary key default gen_random_uuid(),
  cliente_id    uuid not null references public.clientes (id) on delete cascade,
  mensaje_id    varchar(300) not null,
  remitente     varchar(320) not null default '',
  asunto        varchar(300) not null default '',
  destinatario  varchar(320) not null default '',
  estado        varchar(12) not null default 'procesando'
                check (estado in ('procesando', 'recibido', 'parcial', 'rechazado')),
  motivo        text,
  adjuntos      jsonb not null default '[]'::jsonb,  -- [{ nombre, texto, bien }]
  recibido_en   timestamptz not null default now(),
  unique (cliente_id, mensaje_id)
);
create index if not exists correo_recibido_cliente_fecha on public.correo_recibido (cliente_id, recibido_en desc);

alter table public.correo_recibido enable row level security;
drop policy if exists "decisores ven los correos de sus clientes" on public.correo_recibido;
create policy "decisores ven los correos de sus clientes" on public.correo_recibido
  for select to authenticated
  using (public.es_decisor() and public.cliente_es_mio(cliente_id));
-- Solo lectura para los usuarios; sin sesión, nada.
revoke all on public.correo_recibido from anon, authenticated;
grant select on public.correo_recibido to authenticated;

-- 3) Origen 'correo' en los archivos. Se conservan los valores que ya acepte la regla (otros scripts pueden haber
--    agregado los suyos) y se suma 'correo'.
do $$
declare
  v_actual text;
  v_valores text[];
begin
  select pg_get_constraintdef(c.oid) into v_actual
  from pg_catalog.pg_constraint c
  where c.conrelid = 'public.archivo'::regclass and c.conname = 'archivo_origen_check';
  if v_actual is not null and position('''correo''' in v_actual) > 0 then
    return;
  end if;
  select coalesce(array_agg(distinct m[1]), '{}') into v_valores
  from regexp_matches(coalesce(v_actual, ''), '''([a-z_]+)''', 'g') as m;
  if cardinality(v_valores) = 0 then
    v_valores := array['manual', 'enlace', 'entrada'];
  end if;
  v_valores := v_valores || 'correo'::text;
  alter table public.archivo drop constraint if exists archivo_origen_check;
  execute format(
    'alter table public.archivo add constraint archivo_origen_check check (origen in (%s))',
    (select string_agg(quote_literal(v), ', ' order by v) from unnest(v_valores) as v)
  );
end $$;

-- 4) Bitácora de lo que llega por correo (sin usuario). El script 41 ya permite un registro sin usuario para los
--    envíos por enlace, con el despacho en la columna despacho_id; aquí se admite también detalle.origen = 'correo'.
--    Es la misma función del script 41 con ese único cambio.
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'bitacora' and column_name = 'despacho_id') then
    raise exception 'Falta ejecutar antes 41-bitacora-envios-por-enlace.sql (bitácora sin usuario).';
  end if;
end $$;

create or replace function public.bitacora_sin_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.usuario_id is not null then
    new.despacho_id := (select u.despacho_id from public.usuario u where u.id = new.usuario_id);
    return new;
  end if;
  if coalesce(new.detalle ->> 'origen', '') not in ('enlace', 'correo') or new.accion <> 'subio' or new.despacho_id is null then
    raise exception 'Un registro de la bitácora sin usuario solo puede ser un envío por el enlace o por el correo del cliente.'
      using errcode = 'BT002';
  end if;
  return new;
end $$;
revoke execute on function public.bitacora_sin_usuario() from public, anon, authenticated;

commit;

-- Comprobación (opcional, solo lectura):
-- Correos de los últimos 7 días por cliente y estado:
--   select c.razon_social, r.estado, count(*) from public.correo_recibido r join public.clientes c on c.id = r.cliente_id
--   where r.recibido_en > now() - interval '7 days' group by 1, 2 order by 1, 2;
-- Archivos que entraron por correo:
--   select count(*) from public.archivo where origen = 'correo';
