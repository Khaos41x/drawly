-- Incremental: amizades, tempo de estudo com ranking entre amigos e timer em grupo do Space.
begin;
create table public.amizades (
  solicitante_id uuid not null references public.perfis(id) on delete cascade,
  destinatario_id uuid not null references public.perfis(id) on delete cascade,
  aceita_em timestamptz,
  criado_em timestamptz not null default now(),
  primary key(solicitante_id,destinatario_id),
  check(solicitante_id<>destinatario_id)
);
create unique index amizades_par_unico on public.amizades(least(solicitante_id,destinatario_id),greatest(solicitante_id,destinatario_id));
create index amizades_destinatario_idx on public.amizades(destinatario_id);
comment on table public.amizades is 'Pedido ou amizade entre duas pessoas; uma única linha por par.';
comment on column public.amizades.solicitante_id is 'Quem pediu ou abriu o link; PK composta e FK para perfis.id.';
comment on column public.amizades.destinatario_id is 'Quem recebeu o pedido ou é dono do link; PK composta e FK para perfis.id.';
comment on column public.amizades.aceita_em is 'Data/hora UTC do aceite; NULL enquanto o pedido está pendente.';
comment on column public.amizades.criado_em is 'Data/hora UTC do pedido.';

create table public.convites_amizade (
  perfil_id uuid primary key references public.perfis(id) on delete cascade,
  codigo text not null unique check(codigo ~ '^[0-9a-f]{24}$'),
  criado_em timestamptz not null default now()
);
comment on table public.convites_amizade is 'Link de amizade atual de cada pessoa.';
comment on column public.convites_amizade.perfil_id is 'Dono do link; PK e FK para perfis.id.';
comment on column public.convites_amizade.codigo is 'Código aleatório de 96 bits do link; legível somente pelas funções.';
comment on column public.convites_amizade.criado_em is 'Data/hora UTC de criação do link atual.';

create table public.estudos (
  id uuid primary key default gen_random_uuid(),
  perfil_id uuid not null references public.perfis(id) on delete cascade,
  inicio timestamptz not null default now(),
  fim timestamptz not null default now(),
  aberto boolean not null default true,
  check(fim>=inicio)
);
create unique index estudos_um_aberto on public.estudos(perfil_id) where aberto;
create index estudos_perfil_fim_idx on public.estudos(perfil_id,fim);
comment on table public.estudos is 'Períodos de estudo medidos pelo relógio do servidor.';
comment on column public.estudos.id is 'Identificador do período; PK.';
comment on column public.estudos.perfil_id is 'Quem estudou; FK para perfis.id.';
comment on column public.estudos.inicio is 'Data/hora UTC do primeiro sinal do timer.';
comment on column public.estudos.fim is 'Data/hora UTC do último sinal do timer.';
comment on column public.estudos.aberto is 'Verdadeiro enquanto o timer está contando; no máximo um por pessoa.';

create table public.timers_pasta (
  pasta_id uuid primary key references public.pastas(id) on delete cascade,
  autor_id uuid not null references public.perfis(id) on delete cascade,
  versao bigint not null default 1,
  modo text not null check(modo in('focus','timer')),
  ritmo smallint not null check(ritmo in(25,50)),
  fase text not null check(fase in('focus','pause')),
  rodada smallint not null check(rodada between 0 and 3),
  duracao_ms integer not null check(duracao_ms between 1000 and 86400000),
  ativo boolean not null,
  decorrido_ms integer not null check(decorrido_ms between 0 and 86400000),
  correndo_desde timestamptz
);
comment on table public.timers_pasta is 'Último estado do timer em grupo de cada Space.';
comment on column public.timers_pasta.pasta_id is 'Space do timer; PK e FK para pastas.id.';
comment on column public.timers_pasta.autor_id is 'Quem fez a última mudança; FK para perfis.id.';
comment on column public.timers_pasta.versao is 'Cresce a cada mudança, para ignorar estados antigos.';
comment on column public.timers_pasta.modo is 'focus (Pomodoro) ou timer.';
comment on column public.timers_pasta.ritmo is 'Minutos de foco do Pomodoro: 25 ou 50.';
comment on column public.timers_pasta.fase is 'Foco ou pausa no momento da mudança.';
comment on column public.timers_pasta.rodada is 'Focos concluídos no ciclo, de 0 a 3.';
comment on column public.timers_pasta.duracao_ms is 'Duração do modo timer em milissegundos.';
comment on column public.timers_pasta.ativo is 'Verdadeiro se foi iniciado, mesmo em espera.';
comment on column public.timers_pasta.decorrido_ms is 'Milissegundos contados antes de correndo_desde.';
comment on column public.timers_pasta.correndo_desde is 'Data/hora UTC em que voltou a contar; NULL em espera.';

