-- Eliminar los datos de un cliente (D5, RF-50) y retención de cinco años (L5, RNF-14).
--
-- Antes de este script:
--   - No había forma de borrar a un cliente con datos: la bitácora apunta a sus facturas (y no se puede modificar,
--     script 24), y sus periodos cerrados y facturas aprobadas están protegidos (script 22).
--   - Nada impedía que el administrador borrara una factura reciente (RLS le permite borrar, script 04).
--
-- Este script:
--   1) Retención (L5): cada factura se conserva hasta public.vence_retencion(emitido_en). Borrarla antes se rechaza
--      (error RT001), venga de quien venga, salvo dentro de la eliminación controlada del punto 3.
--      Desde cuándo se cuenta: el artículo 30 del Código Fiscal de la Federación pide conservar la contabilidad cinco
--      años a partir de que se presentó o debió presentarse la declaración del ejercicio. Se toma el 30 de abril del
--      año siguiente al de la emisión (la fecha límite más tardía: 31 de marzo personas morales, 30 de abril personas
--      físicas). Es decir: una factura emitida en 2026 vence el 30 de abril de 2032 y se puede borrar desde el
--      1 de mayo de 2032. El año se toma con el desfase fijo de -06:00, igual que el periodo (script 20).
--      Excepción: una factura leída de un PDF (fuente = 'pdf') se puede quitar, porque la aplicación la reemplaza
--      por el XML del mismo folio fiscal (RN-04); el comprobante no se pierde.
--   2) Registro de eliminaciones (tabla eliminacion_cliente): qué cliente, quién, cuándo, si fue a solicitud del
--      cliente, el motivo y cuántos datos se borraron. Solo la escriben las funciones de este script.
--   3) public.eliminar_datos_cliente(cliente, rfc, a_solicitud, motivo): la única vía para borrar a un cliente.
--      - Solo el administrador, con su sesión, y solo clientes de su despacho.
--      - Confirmación fuerte: hay que escribir el RFC del cliente.
--      - Exige una exportación completa de sus datos en los últimos 7 días (queda en la bitácora al terminar la
--        descarga), sin archivos ni decisiones posteriores a ella.
--      - Si alguna factura sigue en retención, exige declarar que es a solicitud del cliente al terminar la
--        relación, con un motivo de al menos 10 caracteres (RNF-14).
--      - Borra archivos, facturas, conceptos, periodos, categorías y reglas del cliente, y al cliente. Recorre las
--        llaves foráneas, así que también borra tablas nuevas ligadas al cliente o a sus facturas.
--      - Deja constancia en la bitácora: un registro de la eliminación y, por cada factura aprobada de un periodo
--        cerrado, un registro con el motivo (así se cumple la regla del script 22 sin quitarla).
--      - Devuelve las rutas de los archivos originales, para que la aplicación los borre del almacenamiento.
--   4) Cambios mínimos a protecciones existentes, solo para esta vía:
--      - bitacora.factura_id pasa a «on delete set null», y la bitácora acepta únicamente ese cambio: soltar el
--        vínculo a una factura que ya no existe. Todo lo demás sigue rechazado (BT001).
--      - Cuentas del portal del cliente (script 35): se borran con el cliente. Sus registros en la bitácora se
--        conservan, pero sin autor (la cuenta ya no existe); la constancia de la eliminación guarda el nombre de
--        esas cuentas. La bitácora solo acepta quitar el autor en ese caso, durante la eliminación de su cliente.
--      - Un periodo cerrado se puede borrar solo durante una eliminación en curso de su cliente.
--
-- Ejecutar después de 26-categorias-de-cliente.sql (y de los scripts 27 a 38, si existen). Se puede volver a ejecutar.
-- Importante: este script redefine public.bitacora_inmutable() (script 24) y public.no_borrar_periodo_cerrado()
-- (script 22). Si se vuelve a ejecutar el 22 o el 24, hay que volver a ejecutar este después; si no, la eliminación
-- falla (no borra nada), pero nada queda desprotegido.
-- Errores que devuelve (la aplicación los traduce en src/lib/eliminacion.ts):
--   RT001 borrar una factura en retención · RT002 falta declarar la solicitud del cliente y el motivo
--   ED001 no es administrador · ED002 cliente no encontrado · ED003 el RFC no coincide · ED004 falta exportar
--   ED005 hubo cambios después de exportar · ED006 hay datos ligados que no se pueden borrar

