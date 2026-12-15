-- Incremental: pasta com participantes. Cada quadro continua pertencendo a quem o criou.
begin;
alter table public.pastas add column canal_versao uuid not null default gen_random_uuid();
create table public.participantes_pasta (
  pasta_id uuid not null references public.pastas(id) on delete cascade,
  perfil_id uuid not null references public.perfis(id) on delete restrict,
  criado_em timestamptz not null default now(),
  primary key(pasta_id,perfil_id)
);
create index participantes_pasta_perfil_idx on public.participantes_pasta(perfil_id,pasta_id);
comment on table public.participantes_pasta is 'Pessoas adicionadas pelo proprietário da pasta; editam todos os quadros dela e criam os próprios.';
comment on column public.participantes_pasta.pasta_id is 'Pasta compartilhada; PK composta e FK para pastas.id.';
comment on column public.participantes_pasta.perfil_id is 'Perfil com acesso; PK composta e FK para perfis.id. O proprietário fica somente em pastas.proprietario_id.';
comment on column public.participantes_pasta.criado_em is 'Data/hora UTC em que a pessoa foi adicionada.';
comment on column public.pastas.canal_versao is 'Época imprevisível do canal privado da pasta; rotacionada quando alguém sai.';

-- Quadro de participante pode ficar na pasta de outra pessoa; o trigger abaixo garante o acesso.
alter table public.quadros drop constraint quadros_pasta_mesmo_proprietario_fk;
alter table public.quadros add constraint quadros_pasta_fk
  foreign key(pasta_id) references public.pastas(id) on delete restrict;
comment on column public.quadros.proprietario_id is 'Perfil proprietário imutável: quem criou o quadro.';
comment on column public.quadros.pasta_id is 'Pasta opcional, própria ou compartilhada com o proprietário do quadro; NULL representa a raiz.';

create function public.drawly_pasta_permitida(p_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.pastas where id=p_id and proprietario_id=auth.uid())
    or exists(select 1 from public.participantes_pasta where pasta_id=p_id and perfil_id=auth.uid())
$$;
create or replace function public.drawly_permissao(p_id uuid) returns text
language sql stable security definer set search_path='' as $$
  select case when q.proprietario_id=auth.uid() then 'proprietario'
    when q.pasta_id is not null and public.drawly_pasta_permitida(q.pasta_id) then 'editor'
    else (select p.permissao from public.participantes_quadro p where p.quadro_id=q.id and p.perfil_id=auth.uid()) end
  from public.quadros q where q.id=p_id and q.estado='ativo'
$$;

alter table public.participantes_pasta enable row level security;
revoke all on public.participantes_pasta from anon,authenticated;
grant select on public.participantes_pasta to authenticated;
create policy participantes_pasta_ler on public.participantes_pasta for select to authenticated using(public.drawly_pasta_permitida(pasta_id));
create policy pastas_ler_participante on public.pastas for select to authenticated using(public.drawly_pasta_permitida(id));

-- Avisos não carregam dados: o cliente relê a lista sob RLS.
create function public.drawly_avisar_pasta(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform realtime.send('{}'::jsonb,'mudou','drawly-pasta:'||f.id::text||':'||f.canal_versao::text,true)
    from public.pastas f where f.id=p_id and exists(select 1 from public.participantes_pasta where pasta_id=f.id);
end;
$$;
create function public.drawly_avisar_membros(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform realtime.send('{}'::jsonb,'mudou','drawly-perfil:'||m.id::text,true)
    from (select proprietario_id id from public.pastas where id=p_id
      union select perfil_id from public.participantes_pasta where pasta_id=p_id) m;
end;
$$;

create function public.drawly_quadro_na_pasta() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_dono uuid;
begin
  if tg_op='UPDATE' and new.pasta_id is not distinct from old.pasta_id then return new; end if;
  if new.pasta_id is not null then
    select proprietario_id into v_dono from public.pastas where id=new.pasta_id for share;
    if v_dono is distinct from new.proprietario_id and not exists(
      select 1 from public.participantes_pasta where pasta_id=new.pasta_id and perfil_id=new.proprietario_id) then
      raise exception 'Pasta não acessível' using errcode='42501';
    end if;
    if exists(select 1 from public.participantes_pasta where pasta_id=new.pasta_id) then new.colaborativo:=true; end if;
  end if;
  if tg_op='UPDATE' then new.canal_versao:=gen_random_uuid(); end if;
  return new;
end;
$$;
create trigger quadros_na_pasta before insert or update of pasta_id on public.quadros
  for each row execute function public.drawly_quadro_na_pasta();

create function public.drawly_quadro_avisar() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op<>'INSERT' and old.pasta_id is not null then perform public.drawly_avisar_pasta(old.pasta_id); end if;
  if tg_op<>'DELETE' and new.pasta_id is not null and (tg_op='INSERT' or new.pasta_id is distinct from old.pasta_id) then
    perform public.drawly_avisar_pasta(new.pasta_id);
  end if;
  if tg_op='UPDATE' and new.pasta_id is distinct from old.pasta_id and old.colaborativo then
    perform realtime.send('{}'::jsonb,'refresh','drawly:'||old.id::text||':'||old.canal_versao::text,true);
  end if;
  return null;
end;
$$;
create trigger quadros_avisar after insert or update or delete on public.quadros
  for each row execute function public.drawly_quadro_avisar();

create function public.drawly_pastas_compartilhadas() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'membros',(
      select jsonb_agg(jsonb_build_object('id',p.id,'nome',p.nome_exibicao,'dono',p.id=f.proprietario_id)
        order by p.id=f.proprietario_id desc,lower(p.nome_exibicao))
      from public.perfis p where p.id=f.proprietario_id
        or p.id in(select perfil_id from public.participantes_pasta where pasta_id=f.id)
    ))),'[]'::jsonb)
  from public.pastas f
  where public.drawly_pasta_permitida(f.id) and exists(select 1 from public.participantes_pasta where pasta_id=f.id)
