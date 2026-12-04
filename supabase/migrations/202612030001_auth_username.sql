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
