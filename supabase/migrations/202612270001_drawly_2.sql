-- Incremental: documento ao lado do quadro, Kanban, comentários, histórico, busca, pedidos à IA e GitHub.
-- Compatível com o frontend anterior: nenhuma coluna ou função existente muda de forma.
begin;

create function public.drawly_normalizar(p text) returns text
language sql immutable parallel safe set search_path='' as $$
  select translate(lower(coalesce(p,'')),'áàâãäéèêëíìîïóòôõöúùûüçñ','aaaaaeeeeiiiiooooouuuucn')
$$;
create function public.drawly_texto_da_cena(p jsonb) returns text
language sql immutable parallel safe set search_path='' as $$
  select left(coalesce(string_agg(coalesce(e->>'originalText',e->>'text'),E'\n' order by n),''),200000)
  from jsonb_array_elements(case when jsonb_typeof(p->'elements')='array' then p->'elements' else '[]'::jsonb end) with ordinality x(e,n)
  where e->>'type'='text' and coalesce(e->>'isDeleted','false')<>'true'
$$;

alter table public.quadros add column texto text not null default '';
alter table public.quadros add column editado_por uuid references public.perfis(id) on delete set null;
comment on column public.quadros.texto is 'Textos visíveis da cena, extraídos pelo banco a cada gravação; usados somente na busca.';
comment on column public.quadros.editado_por is 'Perfil que gravou o conteúdo atual; identifica o autor no histórico.';

-- ---------- Documento
create table public.documentos (
  quadro_id uuid primary key references public.quadros(id) on delete cascade,
  estado text not null check(octet_length(estado)<=8388608),
  blocos jsonb not null default '[]'::jsonb check(jsonb_typeof(blocos)='array' and octet_length(blocos::text)<=5242880),
  texto text not null default '',
  resumo text generated always as (left(texto,400)) stored,
  principal boolean not null default false,
  revisao bigint not null default 1 check(revisao>0),
  editado_por uuid references public.perfis(id) on delete set null,
  atualizado_em timestamptz not null default now()
);
comment on table public.documentos is 'Documento que acompanha o quadro; no máximo um por quadro, com as mesmas permissões.';
comment on column public.documentos.quadro_id is 'Quadro do documento; PK e FK para quadros.id.';
comment on column public.documentos.estado is 'Estado Yjs em base64: permite juntar edições simultâneas sem conflito.';
comment on column public.documentos.blocos is 'Mesmo conteúdo em blocos legíveis, para histórico, IA e exportação.';
comment on column public.documentos.texto is 'Texto puro para a busca.';
comment on column public.documentos.resumo is 'Começo do texto, para a prévia na lista.';
comment on column public.documentos.principal is 'Verdadeiro quando a pessoa criou um documento, e não um quadro; define como ele abre e aparece na lista.';
comment on column public.documentos.revisao is 'Cresce a cada gravação; a gravação exige a revisão esperada.';
comment on column public.documentos.editado_por is 'Quem gravou por último; FK para perfis.id.';
comment on column public.documentos.atualizado_em is 'Data/hora UTC da última gravação.';

-- ---------- Histórico
create table public.versoes_quadro (
  id uuid primary key default gen_random_uuid(),
  quadro_id uuid not null references public.quadros(id) on delete cascade,
  nome varchar(100) check(nome=btrim(nome) and char_length(nome) between 1 and 100),
  conteudo jsonb not null,
  blocos jsonb,
  autor_id uuid references public.perfis(id) on delete set null,
  criado_em timestamptz not null default now(),
  registrado_em timestamptz not null default now()
);
create index versoes_quadro_idx on public.versoes_quadro(quadro_id,criado_em desc);
comment on table public.versoes_quadro is 'Versões anteriores do quadro e do documento: automáticas a cada sessão de edição, ou com nome.';
comment on column public.versoes_quadro.id is 'Identificador da versão; PK.';
comment on column public.versoes_quadro.quadro_id is 'Quadro da versão; FK para quadros.id.';
comment on column public.versoes_quadro.nome is 'Nome dado por alguém; NULL nas automáticas. Versão com nome não é descartada.';
comment on column public.versoes_quadro.conteudo is 'Cena completa naquele momento.';
comment on column public.versoes_quadro.blocos is 'Documento naquele momento; NULL se não havia documento.';
comment on column public.versoes_quadro.autor_id is 'Quem havia gravado aquele conteúdo; FK para perfis.id.';
comment on column public.versoes_quadro.criado_em is 'Data/hora UTC em que aquele conteúdo foi gravado.';
comment on column public.versoes_quadro.registrado_em is 'Data/hora UTC em que a versão entrou no histórico; espaça as automáticas.';

