-- Corrección de los datos leídos de un PDF o un escaneo, con autor y fecha (E6, RF-15, RF-18).
--
-- Qué hace:
-- 1) Tabla correccion_lectura: cada corrección de un campo, con el valor anterior, el nuevo, quién y cuándo.
--    Solo se lee (mismo alcance que el archivo); no se edita ni se borra.
-- 2) corregir_lectura(archivo, campo, valor, motivo): la única vía para corregir. En una sola operación:
--    - revisa que quien corrige sea administrador o contador del despacho del cliente (el auxiliar no corrige);
--    - solo corrige facturas leídas de PDF o imagen: los datos de un XML no se tocan (RN-04);
--    - valida el valor (UUID, RFC, importe, fecha, catálogos);
--    - respeta el cierre de periodo (script 22, RN-07): si la factura ya está aprobada o excluida en un periodo
--      cerrado, exige el motivo (5 letras o más) y lo deja en la bitácora antes del cambio;
--    - escribe en la bitácora (acción "corrigio"), cambia la factura, guarda la corrección y marca el campo
--      como corregido en lectura_documento (confianza 100, con autor y fecha).
--    Si se corrige un RFC, recalcula si la factura es emitida o recibida; el RFC del cliente debe seguir siendo
--    el emisor o el receptor.
-- 3) confirmar_lectura(archivo): la persona revisó los datos contra la imagen; la factura pasa de
--    "por confirmar" a "por revisar" (ya se puede aprobar) y queda en la bitácora.
--
-- Ejecutar después de 31-lectura-de-documentos.sql. Se puede volver a ejecutar sin problema.
-- Errores que devuelve (la aplicación los traduce, src/lib/correccion-lectura.ts):
--   CL001 sin permiso · CL002 no hay factura de ese archivo · CL003 la factura viene de un XML
--   CL004 campo o valor no válido · CL005 el RFC del cliente dejaría de aparecer · PC001 periodo cerrado sin motivo

begin;

create table if not exists public.correccion_lectura (
  id              uuid primary key default gen_random_uuid(),
  archivo_id      uuid not null references public.archivo (id) on delete cascade,
  factura_id      uuid references public.factura (id) on delete set null,
  campo           text not null,
  valor_anterior  text,
  valor_nuevo     text,
  corregido_por   uuid not null references public.usuario (id),
  corregido_en    timestamptz not null default now()
);
create index if not exists correccion_lectura_archivo on public.correccion_lectura (archivo_id, corregido_en);

alter table public.correccion_lectura enable row level security;
drop policy if exists "ver" on public.correccion_lectura;
create policy "ver" on public.correccion_lectura for select to authenticated
  using (exists (select 1 from public.archivo a where a.id = archivo_id) and public.es_personal());
revoke insert, update, delete, truncate on public.correccion_lectura from anon, authenticated;

