-- El XML reemplaza la lectura del PDF y el PDF queda como documento vinculado (E8, RF-17, RN-04).
--
-- Antes de este script (lo encontró pruebas/relaciones-historial-pdf-sql.test.mjs):
-- - Cuando llegaba el XML de una factura ya leída de un PDF, la aplicación borraba la factura del PDF y dejaba el
--   PDF «con error» («Reemplazado por el XML de la misma factura»). El PDF no quedaba ligado al XML: aparecía
--   entre los archivos con error, y como un archivo con error se puede volver a subir, el mismo PDF podía
--   entrar otra vez.
-- - Eran tres pasos sueltos: si fallaba el segundo, la factura del PDF ya se había borrado.
--
-- Qué hace:
-- 1) archivo.reemplazado_por: el archivo (XML) cuya lectura sustituyó a la de este PDF.
-- 2) public.reemplazar_lectura_pdf(cliente, folio fiscal, archivo nuevo): en un solo paso quita la factura leída
--    del PDF, deja el PDF como «clasificado» (ya no hay nada que revisar en él) y lo liga al archivo nuevo, con
--    su fila en el historial. Devuelve el id del PDF, o nulo si no había una lectura de PDF que reemplazar.
--    La factura leída del XML entra después como cualquier otra: por revisar (RN-05: nada queda firme sin aprobación).
--    Si la factura del PDF estaba aprobada en un periodo cerrado, la regla del script 22 lo impide (PC001).
-- 3) Solo el servidor (clave de servicio) puede llamarla.
--
-- Ejecutar después de 27-relaciones-e-historial-automaticos.sql. Se puede volver a ejecutar sin problema.
-- Nota: si la factura del PDF tiene movimientos en la bitácora, borrarla requiere además el script
-- 39-eliminar-datos-y-retencion.sql (deja que la bitácora suelte el vínculo a una factura borrada).

begin;

alter table public.archivo add column if not exists reemplazado_por uuid references public.archivo (id) on delete set null;
create index if not exists archivo_reemplazado_por_idx on public.archivo (reemplazado_por) where reemplazado_por is not null;

-- La columna nueva solo la escribe el servidor: desde la sesión siguen permitidos solo estado y motivo (script 08).

create or replace function public.reemplazar_lectura_pdf(p_cliente uuid, p_uuid text, p_archivo_nuevo uuid)
returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_factura uuid;
  v_pdf     uuid;
  v_tipo    public.tipo_archivo;
begin
  select a.tipo into v_tipo from public.archivo a where a.id = p_archivo_nuevo and a.cliente_id = p_cliente;
  if not found then
    raise exception 'El archivo nuevo no existe o no es de este cliente';
  end if;

  select f.id, f.archivo_id into v_factura, v_pdf
  from public.factura f
  where f.cliente_id = p_cliente and upper(f.uuid_fiscal) = upper(p_uuid)
    and f.fuente = 'pdf' and f.archivo_id <> p_archivo_nuevo
  for update;
  if not found then
    return null;
  end if;

  delete from public.factura where id = v_factura;
  update public.archivo
  set estado = 'clasificado', motivo_error = null, reemplazado_por = p_archivo_nuevo
  where id = v_pdf;
  insert into public.archivo_historial (archivo_id, estado, motivo)
  values (v_pdf, 'clasificado',
          case when v_tipo = 'xml' then 'Reemplazado por el XML de la misma factura: queda como documento vinculado'
               else 'Reemplazado por otra lectura de la misma factura' end);
  return v_pdf;
end $$;

revoke execute on function public.reemplazar_lectura_pdf(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.reemplazar_lectura_pdf(uuid, text, uuid) to service_role;

commit;

-- Comprobación (debe devolver 0): PDF marcados con el error anterior que ya tienen el XML en el repositorio.
-- Se pueden ligar a mano con:
--   update public.archivo p set estado = 'clasificado', motivo_error = null, reemplazado_por = x.id ...
--   select count(*) from public.archivo where motivo_error = 'Reemplazado por el XML de la misma factura';