$$;

create function public.drawly_pasta_adicionar(p_id uuid,p_email text) returns void
language plpgsql security definer set search_path='' as $$
declare v_perfil uuid;
begin
  perform 1 from public.pastas where id=p_id and proprietario_id=auth.uid() for update;
  if not found then raise exception 'Somente quem criou a pasta pode adicionar pessoas' using errcode='42501'; end if;
  select p.id into v_perfil from auth.users u join public.perfis p on p.id=u.id
    where lower(u.email)=lower(btrim(p_email)) and u.email_confirmed_at is not null limit 1;
  if v_perfil is null then raise exception 'Ninguém usa o Drawly com este e-mail. Peça para a pessoa criar a conta primeiro.' using errcode='22023'; end if;
  if v_perfil=auth.uid() then raise exception 'Você já está nesta pasta.' using errcode='22023'; end if;
  if (select count(*) from public.participantes_pasta where pasta_id=p_id and perfil_id<>v_perfil)>=9 then
    raise exception 'Cada pasta aceita até dez pessoas.' using errcode='22023'; end if;
  insert into public.participantes_pasta(pasta_id,perfil_id) values(p_id,v_perfil) on conflict do nothing;
  update public.quadros set colaborativo=true where pasta_id=p_id and not colaborativo;
  perform public.drawly_avisar_membros(p_id);
end;
$$;

-- O proprietário remove qualquer pessoa; cada pessoa pode sair. Quem sai leva os próprios quadros.
create function public.drawly_pasta_remover(p_id uuid,p_perfil uuid) returns void
language plpgsql security definer set search_path='' as $$
declare v_dono uuid;
begin
  select proprietario_id into v_dono from public.pastas where id=p_id for update;
  if not found or auth.uid() is null or (auth.uid()<>v_dono and auth.uid() is distinct from p_perfil) then
    raise exception 'Pasta não acessível' using errcode='42501'; end if;
  perform public.drawly_avisar_membros(p_id);
  delete from public.participantes_pasta where pasta_id=p_id and perfil_id=p_perfil;
  if not found then return; end if;
  update public.quadros set pasta_id=null,revisao=revisao+1,ultima_operacao_id=gen_random_uuid()
    where pasta_id=p_id and proprietario_id=p_perfil;
  -- Novas épocas: canais que a pessoa já tinha aberto não recebem mais nada.
  perform realtime.send('{}'::jsonb,'refresh','drawly:'||q.id::text||':'||q.canal_versao::text,true)
    from public.quadros q where q.pasta_id=p_id and q.colaborativo;
  update public.quadros set canal_versao=gen_random_uuid() where pasta_id=p_id;
  update public.pastas set canal_versao=gen_random_uuid() where id=p_id;
end;
$$;

create or replace function public.renomear_pasta(p_id uuid,p_nome text) returns public.pastas
language plpgsql security definer set search_path = '' as $$
declare v public.pastas;
begin
  update public.pastas set nome=btrim(p_nome) where id=p_id and proprietario_id=auth.uid() returning * into v;
  if not found then raise exception 'Pasta não acessível' using errcode='42501'; end if;
  perform public.drawly_avisar_membros(p_id);
  return v;