-- Nenhum acesso direto: tudo passa pelas funções abaixo.
alter table public.amizades enable row level security;
alter table public.convites_amizade enable row level security;
alter table public.estudos enable row level security;
alter table public.timers_pasta enable row level security;
revoke all on public.amizades,public.convites_amizade,public.estudos,public.timers_pasta from anon,authenticated;

create function public.drawly_amigos_de(p_id uuid) returns setof uuid
language sql stable security definer set search_path='' as $$
  select case when solicitante_id=p_id then destinatario_id else solicitante_id end
  from public.amizades where aceita_em is not null and p_id in(solicitante_id,destinatario_id)
$$;
create function public.drawly_colegas_de(p_id uuid) returns setof uuid
language sql stable security definer set search_path='' as $$
  with pessoas as (
    select id pasta_id,proprietario_id perfil_id from public.pastas
    union all select pasta_id,perfil_id from public.participantes_pasta
  )
  select distinct o.perfil_id from pessoas e join pessoas o using(pasta_id) where e.perfil_id=p_id and o.perfil_id<>p_id
$$;
create function public.drawly_avisar_amizade(p_id uuid) returns void
language sql security definer set search_path='' as $$
  select realtime.send('{}'::jsonb,'amigos','drawly-perfil:'||p_id::text,true)
$$;