create or replace function public.corregir_lectura(p_archivo uuid, p_campo text, p_valor text, p_motivo text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_usuario  uuid := auth.uid();
  v_nombre   text;
  f          public.factura%rowtype;
  v_valor    text := nullif(trim(coalesce(p_valor, '')), '');
  v_anterior text;
  v_motivo   text := trim(regexp_replace(coalesce(p_motivo, ''), '\s+', ' ', 'g'));
  v_cerrado  boolean;
  v_rfc      text;
  v_detalle  jsonb;
begin
  if v_usuario is null or not public.es_decisor() then
    raise exception 'Solo el administrador o el contador pueden corregir una lectura.' using errcode = 'CL001';
  end if;

  select * into f from public.factura where archivo_id = p_archivo for update;
  if not found or not public.cliente_es_mio(f.cliente_id) then
    raise exception 'No hay una factura leída de ese archivo.' using errcode = 'CL002';
  end if;
  if f.fuente <> 'pdf' then
    raise exception 'La factura viene de un XML: sus datos no se corrigen.' using errcode = 'CL003';
  end if;

  -- Validación por campo (los que no aceptan vacío fallan con valor nulo).
  if p_campo in ('uuid_fiscal', 'rfc_emisor', 'rfc_receptor') then v_valor := upper(v_valor); end if;
  if not coalesce(case p_campo
    when 'uuid_fiscal'      then v_valor ~ '^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$'
    when 'rfc_emisor'       then v_valor ~ '^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$'
    when 'rfc_receptor'     then v_valor ~ '^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$'
    when 'nombre_emisor'    then v_valor is null or length(v_valor) <= 300
    when 'nombre_receptor'  then v_valor is null or length(v_valor) <= 300
    when 'subtotal'         then v_valor ~ '^[0-9]{1,12}(\.[0-9]{1,2})?$'
    when 'total'            then v_valor ~ '^[0-9]{1,12}(\.[0-9]{1,2})?$'
    when 'emitido_en'       then v_valor ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[T ][0-9]{2}:[0-9]{2}(:[0-9]{2})?([+-][0-9]{2}:[0-9]{2}|Z)?$'
    when 'timbrado_en'      then v_valor ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[T ][0-9]{2}:[0-9]{2}(:[0-9]{2})?([+-][0-9]{2}:[0-9]{2}|Z)?$'
    when 'tipo_comprobante' then v_valor in ('I', 'E', 'T', 'P', 'N')
    when 'uso_cfdi'         then v_valor ~ '^[A-Z]{1,2}[0-9]{2}$'
    when 'forma_pago'       then v_valor is null or v_valor ~ '^[0-9]{2}$'
    when 'metodo_pago'      then v_valor is null or v_valor in ('PUE', 'PPD')
    when 'moneda'           then v_valor ~ '^[A-Z]{3}$'
    else false end, false) then
    raise exception 'El valor de % no es válido.', p_campo using errcode = 'CL004';
  end if;

  -- Periodo cerrado (RN-07): una factura ya decidida solo cambia con motivo.
  select coalesce((select p.estado = 'cerrado' from public.periodo p where p.id = f.periodo_id), false) into v_cerrado;
  if v_cerrado and f.estado_revision in ('clasificado', 'excluido') and length(v_motivo) < 5 then
    raise exception 'La factura es de un periodo cerrado: el cambio necesita un motivo en la bitácora.' using errcode = 'PC001';
  end if;

  v_anterior := to_jsonb(f) ->> p_campo;
  v_detalle := jsonb_build_object('lectura', 'correccion', 'archivo_id', p_archivo, 'campo', p_campo,
                                  'anterior', v_anterior, 'nuevo', v_valor);
  if v_cerrado and length(v_motivo) >= 5 then
    v_detalle := v_detalle || jsonb_build_object('motivo_periodo_cerrado', left(v_motivo, 300));
  end if;
  -- La bitácora va antes del cambio: el script 22 busca ahí el motivo.
  insert into public.bitacora (factura_id, usuario_id, accion, detalle) values (f.id, v_usuario, 'corrigio', v_detalle);

  case p_campo
    when 'uuid_fiscal'      then update public.factura set uuid_fiscal = v_valor where id = f.id;
    when 'rfc_emisor'       then update public.factura set rfc_emisor = v_valor where id = f.id;
    when 'rfc_receptor'     then update public.factura set rfc_receptor = v_valor where id = f.id;
    when 'nombre_emisor'    then update public.factura set nombre_emisor = v_valor where id = f.id;
    when 'nombre_receptor'  then update public.factura set nombre_receptor = v_valor where id = f.id;
    when 'subtotal'         then update public.factura set subtotal = v_valor::numeric where id = f.id;
    when 'total'            then update public.factura set total = v_valor::numeric where id = f.id;
    when 'emitido_en'       then update public.factura set emitido_en = v_valor::timestamptz where id = f.id;
    when 'timbrado_en'      then update public.factura set timbrado_en = v_valor::timestamptz where id = f.id;
    when 'tipo_comprobante' then update public.factura set tipo_comprobante = v_valor where id = f.id;
    when 'uso_cfdi'         then update public.factura set uso_cfdi = v_valor where id = f.id;
    when 'forma_pago'       then update public.factura set forma_pago = v_valor where id = f.id;
    when 'metodo_pago'      then update public.factura set metodo_pago = v_valor where id = f.id;
    when 'moneda'           then update public.factura set moneda = v_valor where id = f.id;
  end case;

  -- Si cambió un RFC: el del cliente debe seguir en la factura, y se recalcula si es emitida o recibida.
  if p_campo in ('rfc_emisor', 'rfc_receptor') then
    select upper(c.rfc) into v_rfc from public.clientes c where c.id = f.cliente_id;
    select * into f from public.factura where id = f.id;
    if v_rfc is distinct from upper(f.rfc_emisor) and v_rfc is distinct from upper(f.rfc_receptor) then
      raise exception 'El RFC del cliente debe ser el del emisor o el del receptor.' using errcode = 'CL005';
    end if;
    update public.factura
    set relacion = case when upper(rfc_emisor) = v_rfc then 'emitida' else 'recibida' end::public.relacion_factura
    where id = f.id;
  end if;

  insert into public.correccion_lectura (archivo_id, factura_id, campo, valor_anterior, valor_nuevo, corregido_por)
  values (p_archivo, f.id, p_campo, v_anterior, v_valor, v_usuario);

  select u.nombre into v_nombre from public.usuario u where u.id = v_usuario;
  insert into public.lectura_documento (archivo_id, origen) values (p_archivo, 'texto') on conflict (archivo_id) do nothing;
  update public.lectura_documento l
  set campos = jsonb_set(
    l.campos, array[p_campo],
    (coalesce(l.campos -> p_campo, '{}'::jsonb) - 'motivo' - 'pendiente') || jsonb_build_object(
      'valor', v_valor, 'confianza', 100,
      'corregido', jsonb_build_object('por', v_usuario, 'nombre', v_nombre, 'en', now(), 'anterior', v_anterior)))
  where l.archivo_id = p_archivo;
end $$;

revoke execute on function public.corregir_lectura(uuid, text, text, text) from public, anon;
grant execute on function public.corregir_lectura(uuid, text, text, text) to authenticated;

create or replace function public.confirmar_lectura(p_archivo uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_usuario uuid := auth.uid();
  f         public.factura%rowtype;
begin
  if v_usuario is null or not public.es_decisor() then
    raise exception 'Solo el administrador o el contador pueden confirmar una lectura.' using errcode = 'CL001';
  end if;
  select * into f from public.factura where archivo_id = p_archivo for update;
  if not found or not public.cliente_es_mio(f.cliente_id) then
    raise exception 'No hay una factura leída de ese archivo.' using errcode = 'CL002';
  end if;
  if f.estado_revision <> 'por_confirmar' then
    return; -- ya estaba confirmada o decidida
  end if;
  insert into public.bitacora (factura_id, usuario_id, accion, detalle)
  values (f.id, v_usuario, 'corrigio', jsonb_build_object('lectura', 'confirmada', 'archivo_id', p_archivo));
  update public.factura set estado_revision = 'por_revisar' where id = f.id;
  insert into public.lectura_documento (archivo_id, origen) values (p_archivo, 'texto') on conflict (archivo_id) do nothing;
  update public.lectura_documento set confirmada_por = v_usuario, confirmada_en = now() where archivo_id = p_archivo;
end $$;

revoke execute on function public.confirmar_lectura(uuid) from public, anon;
grant execute on function public.confirmar_lectura(uuid) to authenticated;

commit;

-- Comprobación (opcional, solo lectura):
-- Correcciones recientes, con quién y cuándo:
--   select c.corregido_en, u.nombre, c.campo, c.valor_anterior, c.valor_nuevo
--   from public.correccion_lectura c join public.usuario u on u.id = c.corregido_por
--   order by c.corregido_en desc limit 50;
