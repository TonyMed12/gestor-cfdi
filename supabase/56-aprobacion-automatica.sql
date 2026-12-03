-- 56. O-17 (decisión D-03): aprobación automática de facturas de bajo riesgo, con interruptor apagado por omisión.
--
-- Qué hace:
--   1) configuracion_despacho.aprobar_auto (apagado) y tope_auto (10,000 pesos). Solo el administrador los cambia
--      (permisos del script 37).
--   2) factura.aprobada_automaticamente y aprobada_auto_en. Una persona no puede poner esa marca.
--   3) aprobar_factura_automatica: la única forma de aprobar sin una persona. La llama el servidor al guardar un XML y
--      vuelve a comprobar TODAS las condiciones. Los criterios de las alertas los manda la aplicación, como en el
--      script 51 (src/lib/aprobacion-automatica.ts).
--   4) devolver_a_revision: administrador o contador regresan a "Por revisar" una aprobada automáticamente, con
--      motivo y solo si el periodo está abierto.
--   5) Acciones de bitácora aprobo_automaticamente (sin usuario) y devolvio_a_revision. Si se vuelve a ejecutar el
--      script 41, 42 o 46, hay que volver a ejecutar este.
--
-- Ejecutar después de 55-prioridad-de-la-bandeja.sql. Se puede repetir. Va sin begin/commit a propósito: un valor nuevo
-- de un tipo enumerado no se puede usar en la misma transacción en la que se agrega.

alter type public.accion_bitacora add value if not exists 'aprobo_automaticamente';
alter type public.accion_bitacora add value if not exists 'devolvio_a_revision';

alter table public.configuracion_despacho
  add column if not exists aprobar_auto boolean not null default false,
  add column if not exists tope_auto numeric(14,2) not null default 10000 check (tope_auto > 0);

alter table public.factura
  add column if not exists aprobada_automaticamente boolean not null default false,
  add column if not exists aprobada_auto_en timestamptz;

create index if not exists factura_aprobada_automaticamente on public.factura (cliente_id, aprobada_auto_en)
  where aprobada_automaticamente;

create or replace function public.bitacora_sin_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.usuario_id is not null then
    new.despacho_id := (select u.despacho_id from public.usuario u where u.id = new.usuario_id);
    return new;
  end if;
  if new.despacho_id is null or not (
    (coalesce(new.detalle ->> 'origen', '') in ('enlace', 'correo') and new.accion::text = 'subio')
    or new.accion::text in ('confirmo_automaticamente', 'aprobo_automaticamente')
  ) then
    raise exception 'Un registro de la bitácora sin usuario solo puede ser un envío por el enlace o por el correo del cliente, o una confirmación o aprobación automática.'
      using errcode = 'BT002';
  end if;
  return new;
end $$;
revoke execute on function public.bitacora_sin_usuario() from public, anon, authenticated;

-- La marca solo la ponen las funciones de este script: desde una sesión de usuario no se puede escribir.
create or replace function public.proteger_marca_automatica() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and (
    (tg_op = 'INSERT' and new.aprobada_automaticamente)
    or (tg_op = 'UPDATE' and (new.aprobada_automaticamente is distinct from old.aprobada_automaticamente
                              or new.aprobada_auto_en is distinct from old.aprobada_auto_en))
  ) then
    raise exception 'La marca de aprobación automática no se puede cambiar a mano.' using errcode = 'AA001';
  end if;
  return new;
end $$;

drop trigger if exists factura_proteger_marca_automatica on public.factura;
create trigger factura_proteger_marca_automatica
  before insert or update on public.factura
  for each row execute function public.proteger_marca_automatica();

