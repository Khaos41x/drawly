-- Consulta somente leitura para extrair o catálogo do Supabase efetivamente aplicado.
-- Execute como administrador no SQL Editor ou conexão PostgreSQL de desenvolvimento.
-- Salve o JSON retornado em docs/modelo/catalogo-remoto.json após conferir o ambiente.
select jsonb_pretty(jsonb_build_object(
  'source',jsonb_build_object('engine',version(),'environment','Supabase remoto dedicado: preencher project_ref no registro de execução','appliedAt',now()),
  'tables',(
    select jsonb_agg(jsonb_build_object(
      'schema','public','name',c.relname,'description',obj_description(c.oid),'rls',c.relrowsecurity,
      'columns',(select jsonb_agg(jsonb_build_object(
        'name',a.attname,'type',format_type(a.atttypid,a.atttypmod),'nullable',not a.attnotnull,
        'default',pg_get_expr(d.adbin,d.adrelid),'description',col_description(a.attrelid,a.attnum)) order by a.attnum)
        from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
        where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped),
      'constraints',(select jsonb_agg(jsonb_build_object(
        'name',co.conname,'type',co.contype,'definition',pg_get_constraintdef(co.oid),
        'columns',array(select a.attname from unnest(co.conkey) with ordinality k(attnum,ord)
          join pg_attribute a on a.attrelid=co.conrelid and a.attnum=k.attnum order by k.ord),
        'referencedSchema',fn.nspname,'referencedTable',fc.relname,
        'referencedColumns',array(select a.attname from unnest(co.confkey) with ordinality k(attnum,ord)
          join pg_attribute a on a.attrelid=co.confrelid and a.attnum=k.attnum order by k.ord)) order by co.conname)
        from pg_constraint co left join pg_class fc on fc.oid=co.confrelid
        left join pg_namespace fn on fn.oid=fc.relnamespace where co.conrelid=c.oid)
    ) order by c.relname)
    from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname in ('perfis','pastas','quadros','arquivos_quadro','participantes_quadro','convites_quadro') and c.relkind='r'
  ),
  'policies',(select jsonb_agg(to_jsonb(p) order by p.schemaname,p.tablename,p.policyname) from pg_policies p
    where p.schemaname='public' or p.policyname like 'cloud_%' or p.policyname like 'drawly_%'),
  'indexes',(select jsonb_agg(to_jsonb(i) order by i.tablename,i.indexname) from pg_indexes i where i.schemaname='public')
)) as catalogo;
