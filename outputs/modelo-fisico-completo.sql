-- Excalidraw Cloud: PostgreSQL + Supabase Auth/Storage. Execute em projeto dedicado.
-- O schema auth e o schema storage pertencem ao Supabase e não são recriados aqui.
begin;

create table public.perfis (
  id uuid primary key references auth.users(id) on delete restrict,
  nome_exibicao varchar(100) not null check (nome_exibicao = btrim(nome_exibicao) and char_length(nome_exibicao) between 1 and 100),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.pastas (
  id uuid primary key default gen_random_uuid(),
  proprietario_id uuid not null references public.perfis(id) on delete restrict,
  nome varchar(100) not null check (nome = btrim(nome) and char_length(nome) between 1 and 100),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint pastas_id_proprietario_unique unique (id, proprietario_id)
);
create unique index pastas_nome_proprietario_unique on public.pastas (proprietario_id, lower(btrim(nome)));

create table public.quadros (
  id uuid primary key default gen_random_uuid(),
  proprietario_id uuid not null references public.perfis(id) on delete restrict,
  pasta_id uuid,
  titulo varchar(200) not null check (titulo = btrim(titulo) and char_length(titulo) between 1 and 200),
  conteudo jsonb not null default '{"type":"excalidraw","version":2,"source":"excalidraw-cloud","elements":[],"appState":{}}'::jsonb,
  revisao bigint not null default 0 check (revisao >= 0),
  ultima_operacao_id uuid not null,
  estado text not null default 'ativo' check (estado in ('ativo', 'excluindo')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint quadros_pasta_mesmo_proprietario_fk foreign key (pasta_id, proprietario_id)
    references public.pastas(id, proprietario_id) match simple on delete restrict,
  constraint quadros_conteudo_formato_check check (
    jsonb_typeof(conteudo) = 'object'
    and conteudo ?& array['type','version','source','elements','appState']
    and jsonb_typeof(conteudo->'type') = 'string'
    and conteudo->>'type' = 'excalidraw'
    and jsonb_typeof(conteudo->'version') = 'number'
    and jsonb_typeof(conteudo->'source') = 'string'
    and jsonb_typeof(conteudo->'elements') = 'array'
    and jsonb_typeof(conteudo->'appState') = 'object'
    and not (conteudo ? 'files')
    and octet_length(conteudo::text) <= 5242880
  )
);
create index quadros_proprietario_atualizado_idx on public.quadros(proprietario_id, atualizado_em desc, id);
create index quadros_pasta_proprietario_idx on public.quadros(pasta_id, proprietario_id);

create table public.arquivos_quadro (
  quadro_id uuid not null references public.quadros(id) on delete cascade,
  file_id text not null check (char_length(file_id) between 1 and 128),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  mime_type text not null check (mime_type in ('image/png','image/jpeg','image/webp','image/gif','image/svg+xml','image/avif')),
  tamanho_bytes bigint not null check (tamanho_bytes between 1 and 10485760),
  criado_nativo bigint not null check (criado_nativo >= 0),
  criado_em timestamptz not null default now(),
  primary key(quadro_id, file_id)
);
create index arquivos_quadro_hash_idx on public.arquivos_quadro(quadro_id, sha256);

comment on table public.perfis is 'Perfil público mínimo vinculado à identidade gerenciada pelo Supabase Auth.';
comment on column public.perfis.id is 'Identificador do perfil, também FK para auth.users.id; credenciais permanecem no Auth.';
comment on column public.perfis.nome_exibicao is 'Nome de apresentação, sem espaços externos, entre 1 e 100 caracteres.';
comment on column public.perfis.criado_em is 'Data/hora UTC de criação, atribuída pelo banco.';
comment on column public.perfis.atualizado_em is 'Data/hora UTC da última alteração, atualizada por trigger.';
comment on table public.pastas is 'Organização opcional de quadros de um proprietário, sem subpastas.';
comment on column public.pastas.id is 'Identificador UUID da pasta.';
comment on column public.pastas.proprietario_id is 'Perfil proprietário imutável da pasta.';
comment on column public.pastas.nome is 'Nome de 1 a 100 caracteres, único por proprietário sem diferenciar maiúsculas.';
comment on column public.pastas.criado_em is 'Data/hora UTC de criação, atribuída pelo banco.';
comment on column public.pastas.atualizado_em is 'Data/hora UTC da última alteração, atualizada por trigger.';
comment on table public.quadros is 'Quadro privado com uma cena corrente nativa Excalidraw e revisão de concorrência.';
comment on column public.quadros.id is 'Identificador UUID do quadro; pode ser gerado pelo cliente para repetir criação.';
comment on column public.quadros.proprietario_id is 'Perfil proprietário imutável; participa da FK composta da pasta.';
comment on column public.quadros.pasta_id is 'Pasta opcional do mesmo proprietário; NULL representa a raiz.';
comment on column public.quadros.titulo is 'Título de 1 a 200 caracteres, sem espaços externos; pode repetir.';
comment on column public.quadros.conteudo is 'Envelope JSONB nativo sem files/dataURL; imagens ficam no Storage e em arquivos_quadro.';
comment on column public.quadros.revisao is 'Contador não negativo incrementado a cada mutação; impede sobrescrita por versão antiga.';
comment on column public.quadros.ultima_operacao_id is 'UUID da última operação confirmada, usado para reconhecer repetição imediata.';
comment on column public.quadros.estado is 'ativo permite edição; excluindo bloqueia escrita e permite remoção dos binários.';
comment on column public.quadros.criado_em is 'Data/hora UTC de criação, atribuída pelo banco.';
comment on column public.quadros.atualizado_em is 'Data/hora UTC da última alteração, atualizada por trigger.';
comment on table public.arquivos_quadro is 'Mapeamento imutável entre fileId nativo e objeto privado deduplicado por hash dentro do quadro.';
comment on column public.arquivos_quadro.quadro_id is 'Quadro a que pertence o arquivo; também determina proprietário e caminho Storage.';
comment on column public.arquivos_quadro.file_id is 'Identificador nativo referenciado pelos elementos de imagem; PK composta com quadro_id.';
comment on column public.arquivos_quadro.sha256 is 'SHA-256 hexadecimal dos bytes; objeto usa proprietário/quadro/hash como caminho.';
comment on column public.arquivos_quadro.mime_type is 'Tipo MIME de imagem aceito pelo produto e pelo bucket.';
comment on column public.arquivos_quadro.tamanho_bytes is 'Tamanho do arquivo em bytes, entre 1 byte e 10 MiB.';
comment on column public.arquivos_quadro.criado_nativo is 'Timestamp em milissegundos do BinaryFileData.created, preservado na exportação.';
comment on column public.arquivos_quadro.criado_em is 'Data/hora UTC do registro no banco.';

create function public.cloud_atualizar_data() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.atualizado_em := now();
  new.criado_em := old.criado_em;
  if tg_table_name in ('pastas','quadros') then
    if new.proprietario_id <> old.proprietario_id then
      raise exception 'Transferência de propriedade não permitida' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
create trigger perfis_atualizar_data before update on public.perfis for each row execute function public.cloud_atualizar_data();
create trigger pastas_atualizar_data before update on public.pastas for each row execute function public.cloud_atualizar_data();
create trigger quadros_atualizar_data before update on public.quadros for each row execute function public.cloud_atualizar_data();

create function public.cloud_criar_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfis(id, nome_exibicao)
  values(new.id, left(coalesce(nullif(btrim(new.raw_user_meta_data->>'full_name'),''),
    nullif(btrim(new.raw_user_meta_data->>'name'),''), nullif(btrim(new.raw_user_meta_data->>'user_name'),''),
    'Usuário ' || left(new.id::text,8)),100));
  return new;
end;
$$;
create trigger cloud_ao_criar_usuario after insert on auth.users for each row execute function public.cloud_criar_perfil();

alter table public.perfis enable row level security;
alter table public.pastas enable row level security;
alter table public.quadros enable row level security;
alter table public.arquivos_quadro enable row level security;
create policy perfis_ler_proprio on public.perfis for select to authenticated using (id = (select auth.uid()));
create policy pastas_ler_proprias on public.pastas for select to authenticated using (proprietario_id = (select auth.uid()));
create policy quadros_ler_proprios on public.quadros for select to authenticated using (proprietario_id = (select auth.uid()));
create policy arquivos_ler_proprios on public.arquivos_quadro for select to authenticated using (
  exists(select 1 from public.quadros q where q.id = quadro_id and q.proprietario_id = (select auth.uid()))
);
revoke all on public.perfis, public.pastas, public.quadros, public.arquivos_quadro from anon, authenticated;
grant select on public.perfis, public.pastas, public.quadros, public.arquivos_quadro to authenticated;

create function public.atualizar_perfil(p_nome text) returns public.perfis
language plpgsql security definer set search_path = '' as $$
declare v public.perfis;
begin
  if auth.uid() is null then raise exception 'Autenticação necessária' using errcode='42501'; end if;
  update public.perfis set nome_exibicao=btrim(p_nome) where id=auth.uid() returning * into v;
  if not found then raise exception 'Perfil não acessível' using errcode='42501'; end if;
  return v;
end;
$$;

create function public.criar_pasta(p_nome text) returns public.pastas
language plpgsql security definer set search_path = '' as $$
declare v public.pastas;
begin
  if auth.uid() is null then raise exception 'Autenticação necessária' using errcode='42501'; end if;
  insert into public.pastas(proprietario_id,nome) values(auth.uid(),btrim(p_nome)) returning * into v;
  return v;
end;
$$;
create function public.renomear_pasta(p_id uuid,p_nome text) returns public.pastas
language plpgsql security definer set search_path = '' as $$
declare v public.pastas;
begin
  update public.pastas set nome=btrim(p_nome) where id=p_id and proprietario_id=auth.uid() returning * into v;
  if not found then raise exception 'Pasta não acessível' using errcode='42501'; end if;
  return v;
end;
$$;
create function public.excluir_pasta(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.pastas where id=p_id and proprietario_id=auth.uid() for update;
  if not found then raise exception 'Pasta não acessível' using errcode='42501'; end if;
  update public.quadros set pasta_id=null,revisao=revisao+1,ultima_operacao_id=gen_random_uuid()
    where pasta_id=p_id and proprietario_id=auth.uid();
  delete from public.pastas where id=p_id and proprietario_id=auth.uid();
end;
$$;

create function public.criar_quadro(p_id uuid,p_titulo text,p_operacao_id uuid,p_pasta_id uuid default null) returns public.quadros
language plpgsql security definer set search_path = '' as $$
declare v public.quadros;
begin
  if auth.uid() is null then raise exception 'Autenticação necessária' using errcode='42501'; end if;
  if p_pasta_id is not null and not exists(select 1 from public.pastas where id=p_pasta_id and proprietario_id=auth.uid()) then
    raise exception 'Pasta não acessível' using errcode='42501';
  end if;
  insert into public.quadros(id,proprietario_id,pasta_id,titulo,ultima_operacao_id)
    values(p_id,auth.uid(),p_pasta_id,btrim(p_titulo),p_operacao_id) on conflict(id) do nothing;
  select * into v from public.quadros where id=p_id and proprietario_id=auth.uid();
  if not found then raise exception 'Quadro não acessível' using errcode='42501'; end if;
  return v;
end;
$$;

create function public.salvar_quadro(p_id uuid,p_revisao bigint,p_operacao_id uuid,p_conteudo jsonb) returns public.quadros
language plpgsql security definer set search_path = '' as $$
declare v public.quadros; elemento jsonb;
begin
  select * into v from public.quadros where id=p_id and proprietario_id=auth.uid() for update;
  if not found then raise exception 'Quadro não acessível' using errcode='42501'; end if;
  if v.estado <> 'ativo' then raise exception 'Quadro em exclusão' using errcode='22023'; end if;
  if v.ultima_operacao_id=p_operacao_id then return v; end if;
  if p_revisao is null or v.revisao<>p_revisao then raise exception 'Conflito de revisão: recarregue ou salve uma cópia' using errcode='40001'; end if;
  if p_conteudo is null or jsonb_typeof(p_conteudo->'elements') is distinct from 'array' then
    raise exception 'Cena inválida' using errcode='22023';
  end if;
  for elemento in select value from jsonb_array_elements(p_conteudo->'elements') loop
    if elemento->>'type'='image' and coalesce(elemento->>'isDeleted','false') <> 'true' then
      if not exists(select 1 from public.arquivos_quadro a join storage.objects o
        on o.bucket_id='quadros-imagens' and o.name=v.proprietario_id::text||'/'||p_id::text||'/'||a.sha256
        where a.quadro_id=p_id and a.file_id=elemento->>'fileId') then
        raise exception 'Imagem ainda não enviada: salve novamente após o upload' using errcode='22023';
      end if;
    end if;
  end loop;
  update public.quadros set conteudo=p_conteudo,revisao=revisao+1,ultima_operacao_id=p_operacao_id
    where id=p_id returning * into v;
  return v;
end;
$$;

create function public.atualizar_quadro(p_id uuid,p_revisao bigint,p_operacao_id uuid,p_titulo text,p_pasta_id uuid default null) returns public.quadros
language plpgsql security definer set search_path = '' as $$
declare v public.quadros;
begin
  select * into v from public.quadros where id=p_id and proprietario_id=auth.uid() for update;
  if not found then raise exception 'Quadro não acessível' using errcode='42501'; end if;
  if v.estado <> 'ativo' then raise exception 'Quadro em exclusão' using errcode='22023'; end if;
  if v.ultima_operacao_id=p_operacao_id then return v; end if;
  if p_revisao is null or v.revisao<>p_revisao then raise exception 'Conflito de revisão' using errcode='40001'; end if;
  if p_pasta_id is not null and not exists(select 1 from public.pastas where id=p_pasta_id and proprietario_id=auth.uid()) then
    raise exception 'Pasta não acessível' using errcode='42501';
  end if;
  update public.quadros set titulo=btrim(p_titulo),pasta_id=p_pasta_id,revisao=revisao+1,ultima_operacao_id=p_operacao_id
    where id=p_id returning * into v;
  return v;
end;
$$;

create function public.registrar_arquivo(p_quadro_id uuid,p_file_id text,p_sha256 text,p_mime_type text,p_tamanho_bytes bigint,p_criado_nativo bigint) returns public.arquivos_quadro
language plpgsql security definer set search_path = '' as $$
declare q public.quadros; a public.arquivos_quadro; tamanho_total bigint; objeto storage.objects;
begin
  select * into q from public.quadros where id=p_quadro_id and proprietario_id=auth.uid() for update;
  if not found then raise exception 'Quadro não acessível' using errcode='42501'; end if;
  if q.estado<>'ativo' then raise exception 'Quadro em exclusão' using errcode='22023'; end if;
  select * into objeto from storage.objects where bucket_id='quadros-imagens'
    and name=q.proprietario_id::text||'/'||p_quadro_id::text||'/'||p_sha256;
  if not found or (objeto.metadata->>'size') is distinct from p_tamanho_bytes::text
    or (objeto.metadata->>'mimetype') is distinct from p_mime_type then
    raise exception 'Upload ausente ou metadados incompatíveis' using errcode='22023';
  end if;
  select * into a from public.arquivos_quadro where quadro_id=p_quadro_id and file_id=p_file_id;
  if found then
    if a.sha256<>p_sha256 or a.mime_type<>p_mime_type or a.tamanho_bytes<>p_tamanho_bytes then
      raise exception 'Identificador de imagem já possui outro conteúdo' using errcode='22023';
    end if;
    return a;
  end if;
  if exists(select 1 from public.arquivos_quadro where quadro_id=p_quadro_id and sha256=p_sha256
    and (mime_type<>p_mime_type or tamanho_bytes<>p_tamanho_bytes)) then
    raise exception 'Hash de imagem com metadados incompatíveis' using errcode='22023';
  end if;
  select coalesce(sum(tamanho),0) into tamanho_total from (
    select sha256,max(tamanho_bytes) tamanho from public.arquivos_quadro where quadro_id=p_quadro_id group by sha256
  ) s;
  if not exists(select 1 from public.arquivos_quadro where quadro_id=p_quadro_id and sha256=p_sha256) then
    tamanho_total:=tamanho_total+p_tamanho_bytes;
  end if;
  if tamanho_total>52428800 then raise exception 'Limite de 50 MiB de imagens por quadro atingido' using errcode='22023'; end if;
  insert into public.arquivos_quadro(quadro_id,file_id,sha256,mime_type,tamanho_bytes,criado_nativo)
    values(p_quadro_id,p_file_id,p_sha256,p_mime_type,p_tamanho_bytes,p_criado_nativo) returning * into a;
  return a;
end;
$$;

create function public.iniciar_exclusao_quadro(p_id uuid,p_revisao bigint) returns public.quadros
language plpgsql security definer set search_path = '' as $$
declare v public.quadros;
begin
  select * into v from public.quadros where id=p_id and proprietario_id=auth.uid() for update;
  if not found then raise exception 'Quadro não acessível' using errcode='42501'; end if;
  if v.estado='excluindo' then return v; end if;
  if p_revisao is null or v.revisao<>p_revisao then raise exception 'Conflito de revisão' using errcode='40001'; end if;
  update public.quadros set estado='excluindo',revisao=revisao+1,ultima_operacao_id=gen_random_uuid()
    where id=p_id returning * into v;
  return v;
end;
$$;
create function public.finalizar_exclusao_quadro(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.quadros;
begin
  select * into v from public.quadros where id=p_id and proprietario_id=auth.uid() for update;
  if not found then raise exception 'Quadro não acessível' using errcode='42501'; end if;
  if v.estado<>'excluindo' then raise exception 'Inicie a exclusão antes de finalizá-la' using errcode='22023'; end if;
  if exists(select 1 from storage.objects where bucket_id='quadros-imagens' and name like v.proprietario_id::text||'/'||p_id::text||'/%') then
    raise exception 'Remova os arquivos pelo Storage API antes de finalizar' using errcode='22023';
  end if;
  delete from public.quadros where id=p_id;
end;
$$;

-- Nenhuma função privilegiada pode ser chamada anonimamente ou via grant PUBLIC.
revoke all on function public.cloud_atualizar_data(), public.cloud_criar_perfil() from public, anon, authenticated;
revoke all on function public.atualizar_perfil(text),public.criar_pasta(text),public.renomear_pasta(uuid,text),public.excluir_pasta(uuid),
  public.criar_quadro(uuid,text,uuid,uuid),public.salvar_quadro(uuid,bigint,uuid,jsonb),public.atualizar_quadro(uuid,bigint,uuid,text,uuid),
  public.registrar_arquivo(uuid,text,text,text,bigint,bigint),public.iniciar_exclusao_quadro(uuid,bigint),public.finalizar_exclusao_quadro(uuid)
  from public,anon,authenticated;
grant execute on function public.atualizar_perfil(text),public.criar_pasta(text),public.renomear_pasta(uuid,text),public.excluir_pasta(uuid),
  public.criar_quadro(uuid,text,uuid,uuid),public.salvar_quadro(uuid,bigint,uuid,jsonb),public.atualizar_quadro(uuid,bigint,uuid,text,uuid),
  public.registrar_arquivo(uuid,text,text,text,bigint,bigint),public.iniciar_exclusao_quadro(uuid,bigint),public.finalizar_exclusao_quadro(uuid)
  to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('quadros-imagens','quadros-imagens',false,10485760,
  array['image/png','image/jpeg','image/webp','image/gif','image/svg+xml','image/avif']);

create policy cloud_imagens_ler on storage.objects for select to authenticated using (
  bucket_id='quadros-imagens' and exists(select 1 from public.quadros q
    where q.proprietario_id=(select auth.uid())
      and split_part(name,'/',1)=q.proprietario_id::text and split_part(name,'/',2)=q.id::text
      and split_part(name,'/',3) ~ '^[0-9a-f]{64}$' and array_length(string_to_array(name,'/'),1)=3)
);
create policy cloud_imagens_inserir on storage.objects for insert to authenticated with check (
  bucket_id='quadros-imagens' and exists(select 1 from public.quadros q
    where q.proprietario_id=(select auth.uid()) and q.estado='ativo'
      and split_part(name,'/',1)=q.proprietario_id::text and split_part(name,'/',2)=q.id::text
      and split_part(name,'/',3) ~ '^[0-9a-f]{64}$' and array_length(string_to_array(name,'/'),1)=3)
);
create policy cloud_imagens_excluir on storage.objects for delete to authenticated using (
  bucket_id='quadros-imagens' and exists(select 1 from public.quadros q
    where q.proprietario_id=(select auth.uid()) and q.estado='excluindo'
      and split_part(name,'/',1)=q.proprietario_id::text and split_part(name,'/',2)=q.id::text
      and split_part(name,'/',3) ~ '^[0-9a-f]{64}$' and array_length(string_to_array(name,'/'),1)=3)
);

commit;


-- Incremental: perfis/UUIDs existentes permanecem intactos. OAuth não exige handle.
begin;
alter table public.perfis add column username varchar(30)
  check (username is null or username ~ '^[a-z0-9_]{3,30}$');
create unique index perfis_username_unique on public.perfis(username) where username is not null;
comment on column public.perfis.username is 'Nome de usuário opcional e único, em minúsculas; obrigatório no cadastro convencional da interface. Perfis anteriores são preservados.';
create or replace function public.cloud_criar_perfil() returns trigger
language plpgsql security definer set search_path = '' as $$
declare handle text;
begin
  handle := nullif(lower(btrim(new.raw_user_meta_data->>'username')),'');
  -- Google/GitHub não fornecem este atributo de cadastro Drawly.
  if handle is not null and handle !~ '^[a-z0-9_]{3,30}$' then
    raise exception 'Nome de usuário inválido' using errcode='22023';
  end if;
  insert into public.perfis(id,nome_exibicao,username)
  values(new.id,left(coalesce(handle,nullif(btrim(new.raw_user_meta_data->>'full_name'),''),
    nullif(btrim(new.raw_user_meta_data->>'name'),''),nullif(btrim(new.raw_user_meta_data->>'user_name'),''),
    'Usuário '||left(new.id::text,8)),100),handle);
  return new;
end;
$$;
revoke all on function public.cloud_criar_perfil() from public,anon,authenticated;
commit;


-- Incremental e reversível por flag de frontend; nenhum quadro é compartilhado automaticamente.
begin;
alter table public.quadros add column colaborativo boolean not null default false;
alter table public.quadros add column canal_versao uuid not null default gen_random_uuid();
create table public.participantes_quadro (
  quadro_id uuid not null references public.quadros(id) on delete cascade,
  perfil_id uuid not null references public.perfis(id) on delete restrict,
  permissao text not null check(permissao in ('editor','visualizador')),
  criado_em timestamptz not null default now(),
  primary key(quadro_id,perfil_id)
);
create index participantes_perfil_idx on public.participantes_quadro(perfil_id,quadro_id);
create table public.convites_quadro (
  id uuid primary key default gen_random_uuid(),
  quadro_id uuid not null references public.quadros(id) on delete cascade,
  token_hash text not null unique check(token_hash ~ '^[0-9a-f]{64}$'),
  permissao text not null check(permissao in ('editor','visualizador')),
  criado_por uuid not null references public.perfis(id) on delete restrict,
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default (now()+interval '24 hours'),
  revogado boolean not null default false,
  aceito_por uuid references public.perfis(id) on delete restrict,
  aceito_em timestamptz,
  check(expira_em>criado_em),
  check((aceito_por is null)=(aceito_em is null))
);
create index convites_quadro_idx on public.convites_quadro(quadro_id);
comment on table public.participantes_quadro is 'Acesso concedido por convite. Proprietário permanece somente em quadros.proprietario_id.';
comment on table public.convites_quadro is 'Convite privado de uso único, revogável, válido por 24h; somente hash do segredo é armazenado.';
comment on column public.quadros.canal_versao is 'Época imprevisível do canal privado; rotacionada a cada alteração de permissão.';
comment on column public.quadros.colaborativo is 'Ativado explicitamente por proprietário; quadros pessoais mantêm CAS original.';

create function public.drawly_permissao(p_id uuid) returns text
language sql stable security definer set search_path='' as $$
  select case when q.proprietario_id=auth.uid() then 'proprietario'
    else (select p.permissao from public.participantes_quadro p where p.quadro_id=q.id and p.perfil_id=auth.uid()) end
  from public.quadros q where q.id=p_id and q.estado='ativo'
$$;
alter table public.participantes_quadro enable row level security;
alter table public.convites_quadro enable row level security;
revoke all on public.participantes_quadro,public.convites_quadro from anon,authenticated;
grant select on public.participantes_quadro,public.convites_quadro to authenticated;
create policy participantes_ler on public.participantes_quadro for select to authenticated using(public.drawly_permissao(quadro_id) is not null);
create policy convites_ler_dono on public.convites_quadro for select to authenticated using(public.drawly_permissao(quadro_id)='proprietario');
create policy quadros_ler_participante on public.quadros for select to authenticated using(public.drawly_permissao(id) is not null);
create policy arquivos_ler_participante on public.arquivos_quadro for select to authenticated using(public.drawly_permissao(quadro_id) is not null);

create function public.drawly_sala(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare acesso text; v public.quadros; membros jsonb;
begin
  acesso:=public.drawly_permissao(p_id);
  if acesso is null then raise exception 'Acesso revogado ou quadro não acessível' using errcode='42501'; end if;
  select * into v from public.quadros where id=p_id;
  select jsonb_agg(jsonb_build_object('id',p.id,'nome',p.nome_exibicao,'permissao',case when p.id=v.proprietario_id then 'proprietario' else a.permissao end)) into membros
    from public.perfis p left join public.participantes_quadro a on a.quadro_id=p_id and a.perfil_id=p.id
    where p.id=v.proprietario_id or a.perfil_id is not null;
  return jsonb_build_object('permissao',acesso,'colaborativo',v.colaborativo,'canal_versao',v.canal_versao,'participantes',membros);
end;
$$;

create function public.drawly_criar_convite(p_id uuid,p_token text,p_permissao text) returns public.convites_quadro
language plpgsql security definer set search_path='' as $$
declare q public.quadros; c public.convites_quadro;
begin
  select * into q from public.quadros where id=p_id and proprietario_id=auth.uid() and estado='ativo' for update;
  if not found then raise exception 'Somente proprietário pode compartilhar' using errcode='42501'; end if;
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'Convite inválido' using errcode='22023'; end if;
  if (select count(*) from public.convites_quadro where quadro_id=p_id and not revogado and aceito_por is null and expira_em>now())>=10 then
    raise exception 'Revogue um convite antes de criar outro' using errcode='22023'; end if;
  update public.quadros set colaborativo=true where id=p_id;
  insert into public.convites_quadro(quadro_id,token_hash,permissao,criado_por)
    values(p_id,encode(sha256(convert_to(p_token,'UTF8')),'hex'),p_permissao,auth.uid()) returning * into c;
  return c;
end;
$$;

create function public.drawly_aceitar_convite(p_token text) returns uuid
language plpgsql security definer set search_path='' as $$
declare c public.convites_quadro; q public.quadros;
begin
  if auth.uid() is null then raise exception 'Autenticação necessária' using errcode='42501'; end if;
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'Convite inválido ou expirado' using errcode='42501'; end if;
  -- Mesmo lock order dos administradores: quadro, depois convite.
  select * into c from public.convites_quadro where token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex');
  select * into q from public.quadros where id=c.quadro_id and estado='ativo' for update;
  if not found then raise exception 'Convite inválido ou expirado' using errcode='42501'; end if;
  select * into c from public.convites_quadro where id=c.id for update;
  if c.revogado or c.expira_em<=now() or (c.aceito_por is not null and c.aceito_por<>auth.uid()) then
    raise exception 'Convite inválido ou expirado' using errcode='42501'; end if;
  if c.aceito_por=auth.uid() then
    if public.drawly_permissao(q.id) is null then raise exception 'Acesso revogado' using errcode='42501'; end if;
    return q.id;
  end if;
  if q.proprietario_id<>auth.uid() then
    if (select count(*) from public.participantes_quadro where quadro_id=q.id)>=9 then raise exception 'Limite de dez participantes por quadro' using errcode='22023'; end if;
    -- Um convite nunca rebaixa/eleva uma permissão existente; só o proprietário pode alterá-la.
    insert into public.participantes_quadro(quadro_id,perfil_id,permissao) values(q.id,auth.uid(),c.permissao) on conflict do nothing;
  end if;
  update public.convites_quadro set aceito_por=auth.uid(),aceito_em=now() where id=c.id;
  perform realtime.send('{}'::jsonb,'refresh','drawly:'||q.id::text||':'||q.canal_versao::text,true);
  update public.quadros set canal_versao=gen_random_uuid() where id=q.id;
  return q.id;
end;
$$;

create function public.drawly_alterar_acesso(p_id uuid,p_perfil uuid,p_permissao text) returns void
language plpgsql security definer set search_path='' as $$
declare q public.quadros;
begin
  select * into q from public.quadros where id=p_id and proprietario_id=auth.uid() and estado='ativo' for update;
  if not found then raise exception 'Somente proprietário administra acessos' using errcode='42501'; end if;
  if p_perfil=q.proprietario_id then raise exception 'Proprietário não pode ser removido' using errcode='22023'; end if;
  if p_permissao is null then delete from public.participantes_quadro where quadro_id=p_id and perfil_id=p_perfil;
  else update public.participantes_quadro set permissao=p_permissao where quadro_id=p_id and perfil_id=p_perfil; end if;
  -- O canal antigo recebe somente um sinal sem dados. Nenhum novo conteúdo é enviado a ele.
  perform realtime.send('{}'::jsonb,'refresh','drawly:'||q.id::text||':'||q.canal_versao::text,true);
  update public.quadros set canal_versao=gen_random_uuid() where id=p_id;
end;
$$;
create function public.drawly_revogar_convite(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  update public.convites_quadro set revogado=true where id=p_id and public.drawly_permissao(quadro_id)='proprietario';
  if not found then raise exception 'Convite não acessível' using errcode='42501'; end if;
end;
$$;

create function public.drawly_canal_permitido(p_topico text,p_escrita boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.quadros q where q.colaborativo and q.estado='ativo'
   and p_topico='drawly:'||q.id::text||':'||q.canal_versao::text
   and case when p_escrita then public.drawly_permissao(q.id) in ('proprietario','editor') else public.drawly_permissao(q.id) is not null end)
$$;
create policy drawly_realtime_ler on realtime.messages for select to authenticated using(
  topic=(select realtime.topic()) and public.drawly_canal_permitido((select realtime.topic()))
  and extension in ('broadcast','presence'));
create policy drawly_realtime_escrever on realtime.messages for insert to authenticated with check(
  topic=(select realtime.topic()) and
  ((extension='presence' and public.drawly_canal_permitido((select realtime.topic()))) or
   (extension='broadcast' and public.drawly_canal_permitido((select realtime.topic()),true))));

create function public.salvar_quadro_compartilhado(p_id uuid,p_revisao bigint,p_operacao_id uuid,p_conteudo jsonb) returns public.quadros
language plpgsql security definer set search_path='' as $$
declare q public.quadros; combinado jsonb; elemento jsonb;
begin
  select * into q from public.quadros where id=p_id for update;
  if not found or public.drawly_permissao(p_id) not in ('proprietario','editor') or public.drawly_permissao(p_id) is null then
    raise exception 'Edição não permitida' using errcode='42501'; end if;
  if not q.colaborativo then raise exception 'Use o salvamento pessoal com revisão esperada' using errcode='22023'; end if;
  if p_revisao is null or p_revisao<0 or p_revisao>q.revisao then raise exception 'Revisão inválida' using errcode='40001'; end if;
  if p_operacao_id is null or p_conteudo is null or jsonb_typeof(p_conteudo->'elements') is distinct from 'array'
    or octet_length(p_conteudo::text)>5242880 then raise exception 'Cena inválida' using errcode='22023'; end if;
  if exists(select 1 from jsonb_array_elements(p_conteudo->'elements') e where jsonb_typeof(e->'id') is distinct from 'string'
    or length(e->>'id') not between 1 and 100 or (e->>'version') !~ '^[0-9]{1,10}$'
    or e->>'version' is null or e->>'versionNonce' is null or (e->>'versionNonce') !~ '^[0-9]{1,10}$') then
    raise exception 'Versão de elemento inválida' using errcode='22023'; end if;
  if (select count(*) from jsonb_array_elements(p_conteudo->'elements'))<>(select count(distinct e->>'id') from jsonb_array_elements(p_conteudo->'elements') e) then
    raise exception 'Identificadores repetidos' using errcode='22023'; end if;
  -- Mesma regra determinística do SDK: versão maior; em empate, nonce menor.
  -- Ausência não é exclusão: tombstones são conservados, inclusive em retries/offline.
  with candidatos as (
    select value e,0 prioridade from jsonb_array_elements(q.conteudo->'elements')
    union all select value,1 from jsonb_array_elements(p_conteudo->'elements')
  ), vencedores as (
    select distinct on(e->>'id') e from candidatos order by e->>'id',
      coalesce((e->>'version')::bigint,0) desc,coalesce((e->>'versionNonce')::bigint,0),prioridade
  ) select coalesce(jsonb_agg(e order by e->>'index' collate "C",e->>'id'),'[]'::jsonb) into combinado from vencedores;
  for elemento in select value from jsonb_array_elements(combinado) loop
    if elemento->>'type'='image' and coalesce(elemento->>'isDeleted','false')<>'true' then
      if not exists(select 1 from public.arquivos_quadro a join storage.objects o on o.bucket_id='quadros-imagens'
        and o.name=q.proprietario_id::text||'/'||q.id::text||'/'||a.sha256 where a.quadro_id=q.id and a.file_id=elemento->>'fileId') then
        raise exception 'Imagem ainda não enviada' using errcode='22023'; end if;
    end if;
  end loop;
  p_conteudo:=jsonb_set(p_conteudo,'{elements}',combinado);
  if p_revisao<>q.revisao then p_conteudo:=jsonb_set(p_conteudo,'{appState}',q.conteudo->'appState'); end if;
  if p_conteudo=q.conteudo then return q; end if;
  update public.quadros set conteudo=p_conteudo,revisao=revisao+1,ultima_operacao_id=p_operacao_id where id=p_id returning * into q;
  -- Somente metadados de confirmação; cenas transitórias usam Broadcast REST, não armazenamento de cursores.
  perform realtime.send(jsonb_build_object('revisao',q.revisao),'persisted','drawly:'||q.id::text||':'||q.canal_versao::text,true);
  return q;
end;
$$;
create or replace function public.salvar_quadro(p_id uuid,p_revisao bigint,p_operacao_id uuid,p_conteudo jsonb) returns public.quadros
language plpgsql security definer set search_path = '' as $$
declare v public.quadros; elemento jsonb;
begin
  select * into v from public.quadros where id=p_id and proprietario_id=auth.uid() for update;
  if not found then raise exception 'Quadro não acessível' using errcode='42501'; end if;
  if v.estado <> 'ativo' then raise exception 'Quadro em exclusão' using errcode='22023'; end if;
  if v.colaborativo then raise exception 'Quadro compartilhado: use o salvamento colaborativo' using errcode='40001'; end if;
  if v.ultima_operacao_id=p_operacao_id then return v; end if;
  if p_revisao is null or v.revisao<>p_revisao then raise exception 'Conflito de revisão: recarregue ou salve uma cópia' using errcode='40001'; end if;
  if p_conteudo is null or jsonb_typeof(p_conteudo->'elements') is distinct from 'array' then
    raise exception 'Cena inválida' using errcode='22023';
  end if;
  for elemento in select value from jsonb_array_elements(p_conteudo->'elements') loop
    if elemento->>'type'='image' and coalesce(elemento->>'isDeleted','false') <> 'true' then
      if not exists(select 1 from public.arquivos_quadro a join storage.objects o
        on o.bucket_id='quadros-imagens' and o.name=v.proprietario_id::text||'/'||p_id::text||'/'||a.sha256
        where a.quadro_id=p_id and a.file_id=elemento->>'fileId') then
        raise exception 'Imagem ainda não enviada: salve novamente após o upload' using errcode='22023';
      end if;
    end if;
  end loop;
  update public.quadros set conteudo=p_conteudo,revisao=revisao+1,ultima_operacao_id=p_operacao_id
    where id=p_id returning * into v;
  return v;
end;
$$;

create or replace function public.registrar_arquivo(p_quadro_id uuid,p_file_id text,p_sha256 text,p_mime_type text,p_tamanho_bytes bigint,p_criado_nativo bigint) returns public.arquivos_quadro
language plpgsql security definer set search_path = '' as $$
declare q public.quadros; a public.arquivos_quadro; tamanho_total bigint; objeto storage.objects;
begin
  select * into q from public.quadros where id=p_quadro_id and public.drawly_permissao(id) in ('proprietario','editor') for update;
  if not found then raise exception 'Quadro não acessível' using errcode='42501'; end if;
  if q.estado<>'ativo' then raise exception 'Quadro em exclusão' using errcode='22023'; end if;
  select * into objeto from storage.objects where bucket_id='quadros-imagens'
    and name=q.proprietario_id::text||'/'||p_quadro_id::text||'/'||p_sha256;
  if not found or (objeto.metadata->>'size') is distinct from p_tamanho_bytes::text
    or (objeto.metadata->>'mimetype') is distinct from p_mime_type then
    raise exception 'Upload ausente ou metadados incompatíveis' using errcode='22023';
  end if;
  select * into a from public.arquivos_quadro where quadro_id=p_quadro_id and file_id=p_file_id;
  if found then
    if a.sha256<>p_sha256 or a.mime_type<>p_mime_type or a.tamanho_bytes<>p_tamanho_bytes then
      raise exception 'Identificador de imagem já possui outro conteúdo' using errcode='22023';
    end if;
    return a;
  end if;
  if exists(select 1 from public.arquivos_quadro where quadro_id=p_quadro_id and sha256=p_sha256
    and (mime_type<>p_mime_type or tamanho_bytes<>p_tamanho_bytes)) then
    raise exception 'Hash de imagem com metadados incompatíveis' using errcode='22023';
  end if;
  select coalesce(sum(tamanho),0) into tamanho_total from (
    select sha256,max(tamanho_bytes) tamanho from public.arquivos_quadro where quadro_id=p_quadro_id group by sha256
  ) s;
  if not exists(select 1 from public.arquivos_quadro where quadro_id=p_quadro_id and sha256=p_sha256) then
    tamanho_total:=tamanho_total+p_tamanho_bytes;
  end if;
  if tamanho_total>52428800 then raise exception 'Limite de 50 MiB de imagens por quadro atingido' using errcode='22023'; end if;
  insert into public.arquivos_quadro(quadro_id,file_id,sha256,mime_type,tamanho_bytes,criado_nativo)
    values(p_quadro_id,p_file_id,p_sha256,p_mime_type,p_tamanho_bytes,p_criado_nativo) returning * into a;
  return a;
end;
$$;


create policy drawly_imagens_ler on storage.objects for select to authenticated using (
 bucket_id='quadros-imagens' and exists(select 1 from public.quadros q where public.drawly_permissao(q.id) is not null
 and split_part(name,'/',1)=q.proprietario_id::text and split_part(name,'/',2)=q.id::text
 and split_part(name,'/',3) ~ '^[0-9a-f]{64}$' and array_length(string_to_array(name,'/'),1)=3));
create policy drawly_imagens_inserir on storage.objects for insert to authenticated with check (
 bucket_id='quadros-imagens' and exists(select 1 from public.quadros q where public.drawly_permissao(q.id) in ('proprietario','editor')
 and split_part(name,'/',1)=q.proprietario_id::text and split_part(name,'/',2)=q.id::text
 and split_part(name,'/',3) ~ '^[0-9a-f]{64}$' and array_length(string_to_array(name,'/'),1)=3));
revoke all on function public.drawly_permissao(uuid),public.drawly_sala(uuid),public.drawly_criar_convite(uuid,text,text),public.drawly_aceitar_convite(text),public.drawly_alterar_acesso(uuid,uuid,text),public.drawly_revogar_convite(uuid),public.drawly_canal_permitido(text,boolean),public.salvar_quadro_compartilhado(uuid,bigint,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.drawly_permissao(uuid),public.drawly_sala(uuid),public.drawly_criar_convite(uuid,text,text),public.drawly_aceitar_convite(text),public.drawly_alterar_acesso(uuid,uuid,text),public.drawly_revogar_convite(uuid),public.drawly_canal_permitido(text,boolean),public.salvar_quadro_compartilhado(uuid,bigint,uuid,jsonb) to authenticated;
commit;


-- Metadados acadêmicos do catálogo; sem alterar acesso, dados ou estrutura.
begin;
comment on column public.participantes_quadro.quadro_id is 'Quadro compartilhado; PK composta e FK para quadros.id.';
comment on column public.participantes_quadro.perfil_id is 'Perfil convidado; PK composta e FK para perfis.id.';
comment on column public.participantes_quadro.permissao is 'editor pode editar; visualizador somente lê. Proprietário é definido no quadro.';
comment on column public.participantes_quadro.criado_em is 'Data/hora UTC de concessão do acesso.';
comment on column public.convites_quadro.id is 'Identificador único do convite.';
comment on column public.convites_quadro.quadro_id is 'Quadro a que o convite concede acesso.';
comment on column public.convites_quadro.token_hash is 'Hash SHA-256 único do token aleatório de 256 bits; segredo original não é armazenado.';
comment on column public.convites_quadro.permissao is 'Permissão editor ou visualizador concedida na aceitação inicial.';
comment on column public.convites_quadro.criado_por is 'Perfil proprietário que criou o convite.';
comment on column public.convites_quadro.criado_em is 'Data/hora UTC de criação do convite.';
comment on column public.convites_quadro.expira_em is 'Expiração obrigatoriamente posterior à criação; 24 horas por padrão.';
comment on column public.convites_quadro.revogado is 'Impede novas aceitações; não substitui a revogação de participantes já aceitos.';
comment on column public.convites_quadro.aceito_por is 'Perfil que utilizou o convite; nulo enquanto pendente.';
comment on column public.convites_quadro.aceito_em is 'Data/hora da aceitação; preenchida junto com aceito_por.';
commit;