create function public.drawly_amizade_firmar(p_solicitante uuid,p_destinatario uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if exists(select 1 from public.drawly_amigos_de(p_solicitante) a where a=p_destinatario) then return; end if;
  if (select count(*) from public.drawly_amigos_de(p_solicitante))>=100
    or (select count(*) from public.drawly_amigos_de(p_destinatario))>=100 then
    raise exception 'Cada pessoa pode ter até cem amigos.' using errcode='22023'; end if;
  insert into public.amizades(solicitante_id,destinatario_id,aceita_em) values(p_solicitante,p_destinatario,now())
    on conflict(least(solicitante_id,destinatario_id),greatest(solicitante_id,destinatario_id)) do update set aceita_em=now();
  perform public.drawly_avisar_amizade(p_solicitante);
  perform public.drawly_avisar_amizade(p_destinatario);
end;
$$;

create function public.drawly_amizade_link(p_novo boolean default false) returns text
language plpgsql security definer set search_path='' as $$
declare v_codigo text;
begin
  if auth.uid() is null then raise exception 'Autenticação necessária' using errcode='42501'; end if;
  if p_novo then delete from public.convites_amizade where perfil_id=auth.uid(); end if;
  insert into public.convites_amizade(perfil_id,codigo) values(auth.uid(),encode(extensions.gen_random_bytes(12),'hex'))
    on conflict(perfil_id) do nothing;
  select codigo into v_codigo from public.convites_amizade where perfil_id=auth.uid();
  return v_codigo;
end;
$$;
-- Aberta a visitantes: quem tem o código vê somente o nome de quem convida.
create function public.drawly_amizade_convite(p_codigo text) returns text
language sql stable security definer set search_path='' as $$
  select p.nome_exibicao from public.convites_amizade c join public.perfis p on p.id=c.perfil_id where c.codigo=p_codigo
$$;
create function public.drawly_amizade_entrar(p_codigo text) returns void
language plpgsql security definer set search_path='' as $$
declare v_dono uuid;
begin
  if auth.uid() is null then raise exception 'Autenticação necessária' using errcode='42501'; end if;
  select perfil_id into v_dono from public.convites_amizade where codigo=p_codigo for share;
  if not found then raise exception 'Este link não vale mais. Peça um novo a quem convidou você.' using errcode='22023'; end if;
  if v_dono=auth.uid() then raise exception 'Este é o seu próprio link. Envie para um amigo.' using errcode='22023'; end if;
  perform public.drawly_amizade_firmar(auth.uid(),v_dono);
end;
$$;

-- Pede amizade a quem divide um Space comigo, ou aceita o pedido que a pessoa já fez.
create function public.drawly_amizade_pedir(p_perfil uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Autenticação necessária' using errcode='42501'; end if;
  perform 1 from public.amizades where solicitante_id=p_perfil and destinatario_id=auth.uid() for update;
  if found then perform public.drawly_amizade_firmar(p_perfil,auth.uid()); return; end if;
  if not exists(select 1 from public.drawly_colegas_de(auth.uid()) c where c=p_perfil) then
    raise exception 'Envie seu link de amizade para esta pessoa.' using errcode='42501'; end if;
  insert into public.amizades(solicitante_id,destinatario_id) values(auth.uid(),p_perfil) on conflict do nothing;
  if found then perform public.drawly_avisar_amizade(p_perfil); end if;
end;
$$;
-- Recusa, cancela ou desfaz. Depois de desfeita, o link antigo não traz a pessoa de volta.
create function public.drawly_amizade_remover(p_perfil uuid) returns void
language plpgsql security definer set search_path='' as $$
declare v_aceita timestamptz;
begin
  delete from public.amizades where (solicitante_id=auth.uid() and destinatario_id=p_perfil)
    or (solicitante_id=p_perfil and destinatario_id=auth.uid()) returning aceita_em into v_aceita;
  if not found then return; end if;
  if v_aceita is not null then
    update public.convites_amizade set codigo=encode(extensions.gen_random_bytes(12),'hex'),criado_em=now() where perfil_id=auth.uid();
  end if;
  perform public.drawly_avisar_amizade(p_perfil);
end;
$$;

-- O cliente só diz se o timer está contando; as horas são sempre do servidor.
-- Cinco minutos sem sinal encerram o período no último sinal recebido.
create function public.drawly_estudo_marcar(p_ativo boolean) returns void
language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_fim timestamptz; v_segue boolean:=false; v_novo boolean:=false;
begin
  if auth.uid() is null then raise exception 'Autenticação necessária' using errcode='42501'; end if;
  select id,fim into v_id,v_fim from public.estudos where perfil_id=auth.uid() and aberto for update;
  if found then
    v_segue:=v_fim>now()-interval '5 minutes';
    update public.estudos set fim=case when v_segue then greatest(fim,now()) else fim end,aberto=v_segue and p_ativo where id=v_id;
  end if;
  if p_ativo and not v_segue then
    insert into public.estudos(perfil_id) values(auth.uid()) on conflict do nothing;
    v_novo:=true;
  end if;
  if v_novo or (v_id is not null and not p_ativo) then
    perform public.drawly_avisar_amizade(a) from public.drawly_amigos_de(auth.uid()) a;
  end if;
end;
$$;

-- O dia e a semana viram à meia-noite de Brasília para todos, para o ranking ser o mesmo.
create function public.drawly_amigos(p_periodo text default 'hoje') returns jsonb
language sql stable security definer set search_path='' as $$
  with corte as (
    select case p_periodo
      when 'hoje' then date_trunc('day',now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'
      when 'semana' then date_trunc('week',now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'
      else '-infinity'::timestamptz end em
  ), amigos as (select a id from public.drawly_amigos_de(auth.uid()) a),
  ranking as (
    select p.id,p.nome_exibicao nome,
      coalesce(sum(extract(epoch from e.ate-greatest(e.inicio,c.em))) filter(where e.ate>c.em),0)::int segundos,
      coalesce(bool_or(e.agora),false) estudando
    from public.perfis p cross join corte c
    left join lateral (
      select s.inicio,s.agora,case when s.agora then now() else s.fim end ate
      from (select inicio,fim,aberto and fim>now()-interval '3 minutes' agora from public.estudos where perfil_id=p.id and fim>=c.em) s
    ) e on true
    where p.id=auth.uid() or p.id in(select id from amigos)
    group by p.id,p.nome_exibicao
  )
  select jsonb_build_object(
    'ranking',(select coalesce(jsonb_agg(r order by r.segundos desc,lower(r.nome)),'[]'::jsonb) from ranking r),
    'pedidos',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'nome',p.nome_exibicao) order by a.criado_em),'[]'::jsonb)
      from public.amizades a join public.perfis p on p.id=a.solicitante_id where a.destinatario_id=auth.uid() and a.aceita_em is null),
    'colegas',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'nome',p.nome_exibicao,'pedido',a.solicitante_id is not null) order by lower(p.nome_exibicao)),'[]'::jsonb)
      from public.perfis p left join public.amizades a on a.solicitante_id=auth.uid() and a.destinatario_id=p.id
      where (p.id in(select public.drawly_colegas_de(auth.uid())) or a.solicitante_id is not null)
        and p.id not in(select id from amigos)
        and not exists(select 1 from public.amizades r where r.solicitante_id=p.id and r.destinatario_id=auth.uid()))
  )
