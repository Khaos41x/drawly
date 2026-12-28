-- Drawly 4: rosto de cada pessoa, página pública de um quadro e avisos de comentário mais justos.
begin;

-- ---------- Rosto: um dos desenhos da identidade; sem escolha, o site sorteia pelo id
alter table public.perfis add column rosto varchar(12) constraint perfis_rosto_check check(rosto ~ '^[a-z]{2,12}$');
comment on column public.perfis.rosto is 'Nome do desenho escolhido como rosto; nulo usa o rosto sorteado pelo id.';
create function public.drawly_mudar_rosto(p_rosto text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta' using errcode='42501'; end if;
  if p_rosto !~ '^[a-z]{2,12}$' then raise exception 'Rosto desconhecido' using errcode='22023'; end if;
  update public.perfis set rosto=p_rosto where id=auth.uid();
end;
$$;
create function public.drawly_rostos(p_ids uuid[]) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_object_agg(id,rosto),'{}'::jsonb) from public.perfis where id=any(p_ids[1:200]) and rosto is not null
$$;

-- ---------- Página pública: uma cópia que o dono publica; o quadro continua fechado
create table public.paginas_publicas (
  quadro_id uuid primary key references public.quadros(id) on delete cascade,
  codigo text not null unique check(codigo ~ '^[0-9a-f]{32}$'),
  mostra text not null check(mostra in('os_dois','documento','quadro')),
  conteudo jsonb not null check(jsonb_typeof(conteudo)='object' and octet_length(conteudo::text)<=12582912),
  criado_em timestamptz not null default now(),
  publicado_em timestamptz not null default now()
);
comment on table public.paginas_publicas is 'Cópia de um quadro que qualquer pessoa com o link pode ler; no máximo uma por quadro.';
comment on column public.paginas_publicas.quadro_id is 'Quadro publicado; PK e FK para quadros.id.';
comment on column public.paginas_publicas.codigo is 'Código aleatório de 128 bits do link; legível somente pelas funções, para o dono copiar de novo.';
comment on column public.paginas_publicas.mostra is 'O que a página mostra: os dois, só o documento ou só o quadro.';
comment on column public.paginas_publicas.conteudo is 'Cópia do momento da publicação, já com as imagens; mudanças posteriores não aparecem até publicar de novo.';
comment on column public.paginas_publicas.criado_em is 'Data/hora UTC em que o link foi criado.';
comment on column public.paginas_publicas.publicado_em is 'Data/hora UTC da última publicação.';
alter table public.paginas_publicas enable row level security;
revoke all on public.paginas_publicas from public,anon,authenticated;

