-- Incremental: Space é a pasta com link de convite. Quem abre o link e entra na conta vira participante.
begin;
create table public.convites_pasta (
  pasta_id uuid primary key references public.pastas(id) on delete cascade,
  codigo text not null unique check(codigo ~ '^[0-9a-f]{24}$'),
  criado_em timestamptz not null default now()
);
comment on table public.convites_pasta is 'Link de convite atual de cada Space; trocar o link substitui a linha.';
comment on column public.convites_pasta.pasta_id is 'Pasta convidada; PK e FK para pastas.id.';
comment on column public.convites_pasta.codigo is 'Código aleatório de 96 bits do link; legível somente pelas funções, para o dono copiar de novo.';
comment on column public.convites_pasta.criado_em is 'Data/hora UTC de criação do link atual.';
alter table public.convites_pasta enable row level security;
revoke all on public.convites_pasta from anon,authenticated;

create function public.drawly_space_link(p_id uuid,p_novo boolean default false) returns text
language plpgsql security definer set search_path='' as $$
declare v_codigo text;
begin
  perform 1 from public.pastas where id=p_id and proprietario_id=auth.uid() for update;
  if not found then raise exception 'Somente quem criou o Space pode convidar' using errcode='42501'; end if;
  if p_novo then delete from public.convites_pasta where pasta_id=p_id; end if;
  insert into public.convites_pasta(pasta_id,codigo) values(p_id,encode(extensions.gen_random_bytes(12),'hex'))
    on conflict(pasta_id) do nothing;
  select codigo into v_codigo from public.convites_pasta where pasta_id=p_id;
  return v_codigo;
end;
$$;

-- Aberta a visitantes: quem tem o código vê somente o nome do Space e de quem convida.
create function public.drawly_space_convite(p_codigo text) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('nome',f.nome,'dono',p.nome_exibicao)
  from public.convites_pasta c join public.pastas f on f.id=c.pasta_id join public.perfis p on p.id=f.proprietario_id
  where c.codigo=p_codigo
$$;

create function public.drawly_space_entrar(p_codigo text) returns uuid
language plpgsql security definer set search_path='' as $$
declare v_pasta uuid; v_dono uuid;
begin
  if auth.uid() is null then raise exception 'Autenticação necessária' using errcode='42501'; end if;
  select pasta_id into v_pasta from public.convites_pasta where codigo=p_codigo;
  select proprietario_id into v_dono from public.pastas where id=v_pasta for update;
  -- Relê sob o lock: o dono pode ter trocado o link nesse meio-tempo.
  if not found or not exists(select 1 from public.convites_pasta where pasta_id=v_pasta and codigo=p_codigo) then
    raise exception 'Este link não vale mais. Peça um novo a quem convidou você.' using errcode='22023'; end if;
  if v_dono=auth.uid() or exists(select 1 from public.participantes_pasta where pasta_id=v_pasta and perfil_id=auth.uid()) then
    return v_pasta; end if;
  if (select count(*) from public.participantes_pasta where pasta_id=v_pasta)>=9 then
    raise exception 'Este Space já tem dez pessoas, que é o limite.' using errcode='22023'; end if;
  insert into public.participantes_pasta(pasta_id,perfil_id) values(v_pasta,auth.uid());
  update public.quadros set colaborativo=true where pasta_id=v_pasta and not colaborativo;
  perform public.drawly_avisar_membros(v_pasta);
  return v_pasta;
end;
$$;

create or replace function public.drawly_pastas_compartilhadas() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'membros',(
      select jsonb_agg(jsonb_build_object('id',p.id,'nome',p.nome_exibicao,'dono',p.id=f.proprietario_id)
        order by p.id=f.proprietario_id desc,lower(p.nome_exibicao))
      from public.perfis p where p.id=f.proprietario_id
        or p.id in(select perfil_id from public.participantes_pasta where pasta_id=f.id)
    ))),'[]'::jsonb)
  from public.pastas f
  where public.drawly_pasta_permitida(f.id) and (exists(select 1 from public.participantes_pasta where pasta_id=f.id)
    or exists(select 1 from public.convites_pasta where pasta_id=f.id))
$$;

-- Quem foi removido pelo dono não volta pelo link antigo.
create function public.drawly_participante_removido() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is distinct from old.perfil_id then
    update public.convites_pasta set codigo=encode(extensions.gen_random_bytes(12),'hex'),criado_em=now() where pasta_id=old.pasta_id;
  end if;
  return null;
end;
$$;
create trigger participantes_pasta_removido after delete on public.participantes_pasta
  for each row execute function public.drawly_participante_removido();

drop function public.drawly_pasta_adicionar(uuid,text);
revoke all on function public.drawly_space_link(uuid,boolean),public.drawly_space_convite(text),
  public.drawly_space_entrar(text),public.drawly_participante_removido() from public,anon,authenticated,service_role;
grant execute on function public.drawly_space_link(uuid,boolean),public.drawly_space_entrar(text) to authenticated;
grant execute on function public.drawly_space_convite(text) to anon,authenticated;
commit;