$$;

create function public.drawly_timer_definir(p_id uuid,p_modo text,p_ritmo int,p_fase text,p_rodada int,p_duracao_ms int,
  p_ativo boolean,p_decorrido_ms int,p_correndo boolean) returns bigint
language plpgsql security definer set search_path='' as $$
declare v_versao bigint;
begin
  if not public.drawly_pasta_permitida(p_id) then raise exception 'Space não acessível' using errcode='42501'; end if;
  insert into public.timers_pasta as t(pasta_id,autor_id,modo,ritmo,fase,rodada,duracao_ms,ativo,decorrido_ms,correndo_desde)
    values(p_id,auth.uid(),p_modo,p_ritmo,p_fase,p_rodada,p_duracao_ms,p_ativo,p_decorrido_ms,case when p_correndo then now() end)
  on conflict(pasta_id) do update set versao=t.versao+1,autor_id=excluded.autor_id,modo=excluded.modo,ritmo=excluded.ritmo,
    fase=excluded.fase,rodada=excluded.rodada,duracao_ms=excluded.duracao_ms,ativo=excluded.ativo,
    decorrido_ms=excluded.decorrido_ms,correndo_desde=excluded.correndo_desde
  returning versao into v_versao;
  perform realtime.send('{}'::jsonb,'timer','drawly-pasta:'||id::text||':'||canal_versao::text,true) from public.pastas where id=p_id;
  return v_versao;
end;
$$;
-- Devolve o tempo já contado em vez de horários, para o relógio de cada computador não importar.
create function public.drawly_timers() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('pasta',t.pasta_id,'autor',t.autor_id,'nome',p.nome_exibicao,'versao',t.versao,
    'modo',t.modo,'ritmo',t.ritmo,'fase',t.fase,'rodada',t.rodada,'duracao_ms',t.duracao_ms,'ativo',t.ativo,
    'correndo',t.correndo_desde is not null,
    'decorrido_ms',t.decorrido_ms+coalesce(floor(extract(epoch from now()-t.correndo_desde)*1000),0))),'[]'::jsonb)
  from public.timers_pasta t join public.perfis p on p.id=t.autor_id where public.drawly_pasta_permitida(t.pasta_id)
$$;

revoke all on function public.drawly_amigos_de(uuid),public.drawly_colegas_de(uuid),public.drawly_avisar_amizade(uuid),
  public.drawly_amizade_firmar(uuid,uuid),public.drawly_amizade_link(boolean),public.drawly_amizade_convite(text),
  public.drawly_amizade_entrar(text),public.drawly_amizade_pedir(uuid),public.drawly_amizade_remover(uuid),
  public.drawly_estudo_marcar(boolean),public.drawly_amigos(text),public.drawly_timers(),
  public.drawly_timer_definir(uuid,text,int,text,int,int,boolean,int,boolean) from public,anon,authenticated,service_role;
grant execute on function public.drawly_amizade_link(boolean),public.drawly_amizade_entrar(text),public.drawly_amizade_pedir(uuid),
  public.drawly_amizade_remover(uuid),public.drawly_estudo_marcar(boolean),public.drawly_amigos(text),public.drawly_timers(),
  public.drawly_timer_definir(uuid,text,int,text,int,int,boolean,int,boolean) to authenticated;
grant execute on function public.drawly_amizade_convite(text) to anon,authenticated;
commit;
