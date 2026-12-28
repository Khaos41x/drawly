# Dicionário de dados — Drawly

Fonte: catálogo aplicado no Supabase dedicado. Credenciais ficam em auth.users (schema externo gerenciado). PK = chave primária; FK = chave estrangeira.

## arquivos_quadro

| Coluna | Tipo | Nulo | Links para | Comentários |
|---|---|---|---|---|
| quadro_id | uuid | Não | public.quadros.id | PK composta; FK. Quadro a que pertence o arquivo; também determina proprietário e caminho Storage. |
| file_id | text | Não | — | PK composta. Identificador nativo referenciado pelos elementos de imagem; PK composta com quadro_id. |
| sha256 | text | Não | — | SHA-256 hexadecimal dos bytes; objeto usa proprietário/quadro/hash como caminho. |
| mime_type | text | Não | — | Tipo MIME de imagem aceito pelo produto e pelo bucket. |
| tamanho_bytes | bigint | Não | — | Tamanho do arquivo em bytes, entre 1 byte e 10 MiB. |
| criado_nativo | bigint | Não | — | Timestamp em milissegundos do BinaryFileData.created, preservado na exportação. |
| criado_em | timestamp with time zone | Não | — | Data/hora UTC do registro no banco. Padrão: now(). |

Restrições:
- arquivos_quadro_criado_nativo_check: CHECK ((criado_nativo >= 0))
- arquivos_quadro_file_id_check: CHECK (((char_length(file_id) >= 1) AND (char_length(file_id) <= 128)))
- arquivos_quadro_mime_type_check: CHECK ((mime_type = ANY (ARRAY['image/png'::text, 'image/jpeg'::text, 'image/webp'::text, 'image/gif'::text, 'image/svg+xml'::text, 'image/avif'::text])))
- arquivos_quadro_pkey: PRIMARY KEY (quadro_id, file_id)
- arquivos_quadro_quadro_id_fkey: FOREIGN KEY (quadro_id) REFERENCES quadros(id) ON DELETE CASCADE
- arquivos_quadro_sha256_check: CHECK ((sha256 ~ '^[0-9a-f]{64}$'::text))
- arquivos_quadro_tamanho_bytes_check: CHECK (((tamanho_bytes >= 1) AND (tamanho_bytes <= 10485760)))

## convites_quadro

| Coluna | Tipo | Nulo | Links para | Comentários |
|---|---|---|---|---|
| id | uuid | Não | — | PK. Identificador único do convite. Padrão: gen_random_uuid(). |
| quadro_id | uuid | Não | public.quadros.id | FK. Quadro a que o convite concede acesso. |
| token_hash | text | Não | — | Hash SHA-256 único do token aleatório de 256 bits; segredo original não é armazenado. |
| permissao | text | Não | — | Permissão editor ou visualizador concedida na aceitação inicial. |
| criado_por | uuid | Não | public.perfis.id | FK. Perfil proprietário que criou o convite. |
| criado_em | timestamp with time zone | Não | — | Data/hora UTC de criação do convite. Padrão: now(). |
| expira_em | timestamp with time zone | Não | — | Expiração obrigatoriamente posterior à criação; 24 horas por padrão. Padrão: (now() + '24:00:00'::interval). |
| revogado | boolean | Não | — | Impede novas aceitações; não substitui a revogação de participantes já aceitos. Padrão: false. |
| aceito_por | uuid | Sim | public.perfis.id | FK. Perfil que utilizou o convite; nulo enquanto pendente. |
| aceito_em | timestamp with time zone | Sim | — | Data/hora da aceitação; preenchida junto com aceito_por. |

Restrições:
- convites_quadro_aceito_por_fkey: FOREIGN KEY (aceito_por) REFERENCES perfis(id) ON DELETE RESTRICT
- convites_quadro_check: CHECK ((expira_em > criado_em))
- convites_quadro_check1: CHECK (((aceito_por IS NULL) = (aceito_em IS NULL)))
- convites_quadro_criado_por_fkey: FOREIGN KEY (criado_por) REFERENCES perfis(id) ON DELETE RESTRICT
- convites_quadro_permissao_check: CHECK ((permissao = ANY (ARRAY['editor'::text, 'visualizador'::text])))
- convites_quadro_pkey: PRIMARY KEY (id)
- convites_quadro_quadro_id_fkey: FOREIGN KEY (quadro_id) REFERENCES quadros(id) ON DELETE CASCADE
- convites_quadro_token_hash_check: CHECK ((token_hash ~ '^[0-9a-f]{64}$'::text))
- convites_quadro_token_hash_key: UNIQUE (token_hash)

