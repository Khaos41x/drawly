# Contrato SQL/API — Drawly

Versão de implementação: 1. Todas as RPCs abaixo exigem sessão Supabase autenticada. Retornos compostos são objetos JSON da linha retornada (PostgREST); funções de exclusão/validação retornam `void` ou boolean. Datas são ISO UTC; revisão é inteiro seguro no MVP. Nomes de argumentos fazem parte do contrato.

## Leitura sob RLS

- `perfis`: `id,nome_exibicao,criado_em,atualizado_em`.
- `pastas`: `id,proprietario_id,nome,criado_em,atualizado_em`.
- `quadros`: `id,proprietario_id,pasta_id,titulo,conteudo,revisao,ultima_operacao_id,estado,criado_em,atualizado_em`.
- `arquivos_quadro`: `quadro_id,file_id,sha256,mime_type,tamanho_bytes,criado_nativo,criado_em`.

Listagem de quadros deve selecionar metadados sem `conteudo`; para abrir buscar quadro por ID e arquivos por `quadro_id`. `estado` é `ativo` ou `excluindo`.

## Escrita: somente RPC

| Função | Argumentos | Retorno |
|---|---|---|
| `atualizar_perfil` | `p_nome text` | `perfis` |
| `criar_pasta` | `p_nome text` | `pastas` |
| `renomear_pasta` | `p_id uuid, p_nome text` | `pastas` |
| `excluir_pasta` | `p_id uuid` | void; move quadros para raiz e incrementa revisões |
| `criar_quadro` | `p_id uuid, p_titulo text, p_operacao_id uuid, p_pasta_id uuid DEFAULT NULL` | `quadros`; nova cena vazia, revisão 0; criação repetida retorna próprio quadro existente |
| `salvar_quadro` | `p_id uuid, p_revisao bigint, p_operacao_id uuid, p_conteudo jsonb` | `quadros`; CAS, nova revisão; mesma última operação é idempotente |
| `atualizar_quadro` | `p_id uuid, p_revisao bigint, p_operacao_id uuid, p_titulo text, p_pasta_id uuid DEFAULT NULL` | `quadros`; atualiza título/pasta juntos com CAS |
| `registrar_arquivo` | `p_quadro_id uuid, p_file_id text, p_sha256 text, p_mime_type text, p_tamanho_bytes bigint, p_criado_nativo bigint` | `arquivos_quadro`; upload deve existir antes; mapeamento imutável/idempotente |
| `iniciar_exclusao_quadro` | `p_id uuid, p_revisao bigint` | `quadros`; marca excluindo e incrementa revisão; repetir se excluindo retorna linha |
| `finalizar_exclusao_quadro` | `p_id uuid` | void; só conclui se quadro próprio excluindo e sem objetos |

Erros: SQLSTATE `42501` sem autorização ou objeto não acessível; `40001` conflito de revisão; `22023` entrada/estado inválidos; `23505` nome duplicado. Exibir mensagens compreensíveis; nunca repetir cegamente conflitos.

## Cenas e arquivos

`conteudo` é `{type:'excalidraw',version:2,source:string,elements:[],appState:{}}`, sem `files`/dataURL. `salvar_quadro` verifica referências de imagens ativas. Limite de JSON 5 MiB; 10 MiB por arquivo; 50 MiB por quadro (hashes únicos registrados).

Bucket privado **`quadros-imagens`**. Caminho **`${user.id}/${quadro.id}/${sha256}`**, sem extensão. Upload com `upsert:false`; no caso de objeto já existente, reusar (registrar_arquivo confirma metadados e existência). MIME aceitos: `image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/avif`. Bytes não entram no JSONB. Download autenticado com Storage API e reconstituição de dataURL. `criado_nativo` conserva `BinaryFileData.created`.

Exclusão: chamar iniciar_exclusao_quadro, listar objetos do prefixo `${user.id}/${quadro.id}` no Storage (paginado), removê-los pela Storage API e chamar finalizar_exclusao_quadro. Repetir em falha. Nenhum DELETE direto de quadros ou arquivos é concedido ao cliente.

Não existe transferência de propriedade, compartilhamento nem histórico no MVP. Regras e constraints finais são as migrations aplicadas; testes remotos ainda precisam validar o serviço Storage real.


## Evolução incremental — colaboração (03/12/2026)

perfis acrescenta username opcional/único; quadros acrescenta colaborativo e canal_versao. Novas tabelas participantes_quadro e convites_quadro. Assinaturas efetivas, permissões e retornos estão nas migrations 202612030001–0003; dicionário completo derivado do catálogo real em docs/dicionario-dados.md.

