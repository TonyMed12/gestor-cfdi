-- El historial de un archivo ya no puede quedar con dos filas a la misma hora (E9, RF-06).
--
-- Antes de este script: la función del script 27 busca la última fila del historial por hora y desempata por id, que
-- es aleatorio. Si «recibido» y «leyendo» quedaban a la misma hora, a veces tomaba «recibido» como la última, no
-- reconocía el «leyendo» repetido y el historial lo mostraba dos veces (y en orden variable). Se veía de forma
-- intermitente en pruebas/relaciones-historial-pdf-sql.test.mjs: el reloj de la base de pruebas avanza por
-- milisegundos. En Postgres, con microsegundos, el empate es muy improbable.
--
-- Qué hace: una fila nueva nunca queda a la misma hora (ni antes, por menos de 100 ms) que la última del archivo: se
-- le suma un milisegundo. Así la última fila es siempre una sola y el orden es el de llegada. Las filas con una hora
-- claramente anterior (la reparación de «recibido» del script 27) se respetan.
--
-- Ejecutar después de 56-aprobacion-automatica.sql. Se puede volver a ejecutar sin problema. Si se vuelve a ejecutar el
-- script 27, hay que volver a ejecutar este.

begin;

create or replace function public.archivo_historial_sin_repetir() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_ultima public.archivo_historial;
begin
  -- Varias filas de una misma transacción traerían la misma hora (now()): se usa la del reloj para ordenarlas.
  if new.ocurrido_en = transaction_timestamp() then
    new.ocurrido_en := clock_timestamp();
  end if;
  select * into v_ultima from public.archivo_historial h
  where h.archivo_id = new.archivo_id
  order by h.ocurrido_en desc, h.id desc
  limit 1;
  if not found then
    return new;
  end if;
  -- Repite el estado de la última en menos de 10 segundos: las dos filas se funden en una.
  if v_ultima.estado = new.estado
     and new.ocurrido_en > v_ultima.ocurrido_en - interval '100 milliseconds'
     and new.ocurrido_en < v_ultima.ocurrido_en + interval '10 seconds' then
    if new.motivo is not null and new.motivo is distinct from v_ultima.motivo then
      update public.archivo_historial set motivo = new.motivo where id = v_ultima.id;
    end if;
    return null;
  end if;
  -- Otro estado a la misma hora que la última: va justo después.
  if new.ocurrido_en <= v_ultima.ocurrido_en
     and new.ocurrido_en > v_ultima.ocurrido_en - interval '100 milliseconds' then
    new.ocurrido_en := v_ultima.ocurrido_en + interval '1 millisecond';
  end if;
  return new;
end $$;
revoke execute on function public.archivo_historial_sin_repetir() from public, anon, authenticated;

commit;
