-- Lista 69-B de EJEMPLO (RFC y nombres ficticios) para ver la alerta en pantalla. NO es la lista real del SAT.
-- PROD800114AB4 es el emisor "PRODUCTOR AGRICOLA D" de las facturas de demo: su factura saldrá con el aviso.
-- Ejecutar en el SQL Editor de Supabase. Se puede repetir.
insert into public.lista_69b (despacho_id, rfc, nombre, situacion, fecha_lista)
select d.id, v.rfc, v.nombre, v.situacion, current_date
from public.despacho d
cross join (values
  ('PROD800114AB4', 'PRODUCTOR AGRICOLA D', 'Presunto'),
  ('EJE010101AA1',  'EMPRESA EJEMPLO DEFINITIVO SA DE CV', 'Definitivo'),
  ('EJE020202BB2',  'EMPRESA EJEMPLO DESVIRTUADO SA DE CV', 'Desvirtuado'),
  ('EJE030303CC3',  'EMPRESA EJEMPLO SENTENCIA SA DE CV', 'Sentencia Favorable')
) as v(rfc, nombre, situacion)
on conflict (despacho_id, rfc) do update set nombre = excluded.nombre, situacion = excluded.situacion, fecha_lista = excluded.fecha_lista;
