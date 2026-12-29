-- Drawly 0.4.2: o convite mais novo vale, e quem recebe sabe antes o que vai poder fazer.
begin;

create or replace function public.drawly_aceitar_convite(p_token text) returns uuid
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
    if not exists(select 1 from public.participantes_quadro where quadro_id=q.id and perfil_id=auth.uid())
      and (select count(*) from public.participantes_quadro where quadro_id=q.id)>=9 then
      raise exception 'Limite de dez participantes por quadro' using errcode='22023'; end if;
    -- O dono acabou de escolher esta permissão: ela vale também para quem já estava no quadro.
    insert into public.participantes_quadro(quadro_id,perfil_id,permissao) values(q.id,auth.uid(),c.permissao)
      on conflict(quadro_id,perfil_id) do update set permissao=excluded.permissao;
  end if;
  update public.convites_quadro set aceito_por=auth.uid(),aceito_em=now() where id=c.id;
  perform realtime.send('{}'::jsonb,'refresh','drawly:'||q.id::text||':'||q.canal_versao::text,true);
  update public.quadros set canal_versao=gen_random_uuid() where id=q.id;
  return q.id;
end;
$$;

-- Só quem tem o endereço secreto lê, e só o que a tela do convite mostra.
create function public.drawly_convite_ver(p_token text) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('titulo',q.titulo,'dono',p.nome_exibicao,'dono_id',p.id,'rosto',p.rosto,'permissao',
    -- Convite já aceito por esta pessoa: vale o acesso que ela tem hoje.
    case when c.aceito_por is null then c.permissao when public.drawly_permissao(q.id)='visualizador' then 'visualizador' else 'editor' end,
    'pelo_space',q.pasta_id is not null and public.drawly_pasta_permitida(q.pasta_id))
  from public.convites_quadro c join public.quadros q on q.id=c.quadro_id join public.perfis p on p.id=q.proprietario_id
  where auth.uid() is not null and c.token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex')
    and q.estado='ativo' and not c.revogado and c.expira_em>now() and (c.aceito_por is null or (c.aceito_por=auth.uid() and public.drawly_permissao(q.id) is not null))
$$;
revoke all on function public.drawly_convite_ver(text) from public,anon,authenticated,service_role;
grant execute on function public.drawly_convite_ver(text) to authenticated;

-- ---------- Otto: conversas guardadas por mais tempo, e só o que a tela do histórico usa
create or replace function public.drawly_ia_pedir(p_id uuid,p_quadro uuid,p_texto text,p_agente text,p_contexto jsonb default '{}'::jsonb) returns public.pedidos_ia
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
  delete from public.pedidos_ia where id in(select id from public.pedidos_ia where perfil_id=auth.uid() and situacao in('feito','erro','cancelado') order by criado_em desc offset 1000);
  perform public.drawly_ia_avisar(p_id);
  return v;
end;
$$;
create or replace function public.drawly_ia_atualizar(p_id uuid,p_situacao text,p_passos jsonb default null,p_resposta text default null,p_proposta jsonb default null) returns text
language plpgsql security definer set search_path='' as $$
declare v public.pedidos_ia;
begin
  select * into v from public.pedidos_ia where id=p_id and perfil_id=auth.uid() for update;
  if not found then raise exception 'Pedido não acessível' using errcode='42501'; end if;
  -- Cancelado continua cancelado: o computador descobre pela resposta e para.
  if v.situacao in('cancelado','feito','erro') then return v.situacao; end if;
  update public.pedidos_ia set situacao=p_situacao,passos=coalesce(p_passos,passos),resposta=coalesce(left(p_resposta,20000),resposta),
    proposta=case when p_situacao in('feito','erro','cancelado') then null else coalesce(p_proposta,proposta) end,
    contexto=case when p_situacao in('fila','fazendo') then contexto else contexto-'foto'-'aviso'-'conversa'-'visivel' end,atualizado_em=now() where id=p_id;
  perform public.drawly_ia_avisar(p_id);
  return p_situacao;
end;
$$;
comment on column public.pedidos_ia.contexto is 'Conversa a que o pedido pertence (papo), serviço, modelo, esforço, busca na web, peças selecionadas e repositório; só enquanto o pedido anda, também a conversa recente, a foto e o endereço do aviso no celular.';
create function public.drawly_ia_apagar_conversa(p_papo text) returns void
language sql security definer set search_path='' as $$
  delete from public.pedidos_ia where perfil_id=auth.uid() and situacao<>'fazendo' and (contexto->>'papo'=p_papo or id::text=p_papo)
$$;
revoke all on function public.drawly_ia_apagar_conversa(text) from public,anon,authenticated,service_role;
grant execute on function public.drawly_ia_apagar_conversa(text) to authenticated;
commit;