-- La acción nueva de la bitácora va fuera de la transacción de abajo: un valor nuevo no se puede usar en la misma.
alter type public.accion_bitacora add value if not exists 'elimino_cliente';

begin;

-- 1) Retención -----------------------------------------------------------------------------------------------------
create or replace function public.vence_retencion(p_emitido timestamptz) returns date
language sql immutable set search_path = '' as $$
  select make_date(extract(year from p_emitido at time zone interval '-06:00')::int + 6, 4, 30)
$$;
grant execute on function public.vence_retencion(timestamptz) to authenticated, service_role;

-- 2) Registro de eliminaciones -------------------------------------------------------------------------------------
create table if not exists public.eliminacion_cliente (
  id                       uuid primary key default gen_random_uuid(),
  despacho_id              uuid not null references public.despacho (id),
  cliente_id               uuid not null,  -- sin llave foránea: el cliente se borra
  rfc                      text not null,
  razon_social             text not null,
  solicitado_por           uuid not null references public.usuario (id),
  a_solicitud_del_cliente  boolean not null,
  motivo                   text,
  exportado_en             timestamptz not null,
  facturas_en_retencion    integer not null,
  conteos                  jsonb not null,
  rutas_pendientes         text[],  -- archivos por borrar del almacenamiento; nulo cuando ya se borraron
  transaccion              bigint not null,
  estado                   text not null default 'en_curso' check (estado in ('en_curso', 'datos_borrados', 'terminada')),
  iniciada_en              timestamptz not null default now(),
  archivos_borrados        integer,
  archivos_borrados_en     timestamptz
);
create index if not exists eliminacion_cliente_despacho_idx on public.eliminacion_cliente (despacho_id, iniciada_en desc);

alter table public.eliminacion_cliente enable row level security;
drop policy if exists "administrador consulta las eliminaciones" on public.eliminacion_cliente;
create policy "administrador consulta las eliminaciones" on public.eliminacion_cliente
  for select to authenticated
  using (despacho_id = public.mi_despacho() and public.es_admin());
-- Nadie la escribe directo: solo las funciones de este script.
revoke insert, update, delete, truncate on public.eliminacion_cliente from anon, authenticated, service_role;

-- ¿Esta misma transacción está eliminando los datos de este cliente? Solo eliminar_datos_cliente deja esa marca.
create or replace function public.eliminacion_en_curso(p_cliente uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.eliminacion_cliente e
    where e.cliente_id = p_cliente and e.estado = 'en_curso' and e.transaccion = txid_current()
  )
$$;
revoke execute on function public.eliminacion_en_curso(uuid) from public, anon, authenticated;

-- 1b) Una factura en retención no se borra.
create or replace function public.proteger_retencion_factura() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.eliminacion_en_curso(old.cliente_id) then
    return old;
  end if;
  if old.fuente = 'pdf' then
    return old; -- RN-04: la reemplaza el XML del mismo folio fiscal
  end if;
  if public.vence_retencion(old.emitido_en) >= (now() at time zone interval '-06:00')::date then
    raise exception 'La factura se conserva hasta el % (retención de cinco años): no se puede borrar antes.',
      to_char(public.vence_retencion(old.emitido_en), 'DD/MM/YYYY')
      using errcode = 'RT001';
  end if;
  return old;
end $$;
revoke execute on function public.proteger_retencion_factura() from public, anon, authenticated;

drop trigger if exists factura_proteger_retencion on public.factura;
create trigger factura_proteger_retencion
  before delete on public.factura
  for each row execute function public.proteger_retencion_factura();

-- 4a) La bitácora suelta el vínculo a una factura que ya no existe, y nada más.
alter table public.bitacora drop constraint if exists bitacora_factura_id_fkey;
alter table public.bitacora add constraint bitacora_factura_id_fkey
  foreign key (factura_id) references public.factura (id) on delete set null;

-- Un registro puede quedar sin autor (cuenta del portal borrada con su cliente; el script 41 también lo permite para
-- los envíos por enlace).
alter table public.bitacora alter column usuario_id drop not null;

create or replace function public.bitacora_inmutable() returns trigger
language plpgsql set search_path = '' as $$
declare
  v_portal boolean := false;