-- Devuelve {"aprobada": true} o {"aprobada": false, "motivo": "..."}.
create or replace function public.aprobar_factura_automatica(p_factura uuid, p_criterio jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  f public.factura%rowtype;
  v_despacho uuid;
  v_activo boolean;
  v_tope numeric;
  v_limite numeric;
  v_pesos numeric;
  v_contraparte text;
  v_emitida boolean;
  v_ingreso text[] := array(select jsonb_array_elements_text(p_criterio -> 'ingreso'));
  v_emisor uuid;
  v_conceptos integer;
  v_sin_regla integer;
  v_centro float8;
  v_veces integer;
  v_dispersion float8;
begin
  select * into f from public.factura where id = p_factura for update;
  if not found then return jsonb_build_object('aprobada', false, 'motivo', 'no_existe'); end if;
  select c.despacho_id into v_despacho from public.clientes c where c.id = f.cliente_id;

  select aprobar_auto, tope_auto, limite_efectivo into v_activo, v_tope, v_limite
  from public.configuracion_despacho where despacho_id = v_despacho;
  if not coalesce(v_activo, false) then return jsonb_build_object('aprobada', false, 'motivo', 'apagada'); end if;

  if f.estado_revision <> 'por_revisar' or f.motivo_exclusion is not null then
    return jsonb_build_object('aprobada', false, 'motivo', 'no_esta_por_revisar');
  end if;
  if f.fuente <> 'xml' or not exists (select 1 from public.archivo a where a.id = f.archivo_id and a.tipo::text = 'xml') then
    return jsonb_build_object('aprobada', false, 'motivo', 'no_es_xml');
  end if;
  -- Solo comprobantes de ingreso: notas de crédito, traslados, pagos y nómina los decide una persona.
  if f.tipo_comprobante <> 'I' then return jsonb_build_object('aprobada', false, 'motivo', 'tipo_de_comprobante'); end if;
  if f.estado_sat::text is distinct from 'vigente' or f.fecha_consulta_sat is null
     or f.fecha_consulta_sat < now() - make_interval(hours => public.horas_vigencia_sat()) then
    return jsonb_build_object('aprobada', false, 'motivo', 'sat_no_vigente');
  end if;
  if not exists (select 1 from public.periodo p where p.id = f.periodo_id and p.estado = 'abierto') then
    return jsonb_build_object('aprobada', false, 'motivo', 'periodo_cerrado');
  end if;

  v_pesos := case when f.moneda = 'MXN' then f.total else round(f.total * f.tipo_cambio, 2) end;
  if v_pesos is null then return jsonb_build_object('aprobada', false, 'motivo', 'sin_tipo_de_cambio'); end if;
  if v_pesos > v_tope then return jsonb_build_object('aprobada', false, 'motivo', 'sobre_el_tope'); end if;

  v_emitida := f.relacion::text = 'emitida';
  v_contraparte := upper(case when v_emitida then f.rfc_receptor else f.rfc_emisor end);

  -- Categorías: cada concepto, por clave asignada a mano o por regla del emisor, del lado correcto.
  select r.categoria_id into v_emisor
  from public.regla_emisor r join public.categoria c on c.id = r.categoria_id
  where r.despacho_id = v_despacho and upper(r.rfc) = v_contraparte and (c.nombre = any (v_ingreso)) = v_emitida;

  select count(*), count(*) filter (where m.categoria_id is null and v_emisor is null)
    into v_conceptos, v_sin_regla
  from public.concepto k
  left join lateral (
    select cc.categoria_id from public.clave_categoria cc join public.categoria c on c.id = cc.categoria_id
    where cc.despacho_id = v_despacho and cc.clave = k.clave_prod_serv and (c.nombre = any (v_ingreso)) = v_emitida
  ) m on true
  where k.factura_id = f.id;
  if v_conceptos = 0 or v_sin_regla > 0 then return jsonb_build_object('aprobada', false, 'motivo', 'sin_regla_propia'); end if;

  -- Alerta: monto atípico (mismo cálculo que el script 51).
  select percentile_cont(0.5) within group (order by h.total::float8), count(*) into v_centro, v_veces
  from public.factura h
  where h.cliente_id = f.cliente_id and h.id <> f.id and h.estado_revision <> 'excluido' and h.relacion = f.relacion
    and h.tipo_comprobante = 'I' and h.moneda = f.moneda and h.total > 0
    and upper(case when v_emitida then h.rfc_receptor else h.rfc_emisor end) = v_contraparte;
  if v_veces >= (p_criterio ->> 'historial_minimo')::int then
    select percentile_cont(0.5) within group (order by abs(h.total::float8 - v_centro)) into v_dispersion
    from public.factura h
    where h.cliente_id = f.cliente_id and h.id <> f.id and h.estado_revision <> 'excluido' and h.relacion = f.relacion
      and h.tipo_comprobante = 'I' and h.moneda = f.moneda and h.total > 0
      and upper(case when v_emitida then h.rfc_receptor else h.rfc_emisor end) = v_contraparte;
    if abs(f.total::float8 - v_centro) > (p_criterio ->> 'desviaciones')::float8
       * greatest(1.4826::float8 * v_dispersion, (p_criterio ->> 'piso_relativo')::float8 * v_centro) then
      return jsonb_build_object('aprobada', false, 'motivo', 'monto_atipico');
    end if;
  end if;

  -- Alerta: repetida con otro folio fiscal.
  if exists (
    select 1 from public.factura h
    where h.cliente_id = f.cliente_id and h.id <> f.id and h.estado_revision <> 'excluido'
      and upper(h.rfc_emisor) = upper(f.rfc_emisor) and upper(h.rfc_receptor) = upper(f.rfc_receptor)
      and h.total = f.total and h.moneda = f.moneda and h.tipo_comprobante = f.tipo_comprobante
      and upper(h.uuid_fiscal) <> upper(f.uuid_fiscal)
      and abs(extract(epoch from (h.emitido_en - f.emitido_en))) <= (p_criterio ->> 'dias_repetida')::int * 86400
  ) then
    return jsonb_build_object('aprobada', false, 'motivo', 'repetida');
  end if;

  -- Alerta: pago en efectivo sobre el límite.
  if not v_emitida and f.moneda = 'MXN' and f.forma_pago = p_criterio ->> 'forma_efectivo' and f.total > v_limite then
    return jsonb_build_object('aprobada', false, 'motivo', 'efectivo');
  end if;

  -- Alerta: emisor en la lista 69-B sin aclarar.
  if not v_emitida and exists (
    select 1 from public.lista_69b l
    where l.despacho_id = v_despacho and upper(l.rfc) = upper(f.rfc_emisor) and lower(l.situacion) !~ '(desvirtuado|sentencia)'
  ) then
    return jsonb_build_object('aprobada', false, 'motivo', 'lista_69b');
  end if;

  -- Alerta: PPD sin complemento de pago (misma regla que la vista ppd_sin_complemento).
  if f.metodo_pago = 'PPD' and not exists (
    select 1 from public.pago_documento d join public.factura p on p.id = d.factura_id
    where d.uuid_documento = upper(f.uuid_fiscal) and p.cliente_id = f.cliente_id and p.estado_sat::text is distinct from 'cancelada'
  ) then
    return jsonb_build_object('aprobada', false, 'motivo', 'ppd_sin_complemento');
  end if;

  update public.concepto k set categoria_id = coalesce((
    select cc.categoria_id from public.clave_categoria cc join public.categoria c on c.id = cc.categoria_id
    where cc.despacho_id = v_despacho and cc.clave = k.clave_prod_serv and (c.nombre = any (v_ingreso)) = v_emitida
  ), v_emisor)
  where k.factura_id = f.id;

  update public.factura
  set estado_revision = 'clasificado', aprobada_automaticamente = true, aprobada_auto_en = now()
  where id = f.id;
  update public.archivo set estado = 'clasificado' where id = f.archivo_id;

  insert into public.bitacora (accion, despacho_id, factura_id, detalle)
  values ('aprobo_automaticamente', v_despacho, f.id, jsonb_build_object(
    'cliente_id', f.cliente_id, 'total_pesos', v_pesos, 'tope', v_tope,
    'condiciones', 'XML, vigente ante el SAT, categorías por clave o emisor, sin alertas, periodo abierto'));

  return jsonb_build_object('aprobada', true);
end $$;
revoke execute on function public.aprobar_factura_automatica(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.aprobar_factura_automatica(uuid, jsonb) to service_role;

create or replace function public.devolver_a_revision(p_factura uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  f public.factura%rowtype;
  v_motivo text := trim(coalesce(p_motivo, ''));
begin
  if not coalesce(public.es_decisor(), false) or not coalesce(public.factura_es_mia(p_factura), false) then
    raise exception 'No tienes permiso para devolver esta factura.' using errcode = '42501';
  end if;
  if length(v_motivo) < 5 or length(v_motivo) > 300 then
    raise exception 'El motivo debe tener de 5 a 300 caracteres.' using errcode = 'AA002';
  end if;
  select * into f from public.factura where id = p_factura for update;
  if not f.aprobada_automaticamente or f.estado_revision <> 'clasificado' then
    raise exception 'Solo se devuelven las facturas aprobadas automáticamente.' using errcode = 'AA003';
  end if;
  if exists (select 1 from public.periodo p where p.id = f.periodo_id and p.estado = 'cerrado') then
    raise exception 'El periodo está cerrado: la factura ya no se devuelve a revisión.' using errcode = 'AA004';
  end if;

  insert into public.bitacora (accion, factura_id, detalle)
  values ('devolvio_a_revision', f.id, jsonb_build_object('motivo', v_motivo, 'cliente_id', f.cliente_id));
  update public.factura
  set estado_revision = 'por_revisar', aprobada_automaticamente = false, aprobada_auto_en = null
  where id = f.id;
  update public.archivo set estado = 'por_revisar', motivo_error = null where id = f.archivo_id;
end $$;
revoke execute on function public.devolver_a_revision(uuid, text) from public, anon;
grant execute on function public.devolver_a_revision(uuid, text) to authenticated;

-- Comprobación (opcional, solo lectura):
--   select ocurrido_en, accion, detalle from public.bitacora
--   where accion in ('aprobo_automaticamente', 'devolvio_a_revision') order by ocurrido_en desc;
