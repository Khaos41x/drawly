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
