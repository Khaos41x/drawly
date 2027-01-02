-- Drawly 4.3: o Otto também pensa com o opencode instalado no computador da pessoa.
begin;
alter table public.pedidos_ia drop constraint pedidos_ia_agente_check;
alter table public.pedidos_ia add constraint pedidos_ia_agente_check check(agente in('claude','codex','opencode','chave'));
comment on column public.pedidos_ia.agente is 'Quem atende: claude (Claude Code), codex ou opencode, no computador da pessoa, ou chave (API chamada pelo próprio navegador).';
commit;