begin
  if tg_op = 'UPDATE' then
    -- Excepción 1 (D5): la base pone factura_id en nulo porque la factura se borró. El resto de la fila no cambia.
    if old.factura_id is not null and new.factura_id is null
       and (to_jsonb(new) - 'factura_id') = (to_jsonb(old) - 'factura_id')
       and not exists (select 1 from public.factura f where f.id = old.factura_id) then
      return new;
    end if;
    -- Excepción 2 (D5): se quita el autor porque es una cuenta del portal de un cliente que se está eliminando en
    -- esta misma transacción. El resto de la fila no cambia. (Consulta dinámica: usuario.cliente_id es del script 35.)
    if old.usuario_id is not null and new.usuario_id is null
       and (to_jsonb(new) - 'usuario_id') = (to_jsonb(old) - 'usuario_id')
       and exists (select 1 from information_schema.columns
                   where table_schema = 'public' and table_name = 'usuario' and column_name = 'cliente_id') then
      execute 'select exists (select 1 from public.usuario u
                 where u.id = $1 and u.rol = ''cliente'' and public.eliminacion_en_curso(u.cliente_id))'
        into v_portal using old.usuario_id;
      if v_portal then
        return new;
      end if;
    end if;
  end if;
  raise exception 'La bitácora no se puede modificar ni borrar (RNF-22).' using errcode = 'BT001';
end $$;
revoke execute on function public.bitacora_inmutable() from public, anon, authenticated;

-- 4b) Un periodo cerrado solo se borra durante la eliminación de los datos de su cliente.
create or replace function public.no_borrar_periodo_cerrado() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.estado = 'cerrado' and not public.eliminacion_en_curso(old.cliente_id) then
    raise exception 'Un periodo cerrado no se puede borrar.' using errcode = 'PC003';
  end if;
  return old;
end $$;
revoke execute on function public.no_borrar_periodo_cerrado() from public, anon, authenticated;

