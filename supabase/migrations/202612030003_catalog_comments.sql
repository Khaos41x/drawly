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