## participantes_quadro

| Coluna | Tipo | Nulo | Links para | Comentários |
|---|---|---|---|---|
| quadro_id | uuid | Não | public.quadros.id | PK composta; FK. Quadro compartilhado; PK composta e FK para quadros.id. |
| perfil_id | uuid | Não | public.perfis.id | FK; PK composta. Perfil convidado; PK composta e FK para perfis.id. |
| permissao | text | Não | — | editor pode editar; visualizador somente lê. Proprietário é definido no quadro. |
| criado_em | timestamp with time zone | Não | — | Data/hora UTC de concessão do acesso. Padrão: now(). |

Restrições:
- participantes_quadro_perfil_id_fkey: FOREIGN KEY (perfil_id) REFERENCES perfis(id) ON DELETE RESTRICT
- participantes_quadro_permissao_check: CHECK ((permissao = ANY (ARRAY['editor'::text, 'visualizador'::text])))
- participantes_quadro_pkey: PRIMARY KEY (quadro_id, perfil_id)
- participantes_quadro_quadro_id_fkey: FOREIGN KEY (quadro_id) REFERENCES quadros(id) ON DELETE CASCADE

## convites_pasta

Acrescentada em 15/12/2026 (migration 202612150002).

| Coluna | Tipo | Nulo | Links para | Comentários |
|---|---|---|---|---|
| pasta_id | uuid | Não | public.pastas.id | FK; PK. Space convidado. |
| codigo | text | Não | — | Código único do link, 24 caracteres hexadecimais. |
| criado_em | timestamp with time zone | Não | — | Data/hora UTC do link atual. Padrão: now(). |

## participantes_pasta

Acrescentada em 15/12/2026 (migration 202612150001).

| Coluna | Tipo | Nulo | Links para | Comentários |
|---|---|---|---|---|
| pasta_id | uuid | Não | public.pastas.id | FK; PK composta. Pasta compartilhada. |
| perfil_id | uuid | Não | public.perfis.id | FK; PK composta. Pessoa adicionada pelo dono da pasta. |
| criado_em | timestamp with time zone | Não | — | Data/hora UTC da inclusão. Padrão: now(). |

## pastas

| Coluna | Tipo | Nulo | Links para | Comentários |
|---|---|---|---|---|
| id | uuid | Não | — | PK. Identificador UUID da pasta. Padrão: gen_random_uuid(). |
| proprietario_id | uuid | Não | public.perfis.id | FK. Perfil proprietário imutável da pasta. |
| nome | character varying(100) | Não | — | Nome de 1 a 100 caracteres, único por proprietário sem diferenciar maiúsculas. |
| criado_em | timestamp with time zone | Não | — | Data/hora UTC de criação, atribuída pelo banco. Padrão: now(). |
| atualizado_em | timestamp with time zone | Não | — | Data/hora UTC da última alteração, atualizada por trigger. Padrão: now(). |
| canal_versao | uuid | Não | — | Época do canal privado da pasta; trocada quando alguém sai. Padrão: gen_random_uuid(). |

Restrições:
- pastas_id_proprietario_unique: UNIQUE (id, proprietario_id)
- pastas_nome_check: CHECK ((((nome)::text = btrim((nome)::text)) AND ((char_length((nome)::text) >= 1) AND (char_length((nome)::text) <= 100))))
- pastas_pkey: PRIMARY KEY (id)
- pastas_proprietario_id_fkey: FOREIGN KEY (proprietario_id) REFERENCES perfis(id) ON DELETE RESTRICT

## perfis

| Coluna | Tipo | Nulo | Links para | Comentários |
|---|---|---|---|---|
| id | uuid | Não | auth.users.id | FK; PK. Identificador do perfil, também FK para auth.users.id; credenciais permanecem no Auth. |
| nome_exibicao | character varying(100) | Não | — | Nome de apresentação, sem espaços externos, entre 1 e 100 caracteres. |
| criado_em | timestamp with time zone | Não | — | Data/hora UTC de criação, atribuída pelo banco. Padrão: now(). |
| atualizado_em | timestamp with time zone | Não | — | Data/hora UTC da última alteração, atualizada por trigger. Padrão: now(). |
| username | character varying(30) | Sim | — | Nome de usuário opcional e único, em minúsculas; obrigatório no cadastro convencional da interface. Perfis anteriores são preservados. |

Restrições:
- perfis_id_fkey: FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE RESTRICT
- perfis_nome_exibicao_check: CHECK ((((nome_exibicao)::text = btrim((nome_exibicao)::text)) AND ((char_length((nome_exibicao)::text) >= 1) AND (char_length((nome_exibicao)::text) <= 100))))
- perfis_pkey: PRIMARY KEY (id)
- perfis_username_check: CHECK (((username IS NULL) OR ((username)::text ~ '^[a-z0-9_]{3,30}$'::text)))

