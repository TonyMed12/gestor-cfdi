-- Lectura de PDF, escaneos e imágenes con confianza por campo (E4, E5, E6, E7; RF-13 a RF-16).
--
-- Qué hace:
-- 1) Tabla lectura_documento: una fila por archivo PDF o imagen que se intentó leer. Guarda de dónde salió la
--    lectura ("texto" del PDF u "ocr"), la confianza de cada campo (0 a 100), los campos que quedaron pendientes,
--    la medida de calidad de la imagen y, si no se pudo leer, el aviso con el motivo ("imagen borrosa"...).
--    La escribe el servidor con la clave de servicio; el personal del despacho solo la lee (mismo alcance que el
--    archivo). Las correcciones entran por la función del script 32.
-- 2) guardar_factura (misma firma que en 18-factura-desde-pdf.sql) ahora también acepta:
--    - archivos de tipo imagen (una foto leída por OCR); su fuente queda como 'pdf', es decir "no es el XML":
--      cuando llega el XML de esa factura, la reemplaza igual que a un PDF (RN-04);
--    - p_factura.estado_revision = 'por_confirmar': la factura queda fuera de los resúmenes hasta que una persona
--      la confirma (lecturas por OCR mientras no se mida la precisión, o con datos clave dudosos; M3, RN-06).
--    Lo demás de la función no cambia.
--
-- Ejecutar después de 18-factura-desde-pdf.sql (y de 15-bandeja-entrada.sql). Se puede volver a ejecutar sin problema.

begin;

create table if not exists public.lectura_documento (
  archivo_id      uuid primary key references public.archivo (id) on delete cascade,
  origen          text not null check (origen in ('texto', 'ocr')),
  -- { campo: { valor, confianza, motivo?, pendiente?, corregido?: { por, nombre, en, anterior } } }
  campos          jsonb not null default '{}'::jsonb,
  -- { ancho, alto, brillo, contraste, nitidez, altoLetra, inclinacion, suficiente, motivos: [] } (solo OCR)
  calidad         jsonb,
  -- Por qué no se leyó como factura (queda por revisión).
  aviso           text,
  -- Por qué la factura quedó "por confirmar" (vacío si no aplica) y quién la confirmó.
  por_confirmar   text,
  confirmada_por  uuid references public.usuario (id),
  confirmada_en   timestamptz,
  leido_en        timestamptz not null default now()
);

alter table public.lectura_documento enable row level security;

-- Se ve lo mismo que el archivo: la política del archivo decide (despacho y, para el auxiliar, sus clientes).
drop policy if exists "ver" on public.lectura_documento;
create policy "ver" on public.lectura_documento for select to authenticated
  using (exists (select 1 from public.archivo a where a.id = archivo_id) and public.es_personal());

-- Nadie con sesión la escribe directo: el servidor (clave de servicio) y corregir_lectura (script 32).
revoke insert, update, delete, truncate on public.lectura_documento from anon, authenticated;

create or replace function public.guardar_factura(p_archivo uuid, p_factura jsonb, p_conceptos jsonb)
returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_factura  uuid;
  v_concepto uuid;
  v_motivo   text := p_factura->>'motivo_exclusion';
  c jsonb;
  i jsonb;
begin
  perform 1 from public.archivo
  where id = p_archivo and tipo in ('xml', 'pdf', 'imagen') and estado = 'leyendo'
  for update;
  if not found then
    raise exception 'El archivo no existe o no está en lectura';
  end if;

  insert into public.factura (
    archivo_id, cliente_id, uuid_fiscal, tipo_comprobante, relacion,
    rfc_emisor, nombre_emisor, rfc_receptor, nombre_receptor,
    uso_cfdi, forma_pago, metodo_pago, subtotal, total, moneda,
    estado_revision, motivo_exclusion, emitido_en, timbrado_en, fuente)
  select a.id, a.cliente_id, p_factura->>'uuid_fiscal', p_factura->>'tipo_comprobante',
         (p_factura->>'relacion')::public.relacion_factura,
         p_factura->>'rfc_emisor', p_factura->>'nombre_emisor',
         p_factura->>'rfc_receptor', p_factura->>'nombre_receptor',
         p_factura->>'uso_cfdi', p_factura->>'forma_pago', p_factura->>'metodo_pago',
         (p_factura->>'subtotal')::numeric, (p_factura->>'total')::numeric, p_factura->>'moneda',
         case when v_motivo is not null then 'excluido'
              when a.tipo <> 'xml' and p_factura->>'estado_revision' = 'por_confirmar' then 'por_confirmar'
              else 'por_revisar' end::public.estado_revision,
         v_motivo,
         (p_factura->>'emitido_en')::timestamptz, (p_factura->>'timbrado_en')::timestamptz,
         case when a.tipo = 'xml' then 'xml' else 'pdf' end
  from public.archivo a
  where a.id = p_archivo
  returning id into v_factura;

  for c in select * from jsonb_array_elements(p_conceptos) loop
    insert into public.concepto (factura_id, clave_prod_serv, descripcion, cantidad, unidad, importe, objeto_impuesto)
    values (v_factura, c->>'clave_prod_serv', c->>'descripcion', (c->>'cantidad')::numeric,
            c->>'unidad', (c->>'importe')::numeric, c->>'objeto_impuesto')
    returning id into v_concepto;

    for i in select * from jsonb_array_elements(coalesce(c->'impuestos', '[]'::jsonb)) loop
      insert into public.impuesto (concepto_id, tipo, impuesto, tasa, importe)
      values (v_concepto, (i->>'tipo')::public.tipo_impuesto, i->>'impuesto',
              (i->>'tasa')::numeric, (i->>'importe')::numeric);
    end loop;
  end loop;

  update public.archivo
  set estado = case when v_motivo is null then 'por_revisar' else 'error' end::public.estado_archivo,
      motivo_error = v_motivo
  where id = p_archivo;

  return v_factura;
end $$;

revoke execute on function public.guardar_factura(uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.guardar_factura(uuid, jsonb, jsonb) to service_role;

commit;

-- Comprobación (opcional, solo lectura):
-- Lecturas por origen y cuántas quedaron sin factura:
--   select origen, count(*) as lecturas, count(aviso) as sin_factura, count(por_confirmar) as por_confirmar
--   from public.lectura_documento group by origen;
