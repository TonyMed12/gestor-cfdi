-- Confirmación automática de lecturas de PDF y fotos (T5; RF-15, RNF-05, RN-05 y RN-06).
--
-- Qué hace:
--   1) configuracion_despacho.confirmar_auto (apagado por omisión) y umbral_confianza (50 a 100, por omisión 90).
--      Los permisos son los de la tabla (script 37): solo el administrador los cambia.
--   2) lectura_documento.confirmada_automaticamente y confianza_minima (la menor de los campos clave).
--   3) Acción nueva de la bitácora, confirmo_automaticamente, distinta de la confirmación de una persona. La escribe
--      el servidor sin usuario, con el despacho; por eso se amplía la regla de los scripts 41 y 42. Si se vuelve a
--      ejecutar alguno de los dos, hay que volver a ejecutar este.
-- Confirmar es confirmar la lectura: la clasificación la sigue aprobando el contador.
--
-- Ejecutar después de 45-archivos-sin-cliente.sql. Se puede volver a ejecutar sin problema.
-- Va sin begin/commit a propósito: un valor nuevo de un tipo enumerado no se puede usar en la misma transacción.

alter table public.configuracion_despacho
  add column if not exists confirmar_auto boolean not null default false,
  add column if not exists umbral_confianza integer not null default 90
    check (umbral_confianza between 50 and 100);

alter table public.lectura_documento
  add column if not exists confirmada_automaticamente boolean not null default false,
  add column if not exists confianza_minima integer;

alter type public.accion_bitacora add value if not exists 'confirmo_automaticamente';

create or replace function public.bitacora_sin_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.usuario_id is not null then
    new.despacho_id := (select u.despacho_id from public.usuario u where u.id = new.usuario_id);
    return new;
  end if;
  if new.despacho_id is null or not (
    (coalesce(new.detalle ->> 'origen', '') in ('enlace', 'correo') and new.accion::text = 'subio')
    or new.accion::text = 'confirmo_automaticamente'
  ) then
    raise exception 'Un registro de la bitácora sin usuario solo puede ser un envío por el enlace o por el correo del cliente, o una confirmación automática.'
      using errcode = 'BT002';
  end if;
  return new;
end $$;
revoke execute on function public.bitacora_sin_usuario() from public, anon, authenticated;

-- Comprobación (opcional, solo lectura):
--   select ocurrido_en, detalle from public.bitacora where accion = 'confirmo_automaticamente' order by ocurrido_en desc;
