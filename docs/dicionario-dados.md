# Dicionário de Dados

Fonte: docs/modelo/catalogo-local.json. local: schemas auth/storage substitutos; não é validação Supabase remoto.

## perfis

Perfil público mínimo vinculado à identidade gerenciada pelo Supabase Auth.

| Coluna | Tipo | Nulo | Comentários e relações |
|---|---|---|---|
| id | uuid | Não | Identificador do perfil, também FK para auth.users.id; credenciais permanecem no Auth. NOT NULL; obrigatório. FK: FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE RESTRICT. Chave primária. |
| nome_exibicao | character varying(100) | Não | Nome de apresentação, sem espaços externos, entre 1 e 100 caracteres. NOT NULL; obrigatório. |
| criado_em | timestamp with time zone | Não | Data/hora UTC de criação, atribuída pelo banco. NOT NULL; obrigatório. Padrão: now(). |
| atualizado_em | timestamp with time zone | Não | Data/hora UTC da última alteração, atualizada por trigger. NOT NULL; obrigatório. Padrão: now(). |

### Restrições

- `perfis_id_fkey`: `FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE RESTRICT`
- `perfis_nome_exibicao_check`: `CHECK ((((nome_exibicao)::text = btrim((nome_exibicao)::text)) AND ((char_length((nome_exibicao)::text) >= 1) AND (char_length((nome_exibicao)::text) <= 100))))`
- `perfis_pkey`: `PRIMARY KEY (id)`

- `perfis_pkey`: `CREATE UNIQUE INDEX perfis_pkey ON public.perfis USING btree (id)`

## pastas

Organização opcional de quadros de um proprietário, sem subpastas.

| Coluna | Tipo | Nulo | Comentários e relações |
|---|---|---|---|
| id | uuid | Não | Identificador UUID da pasta. NOT NULL; obrigatório. UNIQUE: id, proprietario_id. Chave primária. Padrão: gen_random_uuid(). |
| proprietario_id | uuid | Não | Perfil proprietário imutável da pasta. NOT NULL; obrigatório. UNIQUE: id, proprietario_id. FK: FOREIGN KEY (proprietario_id) REFERENCES perfis(id) ON DELETE RESTRICT. |
| nome | character varying(100) | Não | Nome de 1 a 100 caracteres, único por proprietário sem diferenciar maiúsculas. NOT NULL; obrigatório. |
| criado_em | timestamp with time zone | Não | Data/hora UTC de criação, atribuída pelo banco. NOT NULL; obrigatório. Padrão: now(). |
| atualizado_em | timestamp with time zone | Não | Data/hora UTC da última alteração, atualizada por trigger. NOT NULL; obrigatório. Padrão: now(). |

### Restrições

- `pastas_id_proprietario_unique`: `UNIQUE (id, proprietario_id)`
- `pastas_nome_check`: `CHECK ((((nome)::text = btrim((nome)::text)) AND ((char_length((nome)::text) >= 1) AND (char_length((nome)::text) <= 100))))`
- `pastas_pkey`: `PRIMARY KEY (id)`
- `pastas_proprietario_id_fkey`: `FOREIGN KEY (proprietario_id) REFERENCES perfis(id) ON DELETE RESTRICT`

- `pastas_id_proprietario_unique`: `CREATE UNIQUE INDEX pastas_id_proprietario_unique ON public.pastas USING btree (id, proprietario_id)`
- `pastas_nome_proprietario_unique`: `CREATE UNIQUE INDEX pastas_nome_proprietario_unique ON public.pastas USING btree (proprietario_id, lower(btrim((nome)::text)))`
- `pastas_pkey`: `CREATE UNIQUE INDEX pastas_pkey ON public.pastas USING btree (id)`

## quadros

Quadro privado com uma cena corrente nativa Excalidraw e revisão de concorrência.

| Coluna | Tipo | Nulo | Comentários e relações |
|---|---|---|---|
| id | uuid | Não | Identificador UUID do quadro; pode ser gerado pelo cliente para repetir criação. NOT NULL; obrigatório. Chave primária. Padrão: gen_random_uuid(). |
| proprietario_id | uuid | Não | Perfil proprietário imutável; participa da FK composta da pasta. NOT NULL; obrigatório. FK: FOREIGN KEY (pasta_id, proprietario_id) REFERENCES pastas(id, proprietario_id) ON DELETE RESTRICT. FK: FOREIGN KEY (proprietario_id) REFERENCES perfis(id) ON DELETE RESTRICT. |
| pasta_id | uuid | Sim | Pasta opcional do mesmo proprietário; NULL representa a raiz. Opcional; aceita NULL. FK: FOREIGN KEY (pasta_id, proprietario_id) REFERENCES pastas(id, proprietario_id) ON DELETE RESTRICT. |
| titulo | character varying(200) | Não | Título de 1 a 200 caracteres, sem espaços externos; pode repetir. NOT NULL; obrigatório. |
| conteudo | jsonb | Não | Envelope JSONB nativo sem files/dataURL; imagens ficam no Storage e em arquivos_quadro. NOT NULL; obrigatório. Padrão: '{"type": "excalidraw", "source": "excalidraw-cloud", "version": 2, "appState": {}, "elements": []}'::jsonb. |
| revisao | bigint | Não | Contador não negativo incrementado a cada mutação; impede sobrescrita por versão antiga. NOT NULL; obrigatório. Padrão: 0. |
| ultima_operacao_id | uuid | Não | UUID da última operação confirmada, usado para reconhecer repetição imediata. NOT NULL; obrigatório. |
| estado | text | Não | ativo permite edição; excluindo bloqueia escrita e permite remoção dos binários. NOT NULL; obrigatório. Padrão: 'ativo'::text. |
| criado_em | timestamp with time zone | Não | Data/hora UTC de criação, atribuída pelo banco. NOT NULL; obrigatório. Padrão: now(). |
| atualizado_em | timestamp with time zone | Não | Data/hora UTC da última alteração, atualizada por trigger. NOT NULL; obrigatório. Padrão: now(). |