RPCs novas: drawly_sala, drawly_criar_convite, drawly_aceitar_convite, drawly_revogar_convite, drawly_alterar_acesso e salvar_quadro_compartilhado. Somente proprietário administra acesso; visualizador não grava. A RPC pessoal salvar_quadro recusa quadros colaborativos. Chaves de imagem conservam o proprietário do quadro; convite não concede sobrescrita de arquivos. Merge compartilhado retém exclusões e reconcilia ID/versão/nonce sob lock; revisão antiga não substitui a cena durável inteira. Detalhes em AUTH_COLLABORATION.md.

## Evolução incremental — pastas compartilhadas (15/12/2026)

Migration `202612150001_pastas_colaborativas.sql`. `pastas` acrescenta `canal_versao`; nova tabela `participantes_pasta(pasta_id, perfil_id, criado_em)`. A FK composta que exigia pasta do mesmo proprietário virou FK simples com trigger: a pasta precisa ser do proprietário do quadro ou compartilhada com ele.

| Função | Argumentos | Retorno |
|---|---|---|
| `drawly_pastas_compartilhadas` | — | `jsonb`; pastas compartilhadas acessíveis e seus membros, sem e-mails |
| `drawly_pasta_remover` | `p_id uuid, p_perfil uuid` | dono remove qualquer pessoa; participante remove a si mesmo |
| `drawly_redefinir_senha` | `p_email text` | `text`; senha temporária; sem EXECUTE para papéis da API |

Migration `202612150002_link_do_space.sql`: nova tabela `convites_pasta(pasta_id, codigo, criado_em)`, sem leitura direta. Substitui a inclusão por e-mail.

| Função | Argumentos | Retorno |
|---|---|---|
| `drawly_space_link` | `p_id uuid, p_novo boolean DEFAULT false` | `text`; código atual, criado se não existir; `p_novo` troca; somente o dono |
| `drawly_space_convite` | `p_codigo text` | `jsonb {nome,dono}` ou null; aberta a visitantes |
| `drawly_space_entrar` | `p_codigo text` | `uuid` da pasta; idempotente; limite de dez pessoas |

`drawly_sala` acrescenta `pela_pasta` a cada participante. Canais privados: `drawly-pasta:<pasta>:<época>` e `drawly-perfil:<perfil>`, evento `mudou`.

## Evolução incremental — Drawly 4.0 (29/12/2026)

Migration `202612290001_drawly_4.sql`. `perfis` acrescenta `rosto`; nova tabela `paginas_publicas`, sem leitura direta pela API.

| Função | Argumentos | Retorno |
|---|---|---|
| `drawly_mudar_rosto` | `p_rosto text` | troca o próprio rosto; nulo volta ao sorteado |
| `drawly_rostos` | `p_ids uuid[]` | `jsonb`; rosto escolhido de cada pessoa que o chamador pode ver |
| `drawly_pagina_publicar` | `p_quadro uuid, p_mostra text, p_conteudo jsonb` | `jsonb`; só o dono; publicar de novo mantém o código |
| `drawly_pagina_do_quadro` | `p_quadro uuid` | `jsonb` ou null; link atual, só para o dono |
| `drawly_pagina_desligar` | `p_quadro uuid` | apaga a cópia; o próximo link terá outro código |
| `drawly_pagina_ler` | `p_codigo text` | `jsonb` ou null; aberta a visitantes, devolve só a cópia publicada |

`drawly_comentar` avisa também o dono do quadro, menos em citação dentro do documento (`ancora.citacao`), que avisa só a pessoa citada. `drawly_comentario_resolver` recusa quem só vê, a não ser na própria conversa. `drawly_contagem_comentarios` ignora citação sem resposta.

## Drawly 0.4.2

Migration `202612300001_drawly_42.sql`. Nenhuma tabela ou coluna nova; o `contexto` do pedido de IA passa a guardar conversa, serviço, modelo e esforço.

| Função | Argumentos | Retorno |
|---|---|---|
| `drawly_convite_ver` | `p_token text` | `jsonb` ou null; título, dono e permissão, só para quem tem o endereço e entrou na conta |
| `drawly_ia_apagar_conversa` | `p_papo text` | apaga a própria conversa, menos o pedido em andamento |

`drawly_aceitar_convite` aplica a permissão do convite mais novo também a quem já participava. `drawly_ia_pedir` guarda os últimos 1000 pedidos de cada pessoa e, com o mesmo id, completa o contexto. `drawly_ia_atualizar` apaga foto, conversa recente e endereço do aviso quando o pedido termina.