-- 3) Eliminación controlada ----------------------------------------------------------------------------------------
-- Borra las filas que apuntan (con una llave foránea que no borra sola) a las filas de p_tabla que cumplen
-- p_condicion, y antes las que apuntan a esas, y así sucesivamente. Las llaves «on delete cascade» y «set null» las
-- resuelve la base. Así, una tabla nueva ligada al cliente, a sus archivos o a sus facturas no rompe la eliminación.
-- Nunca borra usuarios, despachos, bitácora, catálogos ni registros de privacidad: si alguno apunta a los datos del
-- cliente con una llave que no es «cascade» ni «set null», se detiene con ED006.
create or replace function public.borrar_dependientes(p_tabla regclass, p_condicion text, p_nivel integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_condicion text;
  v_hay boolean;
begin
  if p_nivel > 8 then
    raise exception 'Hay demasiados niveles de datos ligados a %.', p_tabla using errcode = 'ED006';
  end if;
  for r in
    select c.conrelid::regclass as hija, c.conkey, c.confkey, t.relname as nombre,
           (select attname from pg_catalog.pg_attribute where attrelid = c.conrelid and attnum = c.conkey[1]) as columna,
           (select attname from pg_catalog.pg_attribute where attrelid = c.confrelid and attnum = c.confkey[1]) as referida
    from pg_catalog.pg_constraint c
    join pg_catalog.pg_class t on t.oid = c.conrelid
    join pg_catalog.pg_namespace n on n.oid = t.relnamespace
    where c.contype = 'f' and c.confrelid = p_tabla and c.conrelid <> p_tabla
      and c.confdeltype in ('a', 'r')  -- no action o restrict: bloquean el borrado
      and n.nspname = 'public'
    order by t.relname
  loop
    if array_length(r.conkey, 1) <> 1 then
      raise exception 'La tabla % apunta a % con una llave de varias columnas: no se puede borrar sola.', r.hija, p_tabla
        using errcode = 'ED006';
    end if;
    v_condicion := format('%I in (select %I from %s where %s)', r.columna, r.referida, p_tabla, p_condicion);
    if r.nombre in ('usuario', 'despacho', 'bitacora', 'eliminacion_cliente', 'solicitud_arco') or r.nombre like 'cat\_%' then
      execute format('select exists (select 1 from %s where %s)', r.hija, v_condicion) into v_hay;
      if v_hay then
        raise exception 'La tabla % tiene datos ligados al cliente que no se borran por esta vía.', r.hija
          using errcode = 'ED006';
      end if;
      continue;
    end if;
    perform public.borrar_dependientes(r.hija, v_condicion, p_nivel + 1);
    execute format('delete from %s where %s', r.hija, v_condicion);
  end loop;
end $$;
revoke execute on function public.borrar_dependientes(regclass, text, integer) from public, anon, authenticated, service_role;

create or replace function public.eliminar_datos_cliente(
  p_cliente uuid, p_rfc text, p_a_solicitud boolean, p_motivo text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cliente    public.clientes%rowtype;
  v_motivo     text := nullif(trim(coalesce(p_motivo, '')), '');
  v_exportado  timestamptz;
  v_retencion  integer;
  v_conteos    jsonb;
  v_rutas      text[];
  v_id         uuid;
  v_cuentas    uuid[] := '{}';
  v_nombres    text[] := '{}';
begin
  if auth.uid() is null or not public.es_admin() then
    raise exception 'Solo el administrador puede eliminar los datos de un cliente.' using errcode = 'ED001';
  end if;
  select * into v_cliente from public.clientes
  where id = p_cliente and despacho_id = public.mi_despacho()
  for update;
  if not found then
    raise exception 'No se encontró ese cliente en tu despacho.' using errcode = 'ED002';
  end if;
  if upper(trim(coalesce(p_rfc, ''))) <> upper(trim(v_cliente.rfc)) then
    raise exception 'El RFC escrito no coincide con el del cliente.' using errcode = 'ED003';
  end if;

  -- Exportación completa y reciente, hecha por alguien del despacho.
  select max(b.ocurrido_en) into v_exportado
  from public.bitacora b join public.usuario u on u.id = b.usuario_id
  where b.accion = 'exporto'
    and b.detalle ->> 'tipo' = 'datos_cliente'
    and b.detalle ->> 'cliente_id' = p_cliente::text
    and b.detalle ->> 'completa' = 'true'
    and u.despacho_id = v_cliente.despacho_id
    and b.ocurrido_en > now() - interval '7 days';
  if v_exportado is null then
    raise exception 'Antes de eliminar hay que exportar los datos del cliente (en los últimos 7 días).' using errcode = 'ED004';
  end if;
  if exists (select 1 from public.archivo a where a.cliente_id = p_cliente and a.recibido_en > v_exportado)
     or exists (
       select 1 from public.bitacora b join public.factura f on f.id = b.factura_id
       where f.cliente_id = p_cliente and b.ocurrido_en > v_exportado) then
    raise exception 'Hubo archivos o cambios después de la última exportación: exporta de nuevo.' using errcode = 'ED005';
  end if;

  -- Retención (L5, RNF-14): antes de tiempo solo a solicitud del cliente, con motivo.
  select count(*) into v_retencion from public.factura f
  where f.cliente_id = p_cliente
    and public.vence_retencion(f.emitido_en) >= (now() at time zone interval '-06:00')::date;
  if v_retencion > 0 and (not coalesce(p_a_solicitud, false) or length(coalesce(v_motivo, '')) < 10) then
    raise exception 'Hay % factura(s) en retención de cinco años: solo se borran a solicitud del cliente, con el motivo (mínimo 10 caracteres).', v_retencion
      using errcode = 'RT002';
  end if;

  -- Portal del cliente (script 35): sus cuentas con rol cliente se borran junto con el cliente (on delete cascade).
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'usuario' and column_name = 'cliente_id') then
    execute 'select coalesce(array_agg(u.id), ''{}''), coalesce(array_agg(u.nombre), ''{}'')
             from public.usuario u where u.cliente_id = $1 and u.rol = ''cliente'''
      into v_cuentas, v_nombres using p_cliente;
  end if;

  select jsonb_build_object(
    'archivos', (select count(*) from public.archivo a where a.cliente_id = p_cliente),
    'facturas', (select count(*) from public.factura f where f.cliente_id = p_cliente),
    'conceptos', (select count(*) from public.concepto k join public.factura f on f.id = k.factura_id where f.cliente_id = p_cliente),
    'periodos', (select count(*) from public.periodo p where p.cliente_id = p_cliente),
    'periodos_cerrados', (select count(*) from public.periodo p where p.cliente_id = p_cliente and p.estado = 'cerrado'),
    'categorias', (select count(*) from public.categoria g where g.cliente_id = p_cliente),
    'reglas', (select count(*) from public.regla r where r.cliente_id = p_cliente)
  ) into v_conteos;
  select coalesce(array_agg(a.ruta_original order by a.ruta_original), '{}') into v_rutas
  from public.archivo a where a.cliente_id = p_cliente;

  -- La marca que reconocen las protecciones (retención y periodo cerrado), solo en esta transacción.
  insert into public.eliminacion_cliente (despacho_id, cliente_id, rfc, razon_social, solicitado_por,
    a_solicitud_del_cliente, motivo, exportado_en, facturas_en_retencion, conteos, rutas_pendientes, transaccion)
  values (v_cliente.despacho_id, p_cliente, v_cliente.rfc, v_cliente.razon_social, auth.uid(),
    coalesce(p_a_solicitud, false), v_motivo, v_exportado, v_retencion, v_conteos, v_rutas, txid_current())
  returning id into v_id;

  -- RN-07: cada factura aprobada de un periodo cerrado cambia solo con su motivo en la bitácora (script 22).
  -- El registro conserva el folio fiscal: al borrarse la factura, la fila queda sin vínculo pero con el dato.
  insert into public.bitacora (factura_id, usuario_id, accion, detalle)
  select f.id, auth.uid(), 'elimino_cliente', jsonb_build_object(
    'tipo', 'factura_periodo_cerrado',
    'motivo_periodo_cerrado', 'Eliminación de los datos del cliente' || coalesce(': ' || v_motivo, ''),
    'periodo_cerrado', p.mes_anio,
    'uuid_fiscal', f.uuid_fiscal,
    'cliente_id', p_cliente,
    'eliminacion_id', v_id)
  from public.factura f join public.periodo p on p.id = f.periodo_id
  where f.cliente_id = p_cliente and f.estado_revision = 'clasificado' and p.estado = 'cerrado';

  -- Los registros de la bitácora de las cuentas del portal se conservan sin autor: la cuenta se borra con el cliente.
  if array_length(v_cuentas, 1) > 0 then
    update public.bitacora set usuario_id = null where usuario_id = any (v_cuentas);
  end if;

  perform public.borrar_dependientes('public.clientes'::regclass, format('id = %L', p_cliente), 0);
  delete from public.clientes where id = p_cliente;

  update public.eliminacion_cliente set estado = 'datos_borrados' where id = v_id;

  -- Constancia (RF-50): quién, cuándo (los pone la base), qué cliente, por qué y cuánto se borró.
  insert into public.bitacora (usuario_id, accion, detalle)
  values (auth.uid(), 'elimino_cliente', jsonb_build_object(
    'tipo', 'eliminacion_cliente',
    'eliminacion_id', v_id,
    'cliente_id', p_cliente,
    'rfc', v_cliente.rfc,
    'razon_social', v_cliente.razon_social,
    'a_solicitud_del_cliente', coalesce(p_a_solicitud, false),
    'motivo', v_motivo,
    'facturas_en_retencion', v_retencion,
    'exportado_en', v_exportado,
    'cuentas_portal', to_jsonb(v_nombres),
    'conteos', v_conteos));

  -- Las cuentas del portal ya no tienen fila en usuario; la aplicación borra además su acceso (Authentication).
  return jsonb_build_object('eliminacion_id', v_id, 'conteos', v_conteos, 'rutas', to_jsonb(v_rutas),
    'cuentas_portal', to_jsonb(v_cuentas));
end $$;
revoke execute on function public.eliminar_datos_cliente(uuid, text, boolean, text) from public, anon;
grant execute on function public.eliminar_datos_cliente(uuid, text, boolean, text) to authenticated;

-- La aplicación avisa que ya borró los archivos del almacenamiento (o cuántos pudo): la eliminación queda terminada.
create or replace function public.confirmar_archivos_eliminados(p_eliminacion uuid, p_borrados integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.es_admin() then
    raise exception 'Solo el administrador puede eliminar los datos de un cliente.' using errcode = 'ED001';
  end if;
  update public.eliminacion_cliente
  set estado = 'terminada', archivos_borrados = p_borrados, archivos_borrados_en = now(), rutas_pendientes = null
  where id = p_eliminacion and despacho_id = public.mi_despacho() and estado = 'datos_borrados';
  if not found then
    raise exception 'No se encontró esa eliminación pendiente.' using errcode = 'ED002';
  end if;
end $$;
revoke execute on function public.confirmar_archivos_eliminados(uuid, integer) from public, anon;
grant execute on function public.confirmar_archivos_eliminados(uuid, integer) to authenticated;

commit;

-- Comprobación (opcional, solo lectura):
-- Facturas y su vencimiento de retención:
--   select uuid_fiscal, emitido_en, public.vence_retencion(emitido_en) as conservar_hasta from public.factura limit 20;
-- Eliminaciones hechas, y las que aún tienen archivos por borrar del almacenamiento:
--   select razon_social, rfc, estado, a_solicitud_del_cliente, motivo, iniciada_en, conteos,
--          coalesce(array_length(rutas_pendientes, 1), 0) as archivos_pendientes
--   from public.eliminacion_cliente order by iniciada_en desc;
