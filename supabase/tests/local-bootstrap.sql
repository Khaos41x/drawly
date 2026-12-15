-- SOMENTE testes locais PGlite. NÃO aplicar em Supabase: auth/storage são gerenciados.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz default now(),encrypted_password text,updated_at timestamptz,raw_user_meta_data jsonb not null default '{}');
create table auth.sessions(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id));
create schema extensions;
create extension pgcrypto schema extensions;
create function auth.uid() returns uuid language sql stable set search_path='' as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
grant usage on schema auth to anon,authenticated;
grant execute on function auth.uid() to anon,authenticated;
create schema storage;
create table storage.buckets(id text primary key,name text not null,public boolean not null default false,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text not null references storage.buckets(id),name text not null,metadata jsonb,unique(bucket_id,name));
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant select,insert,update,delete on storage.objects to authenticated;

-- Contrato Realtime substituto exclusivo do PostgreSQL local.
create schema realtime;
create table realtime.messages(id bigserial primary key,topic text,extension text,payload jsonb,event text,private boolean);
alter table realtime.messages enable row level security;
create function realtime.topic() returns text language sql stable as $$ select current_setting('realtime.topic',true) $$;
create function realtime.send(payload jsonb,event text,topic text,private boolean default true) returns void language sql security definer as $$
 insert into realtime.messages(topic,extension,payload,event,private) values(topic,'broadcast',payload,event,private)
$$;
grant usage on schema realtime to authenticated;
grant select,insert on realtime.messages to authenticated;
grant usage on sequence realtime.messages_id_seq to authenticated;