## quadros

| Coluna | Tipo | Nulo | Links para | Comentários |
|---|---|---|---|---|
| id | uuid | Não | — | PK. Identificador UUID do quadro; pode ser gerado pelo cliente para repetir criação. Padrão: gen_random_uuid(). |
| proprietario_id | uuid | Não | public.perfis.id | FK. Perfil proprietário imutável. |
| pasta_id | uuid | Sim | public.pastas.id | FK. Pasta opcional, própria ou compartilhada com o proprietário do quadro (trigger); NULL representa a raiz. |
| titulo | character varying(200) | Não | — | Título de 1 a 200 caracteres, sem espaços externos; pode repetir. |
| conteudo | jsonb | Não | — | Envelope JSONB nativo sem files/dataURL; imagens ficam no Storage e em arquivos_quadro. Padrão: '{"type": "excalidraw", "source": "excalidraw-cloud", "version": 2, "appState": {}, "elements": []}'::jsonb. |
| revisao | bigint | Não | — | Contador não negativo incrementado a cada mutação; impede sobrescrita por versão antiga. Padrão: 0. |
| ultima_operacao_id | uuid | Não | — | UUID da última operação confirmada, usado para reconhecer repetição imediata. |
| estado | text | Não | — | ativo permite edição; excluindo bloqueia escrita e permite remoção dos binários. Padrão: 'ativo'::text. |
| criado_em | timestamp with time zone | Não | — | Data/hora UTC de criação, atribuída pelo banco. Padrão: now(). |
| atualizado_em | timestamp with time zone | Não | — | Data/hora UTC da última alteração, atualizada por trigger. Padrão: now(). |
| colaborativo | boolean | Não | — | Ativado explicitamente por proprietário; quadros pessoais mantêm CAS original. Padrão: false. |
| canal_versao | uuid | Não | — | Época imprevisível do canal privado; rotacionada a cada alteração de permissão. Padrão: gen_random_uuid(). |

Restrições:
- quadros_conteudo_formato_check: CHECK (((jsonb_typeof(conteudo) = 'object'::text) AND (conteudo ?& ARRAY['type'::text, 'version'::text, 'source'::text, 'elements'::text, 'appState'::text]) AND (jsonb_typeof((conteudo -> 'type'::text)) = 'string'::text) AND ((conteudo ->> 'type'::text) = 'excalidraw'::text) AND (jsonb_typeof((conteudo -> 'version'::text)) = 'number'::text) AND (jsonb_typeof((conteudo -> 'source'::text)) = 'string'::text) AND (jsonb_typeof((conteudo -> 'elements'::text)) = 'array'::text) AND (jsonb_typeof((conteudo -> 'appState'::text)) = 'object'::text) AND (NOT (conteudo ? 'files'::text)) AND (octet_length((conteudo)::text) <= 5242880)))
- quadros_estado_check: CHECK ((estado = ANY (ARRAY['ativo'::text, 'excluindo'::text])))
- quadros_pasta_fk: FOREIGN KEY (pasta_id) REFERENCES pastas(id) ON DELETE RESTRICT
- quadros_pkey: PRIMARY KEY (id)
- quadros_proprietario_id_fkey: FOREIGN KEY (proprietario_id) REFERENCES perfis(id) ON DELETE RESTRICT
- quadros_revisao_check: CHECK ((revisao >= 0))
- quadros_titulo_check: CHECK ((((titulo)::text = btrim((titulo)::text)) AND ((char_length((titulo)::text) >= 1) AND (char_length((titulo)::text) <= 200))))

## amizades, convites_amizade, estudos e timers_pasta

Acrescentadas em 16/12/2026 (migration 202612160001), com a descrição de cada coluna em `comment on column`. Nenhuma tem acesso direto pela API. `amizades` guarda uma linha por par, pendente enquanto `aceita_em` é nulo. `convites_amizade` guarda o link atual de cada pessoa. `estudos` guarda períodos medidos pelo relógio do servidor, no máximo um aberto por pessoa. `timers_pasta` guarda o último estado do timer em grupo de cada Space.

## paginas_publicas

Acrescentada em 29/12/2026 (migration 202612290001), junto com a coluna `perfis.rosto`. Uma linha por quadro publicado, com o código do link, o que ele mostra e a cópia do conteúdo naquele momento. Some com o quadro e quando o dono desliga o link. Sem acesso direto pela API.