create function public.drawly_guardar_versao(p_quadro uuid,p_conteudo jsonb,p_blocos jsonb,p_autor uuid,p_quando timestamptz,p_nome text default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare v uuid;
begin
  insert into public.versoes_quadro(quadro_id,conteudo,blocos,autor_id,criado_em,nome)
    values(p_quadro,p_conteudo,p_blocos,p_autor,p_quando,btrim(p_nome)) returning id into v;
  -- Automáticas: as 40 mais recentes, até 20 MiB por quadro.
  delete from public.versoes_quadro where id in(
    select id from (select id,row_number() over w n,sum(octet_length(conteudo::text)+coalesce(octet_length(blocos::text),0)) over w total
      from public.versoes_quadro where quadro_id=p_quadro and nome is null window w as(order by criado_em desc,id)) x
    where n>40 or (total>20971520 and n>1));
  return v;
end;
$$;

create function public.drawly_quadro_conteudo() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and new.conteudo is not distinct from old.conteudo then return new; end if;
  new.texto:=public.drawly_texto_da_cena(new.conteudo);
  new.editado_por:=coalesce(auth.uid(),new.editado_por);
  -- Um ponto automático a cada dez minutos de edição, com o conteúdo de antes da mudança.
  if tg_op='UPDATE' and jsonb_array_length(old.conteudo->'elements')>0 and coalesce(
    (select max(registrado_em) from public.versoes_quadro where quadro_id=old.id and nome is null),old.criado_em)<now()-interval '10 minutes'
    and not exists(select 1 from public.versoes_quadro where quadro_id=old.id and criado_em=old.atualizado_em) then
    perform public.drawly_guardar_versao(old.id,old.conteudo,(select blocos from public.documentos where quadro_id=old.id),
      coalesce(old.editado_por,old.proprietario_id),old.atualizado_em);
  end if;
  return new;
end;
$$;
create trigger quadros_conteudo before insert or update of conteudo on public.quadros
  for each row execute function public.drawly_quadro_conteudo();

-- Textos dos quadros que já existem, sem mudar datas nem avisar ninguém.
alter table public.quadros disable trigger user;
update public.quadros set texto=public.drawly_texto_da_cena(conteudo);
alter table public.quadros enable trigger user;

-- Sem nome, guarda um ponto automático: usado logo antes de restaurar.
create function public.drawly_versao_nomear(p_quadro uuid,p_nome text default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare q public.quadros;
begin
  if public.drawly_permissao(p_quadro) is null or public.drawly_permissao(p_quadro)='visualizador' then raise exception 'Edição não permitida' using errcode='42501'; end if;
  select * into q from public.quadros where id=p_quadro for update;
  if p_nome is null then
    return public.drawly_guardar_versao(q.id,q.conteudo,(select blocos from public.documentos where quadro_id=q.id),coalesce(q.editado_por,q.proprietario_id),q.atualizado_em); end if;
  if (select count(*) from public.versoes_quadro where quadro_id=p_quadro and nome is not null)>=30 then
    raise exception 'Cada quadro guarda até 30 versões com nome. Apague uma antiga.' using errcode='22023'; end if;
  if btrim(p_nome)='' then raise exception 'Dê um nome à versão.' using errcode='22023'; end if;
  return public.drawly_guardar_versao(q.id,q.conteudo,(select blocos from public.documentos where quadro_id=q.id),auth.uid(),now(),p_nome);
end;
$$;
create function public.drawly_versao_excluir(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  delete from public.versoes_quadro v where v.id=p_id and v.nome is not null
    and (v.autor_id=auth.uid() or public.drawly_permissao(v.quadro_id)='proprietario') and public.drawly_permissao(v.quadro_id) is not null;
  if not found then raise exception 'Versão não acessível' using errcode='42501'; end if;
end;
$$;
create function public.drawly_versoes(p_quadro uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'nome',v.nome,'criado_em',v.criado_em,'autor_id',v.autor_id,'autor',p.nome_exibicao)
    order by v.criado_em desc),'[]'::jsonb)
  from public.versoes_quadro v left join public.perfis p on p.id=v.autor_id
  where v.quadro_id=p_quadro and public.drawly_permissao(p_quadro) is not null
$$;

create function public.drawly_avisar_quadro(p_quadro uuid,p_evento text,p_dados jsonb default '{}'::jsonb) returns void
language sql security definer set search_path='' as $$
  select realtime.send(p_dados,p_evento,'drawly:'||q.id::text||':'||q.canal_versao::text,true)
  from public.quadros q where q.id=p_quadro and q.colaborativo
$$;

create function public.drawly_documento_salvar(p_quadro uuid,p_revisao bigint,p_estado text,p_blocos jsonb,p_texto text,p_principal boolean default false) returns bigint
language plpgsql security definer set search_path='' as $$
declare q public.quadros; d public.documentos;
begin
  select * into q from public.quadros where id=p_quadro and estado='ativo' for update;
  if not found or coalesce(public.drawly_permissao(p_quadro),'visualizador')='visualizador' then raise exception 'Edição não permitida' using errcode='42501'; end if;
  select * into d from public.documentos where quadro_id=p_quadro;
  if coalesce(d.revisao,0) is distinct from p_revisao then raise exception 'Conflito de revisão do documento' using errcode='40001'; end if;
  if d.quadro_id is not null and d.blocos is distinct from p_blocos and d.texto<>'' and coalesce(
    (select max(registrado_em) from public.versoes_quadro where quadro_id=p_quadro and nome is null),q.criado_em)<now()-interval '10 minutes' then
    perform public.drawly_guardar_versao(p_quadro,q.conteudo,d.blocos,coalesce(d.editado_por,q.proprietario_id),d.atualizado_em);
  end if;
  insert into public.documentos(quadro_id,estado,blocos,texto,principal,editado_por) values(p_quadro,p_estado,p_blocos,left(p_texto,200000),p_principal,auth.uid())
    on conflict(quadro_id) do update set estado=excluded.estado,blocos=excluded.blocos,texto=excluded.texto,
      editado_por=excluded.editado_por,revisao=public.documentos.revisao+1,atualizado_em=now() returning * into d;
  update public.quadros set editado_por=auth.uid() where id=p_quadro;
  perform public.drawly_avisar_quadro(p_quadro,'documento',jsonb_build_object('revisao',d.revisao));
  return d.revisao;
end;
$$;

-- ---------- Kanban
create table public.kanbans (
  id uuid primary key default gen_random_uuid(),
  proprietario_id uuid not null references public.perfis(id) on delete restrict,
  quadro_id uuid references public.quadros(id) on delete set null,
  pasta_id uuid references public.pastas(id) on delete set null,
  titulo varchar(200) not null check(titulo=btrim(titulo) and char_length(titulo) between 1 and 200),
  conteudo jsonb not null check(coalesce(jsonb_typeof(conteudo->'colunas'),'')='array' and octet_length(conteudo::text)<=1048576),
  texto text not null default '',
  revisao bigint not null default 1 check(revisao>0),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index kanbans_proprietario_idx on public.kanbans(proprietario_id);
create index kanbans_quadro_idx on public.kanbans(quadro_id);
create index kanbans_pasta_idx on public.kanbans(pasta_id);
comment on table public.kanbans is 'Kanban único, mostrado na seção Kanban e dentro dos quadros que o referenciam.';
comment on column public.kanbans.id is 'Identificador do Kanban; PK, guardado no elemento do quadro.';
comment on column public.kanbans.proprietario_id is 'Quem criou; FK para perfis.id.';
comment on column public.kanbans.quadro_id is 'Quadro em que nasceu; quem acessa o quadro acessa o Kanban. FK para quadros.id.';
comment on column public.kanbans.pasta_id is 'Space ou pasta, quando criado na seção; FK para pastas.id.';
comment on column public.kanbans.titulo is 'Nome de 1 a 200 caracteres.';
comment on column public.kanbans.conteudo is 'Colunas e cartões, na ordem em que aparecem.';
comment on column public.kanbans.texto is 'Textos dos cartões para a busca.';
comment on column public.kanbans.revisao is 'Cresce a cada gravação; a gravação exige a revisão esperada.';
comment on column public.kanbans.criado_em is 'Data/hora UTC de criação.';
comment on column public.kanbans.atualizado_em is 'Data/hora UTC da última gravação.';

create function public.drawly_kanban_permissao(p_id uuid) returns text
language sql stable security definer set search_path='' as $$
  select case when k.proprietario_id=auth.uid() then 'proprietario'
    when k.pasta_id is not null and public.drawly_pasta_permitida(k.pasta_id) then 'editor'
    when k.quadro_id is not null then case public.drawly_permissao(k.quadro_id) when 'proprietario' then 'editor' else public.drawly_permissao(k.quadro_id) end end
  from public.kanbans k where k.id=p_id
$$;
create function public.drawly_kanban_texto() returns trigger
language plpgsql set search_path='' as $$
begin
  new.texto:=(select left(coalesce(string_agg(concat_ws(E'\n',c->>'titulo',c->>'descricao'),E'\n'),''),200000)
    from jsonb_array_elements(new.conteudo->'colunas') k, jsonb_array_elements(coalesce(k->'cartoes','[]'::jsonb)) c);
  return new;
end;
$$;
create trigger kanbans_texto before insert or update of conteudo on public.kanbans for each row execute function public.drawly_kanban_texto();

create function public.drawly_avisar_kanban(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare k public.kanbans;
begin
  select * into k from public.kanbans where id=p_id;
  perform realtime.send(jsonb_build_object('revisao',k.revisao),'mudou','drawly-kanban:'||p_id::text,true);
end;
$$;
create function public.drawly_kanban_criar(p_id uuid,p_titulo text,p_conteudo jsonb,p_quadro uuid default null,p_pasta uuid default null) returns public.kanbans
language plpgsql security definer set search_path='' as $$
declare k public.kanbans;
begin
  if auth.uid() is null then raise exception 'Autenticação necessária' using errcode='42501'; end if;
  if p_quadro is not null and coalesce(public.drawly_permissao(p_quadro),'visualizador')='visualizador' then raise exception 'Edição não permitida' using errcode='42501'; end if;
  if p_pasta is not null and not public.drawly_pasta_permitida(p_pasta) then raise exception 'Pasta não acessível' using errcode='42501'; end if;
  insert into public.kanbans(id,proprietario_id,quadro_id,pasta_id,titulo,conteudo)
    values(p_id,auth.uid(),p_quadro,p_pasta,btrim(p_titulo),p_conteudo) on conflict(id) do nothing;
  select * into k from public.kanbans where id=p_id and proprietario_id=auth.uid();
  if not found then raise exception 'Kanban não acessível' using errcode='42501'; end if;
  return k;
end;
$$;
create function public.drawly_kanban_salvar(p_id uuid,p_revisao bigint,p_titulo text,p_conteudo jsonb) returns public.kanbans
language plpgsql security definer set search_path='' as $$
declare k public.kanbans;
begin
  select * into k from public.kanbans where id=p_id for update;
  if not found or coalesce(public.drawly_kanban_permissao(p_id),'visualizador')='visualizador' then raise exception 'Kanban não acessível' using errcode='42501'; end if;
  if k.revisao is distinct from p_revisao then raise exception 'Conflito de revisão do Kanban' using errcode='40001'; end if;
  if (select count(*) from jsonb_array_elements(p_conteudo->'colunas') c,jsonb_array_elements(c->'cartoes'))>2000 then
    raise exception 'Cada Kanban guarda até 2000 cartões.' using errcode='22023'; end if;
  update public.kanbans set titulo=btrim(p_titulo),conteudo=p_conteudo,revisao=revisao+1,atualizado_em=now() where id=p_id returning * into k;
  perform public.drawly_avisar_kanban(p_id);
  return k;
end;
$$;
-- Ao entrar num quadro ou Space, o Kanban passa a ser de quem está lá.
create function public.drawly_kanban_levar(p_id uuid,p_quadro uuid,p_pasta uuid default null) returns void
language plpgsql security definer set search_path='' as $$
begin
  if p_quadro is not null and coalesce(public.drawly_permissao(p_quadro),'visualizador')='visualizador' then raise exception 'Edição não permitida' using errcode='42501'; end if;
  if p_pasta is not null and not public.drawly_pasta_permitida(p_pasta) then raise exception 'Pasta não acessível' using errcode='42501'; end if;
  update public.kanbans set quadro_id=p_quadro,pasta_id=p_pasta where id=p_id and proprietario_id=auth.uid();
  if not found then raise exception 'Somente quem criou o Kanban pode mudar o lugar dele' using errcode='42501'; end if;
end;
$$;
create function public.drawly_kanban_excluir(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  delete from public.kanbans where id=p_id and proprietario_id=auth.uid();
  if not found then raise exception 'Somente quem criou o Kanban pode excluir' using errcode='42501'; end if;
  perform realtime.send('{}'::jsonb,'mudou','drawly-kanban:'||p_id::text,true);
end;
$$;

-- ---------- Comentários
create table public.comentarios (
  id uuid primary key default gen_random_uuid(),
  quadro_id uuid not null references public.quadros(id) on delete cascade,
  pai_id uuid references public.comentarios(id) on delete cascade,
  autor_id uuid not null references public.perfis(id) on delete cascade,
  texto text not null check(texto=btrim(texto) and char_length(texto) between 1 and 4000),
  ancora jsonb check(ancora is null or (jsonb_typeof(ancora)='object' and octet_length(ancora::text)<=2000)),
  criado_em timestamptz not null default now(),
  editado_em timestamptz,
  resolvido_em timestamptz,
  resolvido_por uuid references public.perfis(id) on delete set null
);
create index comentarios_quadro_idx on public.comentarios(quadro_id,criado_em);
create index comentarios_pai_idx on public.comentarios(pai_id);
create index comentarios_autor_idx on public.comentarios(autor_id);
comment on table public.comentarios is 'Comentário preso ao quadro ou ao documento; respostas apontam para o primeiro da conversa.';
comment on column public.comentarios.id is 'Identificador; PK.';
comment on column public.comentarios.quadro_id is 'Quadro comentado; FK para quadros.id.';
comment on column public.comentarios.pai_id is 'Primeiro comentário da conversa; NULL quando é o primeiro. FK para comentarios.id.';
comment on column public.comentarios.autor_id is 'Quem escreveu; FK para perfis.id.';
comment on column public.comentarios.texto is 'Texto de 1 a 4000 caracteres.';
comment on column public.comentarios.ancora is 'Onde está preso: posição e elemento no quadro, ou bloco no documento.';
comment on column public.comentarios.criado_em is 'Data/hora UTC de criação.';
comment on column public.comentarios.editado_em is 'Data/hora UTC da última edição do texto.';
comment on column public.comentarios.resolvido_em is 'Data/hora UTC em que a conversa foi resolvida; NULL se aberta.';
comment on column public.comentarios.resolvido_por is 'Quem resolveu; FK para perfis.id.';
create table public.mencoes (
  comentario_id uuid not null references public.comentarios(id) on delete cascade,
  perfil_id uuid not null references public.perfis(id) on delete cascade,
  lida_em timestamptz,
  primary key(comentario_id,perfil_id)
);
create index mencoes_perfil_idx on public.mencoes(perfil_id,lida_em);
comment on table public.mencoes is 'Quem deve ser avisado de um comentário: pessoas citadas com @ e participantes da conversa.';
comment on column public.mencoes.comentario_id is 'Comentário; PK composta e FK para comentarios.id.';
comment on column public.mencoes.perfil_id is 'Pessoa avisada; PK composta e FK para perfis.id.';
comment on column public.mencoes.lida_em is 'Data/hora UTC da leitura; NULL enquanto é novidade.';

create function public.drawly_pessoa_no_quadro(p_quadro uuid,p_perfil uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.quadros q where q.id=p_quadro and (q.proprietario_id=p_perfil
    or exists(select 1 from public.participantes_quadro where quadro_id=q.id and perfil_id=p_perfil)
    or exists(select 1 from public.pastas where id=q.pasta_id and proprietario_id=p_perfil)
    or exists(select 1 from public.participantes_pasta where pasta_id=q.pasta_id and perfil_id=p_perfil)))
$$;
create function public.drawly_comentar(p_id uuid,p_quadro uuid,p_texto text,p_pai uuid default null,p_ancora jsonb default null,p_mencoes uuid[] default '{}') returns uuid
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
    select p_id,x.id from (select unnest(p_mencoes[1:20]) id union select autor_id from public.comentarios where p_pai is not null and (id=p_pai or pai_id=p_pai)) x
    where x.id is not null and x.id<>auth.uid() and public.drawly_pessoa_no_quadro(p_quadro,x.id);
  perform realtime.send('{}'::jsonb,'comentarios','drawly-perfil:'||m.perfil_id::text,true) from public.mencoes m where m.comentario_id=p_id;
  perform public.drawly_avisar_quadro(p_quadro,'comentarios');
  return p_id;
end;
$$;
create function public.drawly_comentario_editar(p_id uuid,p_texto text) returns void
language plpgsql security definer set search_path='' as $$
declare v uuid;
begin
  update public.comentarios set texto=btrim(p_texto),editado_em=now() where id=p_id and autor_id=auth.uid()
    and public.drawly_permissao(quadro_id) is not null returning quadro_id into v;
  if not found then raise exception 'Só quem escreveu pode editar' using errcode='42501'; end if;
  perform public.drawly_avisar_quadro(v,'comentarios');
end;
$$;
create function public.drawly_comentario_resolver(p_id uuid,p_resolvido boolean) returns void
language plpgsql security definer set search_path='' as $$
declare v uuid;
begin
  update public.comentarios set resolvido_em=case when p_resolvido then now() end,resolvido_por=case when p_resolvido then auth.uid() end
    where id=p_id and pai_id is null and public.drawly_permissao(quadro_id) is not null returning quadro_id into v;
  if not found then raise exception 'Conversa não acessível' using errcode='42501'; end if;
  perform public.drawly_avisar_quadro(v,'comentarios');
end;
$$;
create function public.drawly_comentario_excluir(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare v uuid;
begin
  delete from public.comentarios where id=p_id and public.drawly_permissao(quadro_id) is not null
    and (autor_id=auth.uid() or public.drawly_permissao(quadro_id)='proprietario') returning quadro_id into v;
  if not found then raise exception 'Comentário não acessível' using errcode='42501'; end if;
  perform public.drawly_avisar_quadro(v,'comentarios');
end;
$$;
create function public.drawly_comentarios(p_quadro uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'pai_id',c.pai_id,'autor_id',c.autor_id,'autor',p.nome_exibicao,'texto',c.texto,'ancora',c.ancora,
    'criado_em',c.criado_em,'editado_em',c.editado_em,'resolvido_em',c.resolvido_em,
    'novo',exists(select 1 from public.mencoes m where m.comentario_id=c.id and m.perfil_id=auth.uid() and m.lida_em is null),
    'para_mim',exists(select 1 from public.mencoes m where m.comentario_id=c.id and m.perfil_id=auth.uid())) order by c.criado_em,c.id),'[]'::jsonb)
  from public.comentarios c join public.perfis p on p.id=c.autor_id
  where c.quadro_id=p_quadro and public.drawly_permissao(p_quadro) is not null
$$;
create function public.drawly_meus_comentarios() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(x.j order by x.quando desc),'[]'::jsonb) from (
    select c.criado_em quando,jsonb_build_object('id',c.id,'conversa',coalesce(c.pai_id,c.id),'quadro_id',c.quadro_id,'quadro',q.titulo,'autor_id',c.autor_id,
      'autor',p.nome_exibicao,'texto',c.texto,'criado_em',c.criado_em,'novo',m.lida_em is null,'resolvido',r.resolvido_em is not null) j
    from public.mencoes m join public.comentarios c on c.id=m.comentario_id join public.comentarios r on r.id=coalesce(c.pai_id,c.id)
      join public.quadros q on q.id=c.quadro_id join public.perfis p on p.id=c.autor_id
    where m.perfil_id=auth.uid() and public.drawly_permissao(c.quadro_id) is not null order by c.criado_em desc limit 100) x
$$;
create function public.drawly_mencoes_ler(p_conversa uuid) returns void
language sql security definer set search_path='' as $$
  update public.mencoes set lida_em=now() where perfil_id=auth.uid() and lida_em is null
    and comentario_id in(select id from public.comentarios where id=p_conversa or pai_id=p_conversa)
$$;
create function public.drawly_contagem_comentarios() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_object_agg(quadro_id,n),'{}'::jsonb) from (
    select c.quadro_id,count(*) n from public.comentarios c where c.pai_id is null and c.resolvido_em is null
      and public.drawly_permissao(c.quadro_id) is not null group by c.quadro_id) x
$$;

-- ---------- Sua IA: pedidos feitos no site e atendidos pelo programa no computador da própria pessoa
create table public.pedidos_ia (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfis(id) on delete cascade,
  quadro_id uuid not null references public.quadros(id) on delete cascade,
  texto text not null check(char_length(texto) between 1 and 8000),
  contexto jsonb not null default '{}'::jsonb check(jsonb_typeof(contexto)='object' and octet_length(contexto::text)<=2097152),
  agente text not null check(agente in('claude','codex','chave')),
  situacao text not null default 'fila' check(situacao in('fila','fazendo','proposta','feito','erro','cancelado')),
  passos jsonb not null default '[]'::jsonb check(jsonb_typeof(passos)='array' and octet_length(passos::text)<=100000),
  resposta text not null default '' check(char_length(resposta)<=20000),
  proposta jsonb check(proposta is null or octet_length(proposta::text)<=5242880),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index pedidos_ia_fila_idx on public.pedidos_ia(perfil_id,situacao,criado_em);
create index pedidos_ia_quadro_idx on public.pedidos_ia(quadro_id,criado_em);
comment on table public.pedidos_ia is 'Pedidos de uma pessoa para a própria IA; ninguém mais lê, nem quem divide o quadro.';
comment on column public.pedidos_ia.id is 'Identificador do pedido; PK.';
comment on column public.pedidos_ia.perfil_id is 'Dono do pedido e do computador que atende; FK para perfis.id.';
comment on column public.pedidos_ia.quadro_id is 'Quadro do pedido; FK para quadros.id.';
comment on column public.pedidos_ia.texto is 'O que a pessoa pediu, de 1 a 8000 caracteres.';
comment on column public.pedidos_ia.contexto is 'Peças selecionadas, conversa recente e, só enquanto o pedido anda, a foto do papel e o endereço do aviso no celular.';
comment on column public.pedidos_ia.agente is 'Quem atende: claude (Claude Code) ou codex, no computador da pessoa, ou chave (API chamada pelo próprio navegador).';
comment on column public.pedidos_ia.situacao is 'fila, fazendo, proposta (aguarda decisão), feito, erro ou cancelado.';
comment on column public.pedidos_ia.passos is 'O que a IA fez, em frases curtas.';
comment on column public.pedidos_ia.resposta is 'Resposta final em texto.';
comment on column public.pedidos_ia.proposta is 'Elementos novos, mudados e apagados, ainda fora do quadro.';
comment on column public.pedidos_ia.criado_em is 'Data/hora UTC do pedido.';
comment on column public.pedidos_ia.atualizado_em is 'Data/hora UTC da última mudança.';

create function public.drawly_ia_avisar(p_id uuid) returns void
language sql security definer set search_path='' as $$
  select realtime.send(jsonb_build_object('id',id,'quadro',quadro_id,'situacao',situacao),'pedido','drawly-ia:'||perfil_id::text,true) from public.pedidos_ia where id=p_id
$$;
create function public.drawly_ia_pedir(p_id uuid,p_quadro uuid,p_texto text,p_agente text,p_contexto jsonb default '{}'::jsonb) returns public.pedidos_ia
language plpgsql security definer set search_path='' as $$
declare v public.pedidos_ia;
begin
  if coalesce(public.drawly_permissao(p_quadro),'visualizador')='visualizador' then raise exception 'Edição não permitida' using errcode='42501'; end if;
  if (select count(*) from public.pedidos_ia where perfil_id=auth.uid() and situacao in('fila','fazendo'))>=20 then
    raise exception 'Há 20 pedidos esperando. Cancele algum antes.' using errcode='22023'; end if;
  insert into public.pedidos_ia(id,perfil_id,quadro_id,texto,agente,contexto) values(p_id,auth.uid(),p_quadro,btrim(p_texto),p_agente,p_contexto)
    -- Pedir de novo com o mesmo id só completa o contexto, como o endereço do aviso.
    on conflict(id) do update set contexto=pedidos_ia.contexto||excluded.contexto where pedidos_ia.perfil_id=excluded.perfil_id and pedidos_ia.situacao in('fila','fazendo');
  select * into v from public.pedidos_ia where id=p_id and perfil_id=auth.uid();
  if not found then raise exception 'Pedido não acessível' using errcode='42501'; end if;
  delete from public.pedidos_ia where id in(select id from public.pedidos_ia where perfil_id=auth.uid() and situacao in('feito','erro','cancelado') order by criado_em desc offset 300);
  perform public.drawly_ia_avisar(p_id);
  return v;
end;
$$;
-- Um pedido por vez, mesmo com dois computadores ligados. Pedido parado há 15 minutos volta para a fila.
create function public.drawly_ia_pegar(p_agentes text[]) returns setof public.pedidos_ia
language plpgsql security definer set search_path='' as $$
declare v public.pedidos_ia;
begin
  update public.pedidos_ia set situacao='fazendo',atualizado_em=now(),passos='[]'::jsonb where id=(
    select id from public.pedidos_ia where perfil_id=auth.uid() and agente=any(p_agentes) and public.drawly_permissao(quadro_id) is not null
      and (situacao='fila' or (situacao='fazendo' and atualizado_em<now()-interval '15 minutes'))
    order by criado_em limit 1 for update skip locked) returning * into v;
  if not found then return; end if;
  perform public.drawly_ia_avisar(v.id);
  return next v;
end;
$$;
create function public.drawly_ia_atualizar(p_id uuid,p_situacao text,p_passos jsonb default null,p_resposta text default null,p_proposta jsonb default null) returns text
language plpgsql security definer set search_path='' as $$
declare v public.pedidos_ia;
begin
  select * into v from public.pedidos_ia where id=p_id and perfil_id=auth.uid() for update;
  if not found then raise exception 'Pedido não acessível' using errcode='42501'; end if;
  -- Cancelado continua cancelado: o computador descobre pela resposta e para.
  if v.situacao in('cancelado','feito','erro') then return v.situacao; end if;
  update public.pedidos_ia set situacao=p_situacao,passos=coalesce(p_passos,passos),resposta=coalesce(left(p_resposta,20000),resposta),
    proposta=case when p_situacao in('feito','erro','cancelado') then null else coalesce(p_proposta,proposta) end,
    contexto=case when p_situacao in('fila','fazendo') then contexto else contexto-'foto'-'aviso' end,atualizado_em=now() where id=p_id;
  perform public.drawly_ia_avisar(p_id);
  return p_situacao;
end;
$$;

-- ---------- GitHub
create table public.repositorios_quadro (
  quadro_id uuid primary key references public.quadros(id) on delete cascade,
  repositorio text not null check(repositorio ~ '^[A-Za-z0-9-]{1,39}/[A-Za-z0-9._-]{1,100}$'),
  ignorados jsonb not null default '[]'::jsonb check(jsonb_typeof(ignorados)='array' and octet_length(ignorados::text)<=20000),
  ligado_por uuid references public.perfis(id) on delete set null,
  ligado_em timestamptz not null default now()
);
comment on table public.repositorios_quadro is 'Repositório do GitHub comparado com o desenho. Nenhum token é guardado aqui.';
comment on column public.repositorios_quadro.quadro_id is 'Quadro ligado; PK e FK para quadros.id.';
comment on column public.repositorios_quadro.repositorio is 'dono/nome no GitHub.';
comment on column public.repositorios_quadro.ignorados is 'Avisos que alguém marcou como “Agora não”.';
comment on column public.repositorios_quadro.ligado_por is 'Quem ligou; FK para perfis.id.';
comment on column public.repositorios_quadro.ligado_em is 'Data/hora UTC da ligação.';
create function public.drawly_github_ligar(p_quadro uuid,p_repositorio text,p_ignorados jsonb default '[]'::jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
  if coalesce(public.drawly_permissao(p_quadro),'visualizador')='visualizador' then raise exception 'Edição não permitida' using errcode='42501'; end if;
  if p_repositorio is null then delete from public.repositorios_quadro where quadro_id=p_quadro;
  else insert into public.repositorios_quadro(quadro_id,repositorio,ignorados,ligado_por) values(p_quadro,p_repositorio,p_ignorados,auth.uid())
    on conflict(quadro_id) do update set repositorio=excluded.repositorio,ignorados=excluded.ignorados; end if;
end;
$$;

-- ---------- Busca: palavras em quadros, documentos, Kanbans e comentários que a pessoa já pode abrir
create function public.drawly_trecho(p_texto text,p_termo text) returns text
language sql immutable set search_path='' as $$
  select case when i=0 then left(regexp_replace(p_texto,'\s+',' ','g'),140)
    else case when i>50 then '…' else '' end||regexp_replace(substr(p_texto,greatest(1,i-50),160),'\s+',' ','g')||case when length(p_texto)>i+110 then '…' else '' end end
  from (select strpos(public.drawly_normalizar(p_texto),p_termo) i) x
$$;
create function public.drawly_buscar(p_termo text) returns jsonb
language sql stable security definer set search_path='' as $$
  with t as (select public.drawly_normalizar(btrim(left(p_termo,100))) termo),
  meus as materialized (select q.id,q.titulo,q.texto,q.atualizado_em from public.quadros q where public.drawly_permissao(q.id) is not null),
  achados as (
    select 'quadro' tipo,q.id quadro_id,q.id alvo,q.titulo,
      case when strpos(public.drawly_normalizar(q.texto),t.termo)>0 then public.drawly_trecho(q.texto,t.termo) else '' end trecho,
      (strpos(public.drawly_normalizar(q.titulo),t.termo)=0)::int ordem,q.atualizado_em quando
      from meus q,t where strpos(public.drawly_normalizar(q.titulo||E'\n'||q.texto),t.termo)>0
    union all select 'documento',q.id,q.id,q.titulo,public.drawly_trecho(d.texto,t.termo),1,d.atualizado_em
      from meus q join public.documentos d on d.quadro_id=q.id,t where strpos(public.drawly_normalizar(d.texto),t.termo)>0
    union all select 'kanban',k.quadro_id,k.id,k.titulo,case when strpos(public.drawly_normalizar(k.texto),t.termo)>0 then public.drawly_trecho(k.texto,t.termo) else '' end,
      (strpos(public.drawly_normalizar(k.titulo),t.termo)=0)::int,k.atualizado_em
      from public.kanbans k,t where public.drawly_kanban_permissao(k.id) is not null and strpos(public.drawly_normalizar(k.titulo||E'\n'||k.texto),t.termo)>0
    union all select 'comentario',q.id,coalesce(c.pai_id,c.id),q.titulo,p.nome_exibicao||': '||public.drawly_trecho(c.texto,t.termo),2,c.criado_em
      from meus q join public.comentarios c on c.quadro_id=q.id join public.perfis p on p.id=c.autor_id,t where strpos(public.drawly_normalizar(c.texto),t.termo)>0
  )
  select coalesce(jsonb_agg(to_jsonb(a) order by a.ordem,a.quando desc),'[]'::jsonb)
  from (select achados.* from achados,t where char_length(t.termo)>=2 order by ordem,quando desc limit 40) a
$$;

-- ---------- Acesso: leitura por RLS, escrita só pelas funções
alter table public.documentos enable row level security;
alter table public.versoes_quadro enable row level security;
alter table public.kanbans enable row level security;
alter table public.comentarios enable row level security;
alter table public.mencoes enable row level security;
alter table public.pedidos_ia enable row level security;
alter table public.repositorios_quadro enable row level security;
revoke all on public.documentos,public.versoes_quadro,public.kanbans,public.comentarios,public.mencoes,public.pedidos_ia,public.repositorios_quadro from anon,authenticated;
grant select on public.documentos,public.versoes_quadro,public.kanbans,public.pedidos_ia,public.repositorios_quadro to authenticated;
create policy documentos_ler on public.documentos for select to authenticated using(public.drawly_permissao(quadro_id) is not null);
create policy versoes_ler on public.versoes_quadro for select to authenticated using(public.drawly_permissao(quadro_id) is not null);
create policy kanbans_ler on public.kanbans for select to authenticated using(public.drawly_kanban_permissao(id) is not null);
create policy pedidos_ia_ler_proprios on public.pedidos_ia for select to authenticated using(perfil_id=(select auth.uid()));
create policy repositorios_ler on public.repositorios_quadro for select to authenticated using(public.drawly_permissao(quadro_id) is not null);

create or replace function public.drawly_canal_permitido(p_topico text,p_escrita boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
 select case
   when p_topico like 'drawly-perfil:%' then not p_escrita and p_topico='drawly-perfil:'||auth.uid()::text
   when p_topico like 'drawly-ia:%' then not p_escrita and p_topico='drawly-ia:'||auth.uid()::text
   when p_topico like 'drawly-kanban:%' then not p_escrita and exists(select 1 from public.kanbans k
     where p_topico='drawly-kanban:'||k.id::text and public.drawly_kanban_permissao(k.id) is not null)
   when p_topico like 'drawly-pasta:%' then not p_escrita and exists(select 1 from public.pastas f
     where p_topico='drawly-pasta:'||f.id::text||':'||f.canal_versao::text and public.drawly_pasta_permitida(f.id))
   else exists(select 1 from public.quadros q where q.colaborativo and q.estado='ativo'
     and p_topico='drawly:'||q.id::text||':'||q.canal_versao::text
     and case when p_escrita then public.drawly_permissao(q.id) in ('proprietario','editor') else public.drawly_permissao(q.id) is not null end)
 end
$$;

revoke all on function public.drawly_normalizar(text),public.drawly_texto_da_cena(jsonb),public.drawly_guardar_versao(uuid,jsonb,jsonb,uuid,timestamptz,text),
  public.drawly_quadro_conteudo(),public.drawly_versao_nomear(uuid,text),public.drawly_versao_excluir(uuid),public.drawly_versoes(uuid),
  public.drawly_avisar_quadro(uuid,text,jsonb),public.drawly_documento_salvar(uuid,bigint,text,jsonb,text,boolean),
  public.drawly_kanban_permissao(uuid),public.drawly_kanban_texto(),public.drawly_avisar_kanban(uuid),public.drawly_kanban_criar(uuid,text,jsonb,uuid,uuid),
  public.drawly_kanban_salvar(uuid,bigint,text,jsonb),public.drawly_kanban_levar(uuid,uuid,uuid),public.drawly_kanban_excluir(uuid),public.drawly_pessoa_no_quadro(uuid,uuid),
  public.drawly_comentar(uuid,uuid,text,uuid,jsonb,uuid[]),public.drawly_comentario_editar(uuid,text),public.drawly_comentario_resolver(uuid,boolean),
  public.drawly_comentario_excluir(uuid),public.drawly_comentarios(uuid),public.drawly_meus_comentarios(),public.drawly_mencoes_ler(uuid),public.drawly_contagem_comentarios(),
  public.drawly_ia_avisar(uuid),public.drawly_ia_pedir(uuid,uuid,text,text,jsonb),public.drawly_ia_pegar(text[]),public.drawly_ia_atualizar(uuid,text,jsonb,text,jsonb),
  public.drawly_github_ligar(uuid,text,jsonb),public.drawly_trecho(text,text),public.drawly_buscar(text) from public,anon,authenticated,service_role;
grant execute on function public.drawly_versao_nomear(uuid,text),public.drawly_versao_excluir(uuid),public.drawly_versoes(uuid),
  public.drawly_documento_salvar(uuid,bigint,text,jsonb,text,boolean),public.drawly_kanban_permissao(uuid),
  public.drawly_kanban_criar(uuid,text,jsonb,uuid,uuid),public.drawly_kanban_salvar(uuid,bigint,text,jsonb),public.drawly_kanban_levar(uuid,uuid,uuid),public.drawly_kanban_excluir(uuid),
  public.drawly_comentar(uuid,uuid,text,uuid,jsonb,uuid[]),public.drawly_comentario_editar(uuid,text),public.drawly_comentario_resolver(uuid,boolean),
  public.drawly_comentario_excluir(uuid),public.drawly_comentarios(uuid),public.drawly_meus_comentarios(),public.drawly_mencoes_ler(uuid),public.drawly_contagem_comentarios(),
  public.drawly_ia_pedir(uuid,uuid,text,text,jsonb),public.drawly_ia_pegar(text[]),public.drawly_ia_atualizar(uuid,text,jsonb,text,jsonb),
  public.drawly_github_ligar(uuid,text,jsonb),public.drawly_buscar(text) to authenticated;
commit;