### Restrições

- `quadros_conteudo_formato_check`: `CHECK (((jsonb_typeof(conteudo) = 'object'::text) AND (conteudo ?& ARRAY['type'::text, 'version'::text, 'source'::text, 'elements'::text, 'appState'::text]) AND (jsonb_typeof((conteudo -> 'type'::text)) = 'string'::text) AND ((conteudo ->> 'type'::text) = 'excalidraw'::text) AND (jsonb_typeof((conteudo -> 'version'::text)) = 'number'::text) AND (jsonb_typeof((conteudo -> 'source'::text)) = 'string'::text) AND (jsonb_typeof((conteudo -> 'elements'::text)) = 'array'::text) AND (jsonb_typeof((conteudo -> 'appState'::text)) = 'object'::text) AND (NOT (conteudo ? 'files'::text)) AND (octet_length((conteudo)::text) <= 5242880)))`
- `quadros_estado_check`: `CHECK ((estado = ANY (ARRAY['ativo'::text, 'excluindo'::text])))`
- `quadros_pasta_mesmo_proprietario_fk`: `FOREIGN KEY (pasta_id, proprietario_id) REFERENCES pastas(id, proprietario_id) ON DELETE RESTRICT`
- `quadros_pkey`: `PRIMARY KEY (id)`
- `quadros_proprietario_id_fkey`: `FOREIGN KEY (proprietario_id) REFERENCES perfis(id) ON DELETE RESTRICT`
- `quadros_revisao_check`: `CHECK ((revisao >= 0))`
- `quadros_titulo_check`: `CHECK ((((titulo)::text = btrim((titulo)::text)) AND ((char_length((titulo)::text) >= 1) AND (char_length((titulo)::text) <= 200))))`

- `quadros_pasta_proprietario_idx`: `CREATE INDEX quadros_pasta_proprietario_idx ON public.quadros USING btree (pasta_id, proprietario_id)`
- `quadros_pkey`: `CREATE UNIQUE INDEX quadros_pkey ON public.quadros USING btree (id)`
- `quadros_proprietario_atualizado_idx`: `CREATE INDEX quadros_proprietario_atualizado_idx ON public.quadros USING btree (proprietario_id, atualizado_em DESC, id)`

## arquivos_quadro

Mapeamento imutável entre fileId nativo e objeto privado deduplicado por hash dentro do quadro.

| Coluna | Tipo | Nulo | Comentários e relações |
|---|---|---|---|
| quadro_id | uuid | Não | Quadro a que pertence o arquivo; também determina proprietário e caminho Storage. NOT NULL; obrigatório. Chave primária composta. FK: FOREIGN KEY (quadro_id) REFERENCES quadros(id) ON DELETE CASCADE. |
| file_id | text | Não | Identificador nativo referenciado pelos elementos de imagem; PK composta com quadro_id. NOT NULL; obrigatório. Chave primária composta. |
| sha256 | text | Não | SHA-256 hexadecimal dos bytes; objeto usa proprietário/quadro/hash como caminho. NOT NULL; obrigatório. |
| mime_type | text | Não | Tipo MIME de imagem aceito pelo produto e pelo bucket. NOT NULL; obrigatório. |
| tamanho_bytes | bigint | Não | Tamanho do arquivo em bytes, entre 1 byte e 10 MiB. NOT NULL; obrigatório. |
| criado_nativo | bigint | Não | Timestamp em milissegundos do BinaryFileData.created, preservado na exportação. NOT NULL; obrigatório. |
| criado_em | timestamp with time zone | Não | Data/hora UTC do registro no banco. NOT NULL; obrigatório. Padrão: now(). |

### Restrições

- `arquivos_quadro_criado_nativo_check`: `CHECK ((criado_nativo >= 0))`
- `arquivos_quadro_file_id_check`: `CHECK (((char_length(file_id) >= 1) AND (char_length(file_id) <= 128)))`
- `arquivos_quadro_mime_type_check`: `CHECK ((mime_type = ANY (ARRAY['image/png'::text, 'image/jpeg'::text, 'image/webp'::text, 'image/gif'::text, 'image/svg+xml'::text, 'image/avif'::text])))`
- `arquivos_quadro_pkey`: `PRIMARY KEY (quadro_id, file_id)`
- `arquivos_quadro_quadro_id_fkey`: `FOREIGN KEY (quadro_id) REFERENCES quadros(id) ON DELETE CASCADE`
- `arquivos_quadro_sha256_check`: `CHECK ((sha256 ~ '^[0-9a-f]{64}$'::text))`
- `arquivos_quadro_tamanho_bytes_check`: `CHECK (((tamanho_bytes >= 1) AND (tamanho_bytes <= 10485760)))`

- `arquivos_quadro_hash_idx`: `CREATE INDEX arquivos_quadro_hash_idx ON public.arquivos_quadro USING btree (quadro_id, sha256)`
- `arquivos_quadro_pkey`: `CREATE UNIQUE INDEX arquivos_quadro_pkey ON public.arquivos_quadro USING btree (quadro_id, file_id)`