create function public.drawly_pagina_publicar(p_quadro uuid,p_mostra text,p_conteudo jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v public.paginas_publicas;
begin
  if public.drawly_permissao(p_quadro) is distinct from 'proprietario' then raise exception 'Só o dono pode publicar este quadro' using errcode='42501'; end if;
  insert into public.paginas_publicas(quadro_id,codigo,mostra,conteudo) values(p_quadro,encode(extensions.gen_random_bytes(16),'hex'),p_mostra,p_conteudo)
    on conflict(quadro_id) do update set mostra=excluded.mostra,conteudo=excluded.conteudo,publicado_em=now() returning * into v;
  return jsonb_build_object('codigo',v.codigo,'mostra',v.mostra,'publicado_em',v.publicado_em);
end;
$$;
create function public.drawly_pagina_do_quadro(p_quadro uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('codigo',codigo,'mostra',mostra,'publicado_em',publicado_em) from public.paginas_publicas
  where quadro_id=p_quadro and public.drawly_permissao(p_quadro)='proprietario'
$$;
-- Apagar a linha desliga na hora; publicar de novo cria outro código.
create function public.drawly_pagina_desligar(p_quadro uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if public.drawly_permissao(p_quadro) is distinct from 'proprietario' then raise exception 'Só o dono pode desligar este link' using errcode='42501'; end if;
  delete from public.paginas_publicas where quadro_id=p_quadro;
end;
$$;
create function public.drawly_pagina_ler(p_codigo text) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('titulo',q.titulo,'autor',p.nome_exibicao,'autor_id',p.id,'rosto',p.rosto,'mostra',g.mostra,'conteudo',g.conteudo,'publicado_em',g.publicado_em)
  from public.paginas_publicas g join public.quadros q on q.id=g.quadro_id join public.perfis p on p.id=q.proprietario_id
  where g.codigo=p_codigo and q.estado='ativo'
$$;

-- ---------- Comentários: o dono sabe de toda conversa nova; quem só pode ver não encerra a conversa dos outros
create or replace function public.drawly_comentar(p_id uuid,p_quadro uuid,p_texto text,p_pai uuid default null,p_ancora jsonb default null,p_mencoes uuid[] default '{}') returns uuid
language plpgsql security definer set search_path='' as $$
declare v_pai public.comentarios;
begin
  if public.drawly_permissao(p_quadro) is null then raise exception 'Quadro não acessível' using errcode='42501'; end if;
  if exists(select 1 from public.comentarios where id=p_id and autor_id=auth.uid()) then return p_id; end if;
  if (select count(*) from public.comentarios where quadro_id=p_quadro)>=2000 then raise exception 'Este quadro chegou a 2000 comentários.' using errcode='22023'; end if;
  if p_pai is not null then
    select * into v_pai from public.comentarios where id=p_pai and quadro_id=p_quadro and pai_id is null for update;
    if not found then raise exception 'Conversa não encontrada' using errcode='22023'; end if;
  end if;
  insert into public.comentarios(id,quadro_id,pai_id,autor_id,texto,ancora) values(p_id,p_quadro,p_pai,auth.uid(),btrim(p_texto),case when p_pai is null then p_ancora end);
  insert into public.mencoes(comentario_id,perfil_id)
    select p_id,x.id from (select unnest(p_mencoes[1:20]) id
      union select autor_id from public.comentarios where p_pai is not null and (id=p_pai or pai_id=p_pai)
      union select proprietario_id from public.quadros where p_pai is null and p_ancora->'citacao' is null and id=p_quadro) x
    where x.id is not null and x.id<>auth.uid() and public.drawly_pessoa_no_quadro(p_quadro,x.id);
  perform realtime.send('{}'::jsonb,'comentarios','drawly-perfil:'||m.perfil_id::text,true) from public.mencoes m where m.comentario_id=p_id;
  perform public.drawly_avisar_quadro(p_quadro,'comentarios');
  return p_id;
end;
$$;
create or replace function public.drawly_comentario_resolver(p_id uuid,p_resolvido boolean) returns void
language plpgsql security definer set search_path='' as $$
declare v uuid;
begin
  update public.comentarios set resolvido_em=case when p_resolvido then now() end,resolvido_por=case when p_resolvido then auth.uid() end
    where id=p_id and pai_id is null and (public.drawly_permissao(quadro_id) in('proprietario','editor')
      or (autor_id=auth.uid() and public.drawly_permissao(quadro_id) is not null)) returning quadro_id into v;
  if not found then raise exception 'Só quem escreveu ou quem edita o quadro pode resolver' using errcode='42501'; end if;
  perform public.drawly_avisar_quadro(v,'comentarios');
end;
$$;
-- Um @ no documento avisa a pessoa, mas só vira conversa do quadro se alguém responder.
create or replace function public.drawly_contagem_comentarios() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_object_agg(quadro_id,n),'{}'::jsonb) from (
    select c.quadro_id,count(*) n from public.comentarios c where c.pai_id is null and c.resolvido_em is null
      and (c.ancora->'citacao' is null or exists(select 1 from public.comentarios r where r.pai_id=c.id))
      and public.drawly_permissao(c.quadro_id) is not null group by c.quadro_id) x
$$;

revoke all on function public.drawly_mudar_rosto(text),public.drawly_rostos(uuid[]),public.drawly_pagina_publicar(uuid,text,jsonb),public.drawly_pagina_do_quadro(uuid),
  public.drawly_pagina_desligar(uuid),public.drawly_pagina_ler(text) from public,anon,authenticated,service_role;
grant execute on function public.drawly_mudar_rosto(text),public.drawly_rostos(uuid[]),public.drawly_pagina_publicar(uuid,text,jsonb),public.drawly_pagina_do_quadro(uuid),
  public.drawly_pagina_desligar(uuid) to authenticated;
grant execute on function public.drawly_pagina_ler(text) to anon,authenticated;
commit;