end;
$$;
create or replace function public.excluir_pasta(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.pastas where id=p_id and proprietario_id=auth.uid() for update;
  if not found then raise exception 'Pasta não acessível' using errcode='42501'; end if;
  perform public.drawly_avisar_membros(p_id);
  update public.quadros set pasta_id=null,revisao=revisao+1,ultima_operacao_id=gen_random_uuid() where pasta_id=p_id;
  delete from public.pastas where id=p_id;
end;
$$;
create or replace function public.criar_quadro(p_id uuid,p_titulo text,p_operacao_id uuid,p_pasta_id uuid default null) returns public.quadros
language plpgsql security definer set search_path = '' as $$
declare v public.quadros;
begin
  if auth.uid() is null then raise exception 'Autenticação necessária' using errcode='42501'; end if;
  insert into public.quadros(id,proprietario_id,pasta_id,titulo,ultima_operacao_id)
    values(p_id,auth.uid(),p_pasta_id,btrim(p_titulo),p_operacao_id) on conflict(id) do nothing;
  select * into v from public.quadros where id=p_id and proprietario_id=auth.uid();
  if not found then raise exception 'Quadro não acessível' using errcode='42501'; end if;
  return v;
end;
$$;
create or replace function public.atualizar_quadro(p_id uuid,p_revisao bigint,p_operacao_id uuid,p_titulo text,p_pasta_id uuid default null) returns public.quadros
language plpgsql security definer set search_path = '' as $$
declare v public.quadros;
begin
  select * into v from public.quadros where id=p_id and proprietario_id=auth.uid() for update;
  if not found then raise exception 'Quadro não acessível' using errcode='42501'; end if;
  if v.estado <> 'ativo' then raise exception 'Quadro em exclusão' using errcode='22023'; end if;
  if v.ultima_operacao_id=p_operacao_id then return v; end if;
  if p_revisao is null or v.revisao<>p_revisao then raise exception 'Conflito de revisão' using errcode='40001'; end if;
  update public.quadros set titulo=btrim(p_titulo),pasta_id=p_pasta_id,revisao=revisao+1,ultima_operacao_id=p_operacao_id
    where id=p_id returning * into v;
  return v;
end;
$$;

create or replace function public.drawly_sala(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare acesso text; v public.quadros; membros jsonb;
begin
  acesso:=public.drawly_permissao(p_id);
  if acesso is null then raise exception 'Acesso revogado ou quadro não acessível' using errcode='42501'; end if;
  select * into v from public.quadros where id=p_id;
  with da_pasta as (
    select proprietario_id id from public.pastas where id=v.pasta_id
    union select perfil_id from public.participantes_pasta where pasta_id=v.pasta_id
  )
  select jsonb_agg(jsonb_build_object('id',p.id,'nome',p.nome_exibicao,'pela_pasta',d.id is not null,
    'permissao',case when p.id=v.proprietario_id then 'proprietario' when d.id is not null then 'editor' else a.permissao end)) into membros
    from public.perfis p left join da_pasta d on d.id=p.id
    left join public.participantes_quadro a on a.quadro_id=p_id and a.perfil_id=p.id
    where p.id=v.proprietario_id or d.id is not null or a.perfil_id is not null;
  return jsonb_build_object('permissao',acesso,'colaborativo',v.colaborativo,'canal_versao',v.canal_versao,'participantes',membros);
end;
$$;

-- Canais de pasta: presença dos membros. Canal de perfil: somente avisos ao próprio usuário.
create or replace function public.drawly_canal_permitido(p_topico text,p_escrita boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
 select case
   when p_topico like 'drawly-perfil:%' then not p_escrita and p_topico='drawly-perfil:'||auth.uid()::text
   when p_topico like 'drawly-pasta:%' then not p_escrita and exists(select 1 from public.pastas f
     where p_topico='drawly-pasta:'||f.id::text||':'||f.canal_versao::text and public.drawly_pasta_permitida(f.id))
   else exists(select 1 from public.quadros q where q.colaborativo and q.estado='ativo'
     and p_topico='drawly:'||q.id::text||':'||q.canal_versao::text
     and case when p_escrita then public.drawly_permissao(q.id) in ('proprietario','editor') else public.drawly_permissao(q.id) is not null end)
 end
$$;

-- Administração: executar no SQL Editor. Devolve uma senha temporária e encerra as sessões abertas.
--   select public.drawly_redefinir_senha('pessoa@exemplo.com');
create function public.drawly_redefinir_senha(p_email text) returns text
language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_senha text:=rtrim(regexp_replace(encode(extensions.gen_random_bytes(8),'hex'),'(.{4})','\1-','g'),'-');
begin
  update auth.users set encrypted_password=extensions.crypt(v_senha,extensions.gen_salt('bf',10)),updated_at=now()
    where lower(email)=lower(btrim(p_email)) returning id into v_id;
  if v_id is null then raise exception 'Nenhuma conta com este e-mail' using errcode='22023'; end if;
  delete from auth.sessions where user_id=v_id;
  return v_senha;
end;
$$;

revoke all on function public.drawly_pasta_permitida(uuid),public.drawly_avisar_pasta(uuid),public.drawly_avisar_membros(uuid),
  public.drawly_quadro_na_pasta(),public.drawly_quadro_avisar(),public.drawly_pastas_compartilhadas(),
  public.drawly_pasta_adicionar(uuid,text),public.drawly_pasta_remover(uuid,uuid),public.drawly_redefinir_senha(text)
  from public,anon,authenticated,service_role;
grant execute on function public.drawly_pasta_permitida(uuid),public.drawly_pastas_compartilhadas(),
  public.drawly_pasta_adicionar(uuid,text),public.drawly_pasta_remover(uuid,uuid) to authenticated;
commit;
