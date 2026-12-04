# Drawly — plano técnico e acadêmico

Data da investigação: **27/11/2026**. Estado: **aprovado pelo usuário; implementação iniciada**. Consulte PROGRESS.md para o estado real das entregas.

### Ajustes registrados na implementação

- Evolução autorizada em 03/12/2026: autenticação por e-mail para contas existentes e colaboração privada. Duas entidades incrementais (participantes_quadro e convites_quadro), reconciliação oficial por elemento, persistência com merge e canais privados por época. Confirmação de e-mail mantida; Google e cadastro público desativados até OAuth/SMTP disponíveis. Documentação acadêmica afetada ampliada para dez páginas sem refazer o template; pacote anterior preservado.

- Identidade aprovada em 03/12/2026: Drawly, URL principal https://drawly-agu.pages.dev e repositório privado https://github.com/Khaos41x/drawly. Editor oficial e backend preservados. Nome interno do cache e migrations existentes mantidos por compatibilidade; endereço anterior segue funcionando para recuperação de rascunhos. Arte PNG fornecida pelo usuário, com derivados web sem redesenho. Documentação acadêmica recebe somente a substituição nominal, preservando oito páginas.


- Desempenho em 02/12/2026: captura e comparação de cenas retiradas do caminho de cada alteração; snapshots são materializados nas fronteiras de persistência/exportação. SDK oficial fixado exatamente em 0.18.0-30a4c63 após ensaio isolado com correções upstream dos filtros escuros. Validado e publicado; timers órfãos e capturas redundantes durante requisições longas corrigidos. Resultados, versões e limitações em PERFORMANCE.md. Reserva de largura beforeinput preservada em patch pequeno com guardas de versão/dev/prod; o backport de geometria 0.18.1 foi aposentado. Sem mudança de schema/auth/documentos acadêmicos.

- Refinamento imersivo de 02/12/2026: cabeçalho removido; ações no MainMenu e indicador no Footer público, com alternativa móvel discreta. Título da aba dinâmico e renomeação pela RPC existente. Sem mudança de arquitetura/schema. Resultados em PROGRESS.md.

- Reabertura da digitação após relato/vídeo do usuário: complementada a geometria com reserva de largura antes de input e viewport de caret, pois a primeira medição após renderização não capturava o recorte transitório. Integração específica e validada para 0.18.1; prebuild exige correspondência com o fonte. Vinte cenários finais aprovados em produção; detalhes e limitações em PROGRESS.md. Arquitetura e schema preservados.

- Estabilização de 01/12/2026: autosave como ação padrão, sem botão manual principal; menu/Ctrl+S opcionais preservados. Componente nativo isolado do estado de persistência e backport localizado do posicionamento de texto oficial para a versão 0.18.1, aplicado e verificado no postinstall. Diagnóstico, fontes e resultados reais em docs/editor-stability.md e PROGRESS.md. Nenhuma mudança de schema.

- A comparação de cenas normaliza ordem de propriedades JSONB e vínculos vazios restaurados pelo editor; abrir uma cena existente não deve criar uma revisão artificial. Concorrência real e salvamento de cópia validados em duas abas no domínio público. OAuth GitHub real configurado e validado.

- Hospedagem inicial publicada por Cloudflare Pages Direct Upload, sem integração Git adicional. Supabase real validado; catálogo remoto corresponde ao modelo. Vitest atualizado para 5.1.2 após auditoria, sem alteração da arquitetura da aplicação.

- Usado npm/package-lock.json em vez de instalar Yarn na VM; preservadas as tecnologias e o pacote oficial fixado em 0.18.1.
- PostgreSQL/PGlite permite testar migrations e políticas SQL sem Docker; schemas Auth/Storage substitutos são exclusivos dos testes. Validação Supabase real continua obrigatória e depende de sessão preparada.
- brModelo oficial 3.3.2 funciona com o Java existente; formato nativo verificado é `.brM3`. DER gerado/reaberto com classes oficiais e aberto na interface desktop.
- O limite de 50 MiB por quadro conta todos os hashes registrados, inclusive imagens retiradas da cena e mantidas até excluir o quadro. Isso simplifica o MVP e preserva recuperação/undo.
- Auditoria de dependências motivou overrides específicos de nanoid e lodash-es, sem trocar o editor. Após ajuste, não restaram alertas altos/críticos na auditoria de produção executada; alertas baixos restantes estão registrados no progresso.
- Ausência de LibreOffice impediu o render_docx.py; DOCX foi exportado pelo Microsoft Word instalado, e o PDF real foi renderizado para inspeção visual.

Este documento registra o planejamento originalmente investigado e depois aprovado. Na primeira sessão não houve implementação nem recursos remotos; o código oficial foi baixado para inspeção em `work/excalidraw-upstream`. A implementação local e seus testes começaram após a aprovação, conforme PROGRESS.md. Não interpretar checklists de planejamento como resultados executados.

## 1. Decisão executiva e evidências

Recomenda-se uma SPA React/TypeScript/Vite que incorpora **o pacote oficial `@excalidraw/excalidraw`**, com Supabase Auth, PostgreSQL e Storage privado. Frontend estático no Cloudflare Pages; nenhuma máquina do usuário funciona como servidor de produção. Não construir backend Node, editor gráfico, colaboração simultânea ou infraestrutura adicional.

O MVP terá quatro tabelas de domínio: **perfis, pastas, quadros e arquivos_quadro**. Isso satisfaz o mínimo de três entidades inter-relacionadas do professor sem inventar histórico ou compartilhamento apenas para aumentar o DER. O núcleo acadêmico será concluído antes da integração completa.

Cadastro inicial por **OAuth do GitHub**, com criação automática da identidade no Supabase e do perfil no primeiro acesso. Essa escolha reduz trabalho e evita depender de e-mail transacional. Cadastro com senha, confirmação e recuperação por e-mail será uma evolução condicionada a SMTP próprio; não será anunciado como disponível no MVP. O cadastro pelo provedor atende ao requisito de criação de conta, mas pressupõe conta GitHub do usuário.

### Materiais efetivamente examinados

- Workspace inicialmente continha apenas `work/` e `outputs/`, sem aplicação, PLAN anterior ou PDF/DOCX do trabalho. A busca incluiu o workspace e seu diretório pai; não se presume inexistência em outros locais do computador. Não foram encontradas instruções AGENTS nos ancestrais; o AGENTS do clone foi lido.
- Modelo do professor: [Google Docs](https://docs.google.com/document/d/1HcVGTYTMM2S3R50ggjXw2NRh3xSQZxN0QcdNJEqHEgc/). A leitura pela ferramenta web falhou, mas a [exportação pública TXT](https://docs.google.com/document/d/1HcVGTYTMM2S3R50ggjXw2NRh3xSQZxN0QcdNJEqHEgc/export?format=txt) retornou HTTP 200 e foi lida integralmente. Cópia de pesquisa em `work/professor-template-response.txt`. Não foi necessário login. A exportação textual não permite avaliar a imagem do DER de exemplo; a estrutura e as instruções textuais foram confirmadas.
- O modelo exige capa; **Apresentação** com minimundo e no mínimo três entidades relacionadas; **Diagrama Entidade Relacionamento (DER) de Nível Lógico**, usando **brModelo**; **Dicionário de Dados**; **Modelo Físico** com SQL destacado. Os exemplos contêm sintaxe MySQL e inconsistências; seguir a estrutura, não reproduzir seus erros. O SQL deste projeto será PostgreSQL.
- Repositório oficial inspecionado no commit **`f4e5226a3d84d51758e5967c23674f3671c11ea5`**, branch master, clone superficial. URLs de código abaixo usam esse commit para reprodução.
- O registry público npm informou `latest = 0.18.1`; o package.json de master declara `0.18.0`. São evidências diferentes. Fixar inicialmente **0.18.1**, confirmar exports e assinaturas no pacote instalado e manter lockfile; não assumir equivalência entre master e release.
- Fontes oficiais consultadas: repositório, organização GitHub, site e SDK Excalidraw; documentação e preços Supabase; limites Cloudflare Pages. `docs.excalidraw.com` atualmente redireciona para a documentação SDK em `plus.excalidraw.com`.

## 2. Diagnóstico da arquitetura atual do Excalidraw

### Organização, inicialização e ferramentas

O [monorepo](https://github.com/excalidraw/excalidraw/tree/f4e5226a3d84d51758e5967c23674f3671c11ea5) tem workspaces Yarn para `excalidraw-app`, `packages/*` e `examples/*`. Há pacotes de editor, elementos, utilidades comuns, matemática e outros auxiliares. `excalidraw-app` é a aplicação de demonstração usada pelo site; `packages/excalidraw` é o componente reutilizável. `firebase-project`, scripts e integrações da aplicação não são necessários para o nosso backend.

O [package.json raiz](https://github.com/excalidraw/excalidraw/blob/f4e5226a3d84d51758e5967c23674f3671c11ea5/package.json) declara Yarn 1.22.22, TypeScript 5.9.3, Vite 5 e Vitest 3; a aplicação usa React 19, Jotai, idb-keyval, Firebase e socket.io-client. A exigência Node >=18 do upstream é apenas mínimo declarado, não recomendação de instalar runtime antigo: selecionar LTS suportado e compatível na implementação. Manter React, TypeScript, Vite, Vitest, Prettier e o estilo das APIs; usar Yarn com lockfile, sem copiar dependências desnecessárias do monorepo.

Em [`excalidraw-app/index.tsx`](https://github.com/excalidraw/excalidraw/blob/f4e5226a3d84d51758e5967c23674f3671c11ea5/excalidraw-app/index.tsx), `createRoot` monta `ExcalidrawApp` em StrictMode e registra o service worker. Em `App.tsx`, `initializeScene` resolve entradas locais, importações e links/salas; a aplicação monta `<Excalidraw>` com initialData, API imperativa, onChange e componentes de interface. A própria aplicação coordena persistência e colaboração.

### Persistência, conteúdo e imagens

[`data/LocalData.ts`](https://github.com/excalidraw/excalidraw/blob/f4e5226a3d84d51758e5967c23674f3671c11ea5/excalidraw-app/data/LocalData.ts) persiste elementos/appState em localStorage e binários em IndexedDB com idb-keyval. Há debounce local de **300 ms**, flush em eventos de ciclo de vida, tratamento de cota, sincronização de navegador e bloqueio de gravação em certos estados. Essa implementação pertence à aplicação, **não é autosave entregue automaticamente pelo componente npm**. Tampouco é um sistema de vários quadros com nuvem.

Os desenhos são coleções de elementos com identificador, tipo, geometria, estilo, relações, versão e campos específicos. Imagens referenciam `fileId`; os bytes ficam no mapa `BinaryFiles`, cujos registros têm dataURL, MIME, id e metadados temporais. Guardar somente `elements` perde imagens. Não normalizar cada forma em tabela: preservar o conteúdo flexível em JSONB.

Em [`packages/excalidraw/data/json.ts`](https://github.com/excalidraw/excalidraw/blob/f4e5226a3d84d51758e5967c23674f3671c11ea5/packages/excalidraw/data/json.ts), a estrutura nativa contém `type`, `version`, `source`, `elements`, `appState` e, na exportação local, `files`. A assinatura observada em master é `serializeAsJSON(elements, appState, files, type)`. O modo `database` **omite files**; o modo `local` inclui arquivos referenciados por elementos não excluídos. Há limpeza diferente do appState para cada destino. Não serializar objetos transitórios, colaboradores, seleção ou estado de interface inteiro sem filtragem.

A importação usa utilitários de blob/restore para restaurar e migrar cenas. Validar tamanho e estrutura antes da restauração; não tratar o teste permissivo do formato upstream como validação completa de entrada hostil. Formato e versão nativos não são a versão do aplicativo nem a revisão de concorrência do banco.

### Integração e reaproveitamento

Reutilizar ferramentas de desenho, seleção, atalhos, desfazer/refazer durante a sessão, zoom, temas, tradução pt-BR, importação/exportação nativa, exportação gráfica, bibliotecas de formas e componentes públicos de menu. Usar `onChange(elements, appState, files)` para capturar alterações; `initialData`, `excalidrawAPI`, `updateScene`, `getFiles` e `addFiles` para carregamento e arquivos, conforme API da release instalada. `MainMenu`, seus itens padrão e slots públicos permitem acrescentar “Meus quadros”, “Salvar na nuvem” e estado de sincronização. `onLibraryChange` permite cache da biblioteca pessoal; sincronização de bibliotecas entre máquinas fica fora do MVP.

Não importar módulos internos não exportados do pacote. Criar um adapter pequeno e testar exportação/importação de uma cena com imagem contra a versão instalada antes de integrar a nuvem. Atualização programática durante carga deve estar protegida contra disparar autosave de uma cena vazia ou parcial. Troca de quadro deve reiniciar histórico local do editor, evitando undo trazer elementos do quadro anterior.

A colaboração do site fica em `excalidraw-app/collab`, com Portal/socket.io, persistência/arquivos Firebase e criptografia. Não é um backend Supabase pronto nem vem integralmente no pacote. Não reaproveitar salas, Firebase ou links públicos para os quadros privados. O armazenamento proposto terá controle de acesso e TLS, mas **não terá criptografia ponta a ponta**; não herdar essa promessa do site original.

O upstream dispõe de scripts de build, lint, typecheck e testes Vitest; há configuração Vercel e PWA na aplicação. Eles foram inspecionados, não executados. Nossa SPA terá build Vite estático próprio, sem pressupor o diretório de saída do upstream. Fontes/assets do editor deverão ser servidos corretamente e validados no build publicado; preferir arquivos da release no próprio host, sem depender de CDN não fixada. PWA para reabrir a aplicação totalmente offline fica para depois; recuperar rascunho e continuar uma sessão aberta offline entram no MVP.

A [licença MIT](https://github.com/excalidraw/excalidraw/blob/f4e5226a3d84d51758e5967c23674f3671c11ea5/LICENSE) permite uso/modificação/distribuição sob suas condições. Preservar aviso de copyright e licença nas distribuições; incluir `THIRD_PARTY_NOTICES.md`, avisos de fontes/assets e atribuição ao projeto. Não apresentar o produto como serviço oficial Excalidraw ou Excalidraw+.

## 3. Fork direto versus pacote oficial

| Aspecto | A — fork da aplicação | B — aplicação com pacote |
|---|---|---|
| Editor e suas ferramentas | Preservados | Preservados pelo componente oficial |
| Autosave local e PWA do site | Já existem, mas exigem adaptação a usuário/quadro | Cache local precisa ser implementado; PWA posterior |
| Firebase, colaboração, links e integrações do site | É preciso entender, desativar ou adaptar | Não precisam entrar na aplicação |
| Nuvem com vários quadros e Auth | Precisa implementar | Precisa implementar |
| Atualizações | Conflitos no fork e acoplamento interno | Atualizar versão fixada e validar adapter |
| Escopo de build/manutenção | Monorepo maior | SPA e poucas dependências |
| Paridade absoluta com excalidraw.com | Maior ponto de partida | Recursos específicos do site não são incluídos |
| Melhor adequação ao MVP solicitado | Viável, com mais acoplamento | **Escolhida: menor esforço global e estabilidade das APIs públicas** |

Essa escolha preserva o editor original e atende ao escopo, aceitando a construção de cache/sincronização próprios. Reavaliar somente se o protótipo demonstrar requisito essencial indisponível na API pública; não trocar para fork por preferência estética.

## 4. Arquitetura recomendada

```mermaid
flowchart LR
  U[Usuário / navegador] --> SPA[SPA React + editor oficial]
  SPA <--> CACHE[IndexedDB: rascunhos e binários]
  SPA --> AUTH[Supabase Auth / GitHub OAuth]
  SPA --> API[Supabase Data API e RPCs]
  API --> DB[(PostgreSQL: constraints + RLS)]
  SPA --> ST[Storage privado + políticas]
  HOST[Cloudflare Pages: assets estáticos] --> SPA
```

Supabase JS usa a sessão autenticada para Data API, RPC e Storage. Somente URL e chave publishable — ou anon legada, se exigida pelo projeto — aparecem em `VITE_*`; chaves secret/service_role, senha do banco e segredo OAuth ficam fora do frontend e do Git. Nenhum servidor permanente, Realtime, Edge Function ou processo local é necessário no caminho normal. A ferramenta local de desenvolvimento pode ser desligada depois da publicação.

Cloudflare Pages é a primeira opção por servir uma SPA estática; usar endereço `pages.dev` sem comprar domínio. Configurar fallback das rotas para index.html, callback OAuth, HTTPS e cabeçalhos de segurança compatíveis com fontes, imagens e APIs. Publicação é uma etapa futura que depende de autorização explícita.

## 5. Escopo definitivo proposto para o MVP

Incluídos: primeiro cadastro e login GitHub via Supabase, logout, perfil mínimo; criação/listagem/abertura/edição/renomeação de vários quadros; pastas de **um nível**, com criação/renomeação/exclusão e movimentação de quadros; exclusão de quadro com confirmação; salvar manualmente e automaticamente; cache de recuperação por usuário/quadro; importação e exportação `.excalidraw` com imagens; isolamento por usuário; estados de sincronização, retry e resolução explícita de conflito entre abas; temas claro/escuro, pt-BR, estados vazios, carregamento, erros e layout responsivo.

Excluir pasta preserva os quadros, movendo-os para a raiz na mesma transação. Importação cria **novo quadro** por padrão para não sobrescrever conteúdo existente. Exclusão de quadro é definitiva após confirmação e limpeza de arquivos; não há promessa de restauração por lixeira. Recursos remotos só estarão disponíveis com sessão válida; rascunho local não é considerado backup na nuvem.

| Funcionalidade secundária | Esforço relativo | Valor acadêmico | Valor prático | Decisão |
|---|---|---|---|---|
| Pastas simples | Baixo a médio | Alto: FK composta/organização | Alto | MVP |
| Busca por título | Baixo | Baixo | Médio | Após núcleo; filtro local na página ou consulta simples |
| Favoritos | Baixo | Baixo | Médio | Posterior |
| Histórico manual/checkpoints | Médio | Alto | Alto | Primeira evolução se houver prazo/cota |
| Compartilhamento de leitura | Médio a alto | Alto: relação N:N | Médio | Posterior, com revisão de RLS e imagens |
| Compartilhamento de edição | Alto | Alto | Médio | Posterior; CAS continua obrigatório |
| Lixeira de produto | Médio | Médio | Alto | Posterior; marcador técnico de exclusão não é lixeira |
| Colaboração simultânea/equipes/cobrança | Muito alto | Desnecessário | Fora do objetivo | Excluído |

## 6. Minimundo, requisitos e regras de negócio iniciais

Uma pessoa autenticada organiza quadros digitais próprios em pastas opcionais. Um quadro tem título e cena gráfica nativa; pode referenciar imagens privadas. O editor permite alterar a cena e armazenar uma revisão na nuvem. O cache local mantém alterações ainda não enviadas. A nuvem permite abrir quadros sincronizados em outra máquina; em falha, o usuário sabe que ainda existe conteúdo pendente. Um proprietário não acessa dados de outro. O sistema mantém uma versão corrente por quadro no MVP.

Requisitos funcionais RF01–RF12: cadastro/login/logout; gerenciar quadros; gerenciar pastas; carregar cena; salvar manualmente; autosave; recuperar rascunho; importar; exportar; persistir imagens; indicar sincronização/conflito; impedir acesso cruzado. Requisitos não funcionais RNF01–RNF07: frontend estático; custo recorrente zero dentro das cotas; integridade no banco; RLS; portabilidade `.excalidraw`; interface acessível/responsiva; build e testes reproduzíveis. Cada requisito terá evidência de aceitação na implementação.

1. **RN01** — A identidade é `auth.users.id`; não existem senhas na tabela perfis.
2. **RN02** — Cada perfil provisionado representa exatamente uma identidade; cada quadro/pasta tem exatamente um proprietário, imutável.
3. **RN03** — Pasta pertence a um usuário e não tem subpastas; nomes, após trim, têm 1–100 caracteres e são únicos por proprietário sem distinção de maiúsculas.
4. **RN04** — Quadro tem título de 1–200 caracteres após trim; títulos repetidos são permitidos.
5. **RN05** — Quadro fica na raiz ou em uma pasta do mesmo proprietário; o banco rejeita vínculo cruzado.
6. **RN06** — Toda mutação de quadro existente exige revisão esperada; a revisão cresce no banco. Conflito não autoriza sobrescrita automática.
7. **RN07** — Só marcar sincronizado depois do commit da cena e da existência dos arquivos referenciados.
8. **RN08** — Arquivos são privados e imutáveis; imagens de bytes iguais reutilizam objeto dentro do mesmo quadro. Não existe deduplicação global entre usuários.
9. **RN09** — Falhas não descartam o rascunho; mostrar erro e permitir retry/exportação. Cache indisponível também gera mensagem explícita.
10. **RN10** — Excluir pasta move quadros para a raiz; excluir quadro requer confirmação e limpeza retomável dos objetos.
11. **RN11** — Usuário anônimo não lê nem altera dados de domínio; usuário autenticado só lê/altera seus recursos no MVP.
12. **RN12** — Exportação `.excalidraw` inclui binários necessários e deve poder ser reimportada no editor oficial.
13. **RN13** — Histórico, compartilhamentos e retenção de itens excluídos não são comportamentos disponíveis no MVP.
14. **RN14** — Operações repetidas após falha de rede não devem duplicar quadro nem confirmar silenciosamente uma revisão diferente.

## 7. Modelo relacional preliminar

Nomes físicos em português, minúsculos e snake_case, sem acentos. Datas `timestamptz`, geradas pelo banco em UTC; apresentação no fuso do usuário. UUIDs de domínio com `gen_random_uuid()`. Todo atributo abaixo é obrigatório, salvo indicação **NULL**. É uma proposta para a primeira migration; o catálogo efetivamente aplicado será a fonte de verdade final.

### Tabelas e atributos propostos

| Tabela | Colunas, tipos e restrições principais |
|---|---|
| `perfis` | `id uuid PK/FK auth.users(id)`; `nome_exibicao varchar(100) CHECK comprimento após trim 1..100`; `criado_em timestamptz DEFAULT now()`; `atualizado_em timestamptz DEFAULT now()` |
| `pastas` | `id uuid PK DEFAULT gen_random_uuid()`; `proprietario_id uuid FK perfis(id)`; `nome varchar(100)` com trim e CHECK 1..100; `criado_em`, `atualizado_em timestamptz DEFAULT now()`; `UNIQUE(id, proprietario_id)`; índice UNIQUE por `(proprietario_id, lower(btrim(nome)))` |
| `quadros` | `id uuid PK DEFAULT gen_random_uuid()`; `proprietario_id uuid FK perfis(id)`; `pasta_id uuid NULL`; `titulo varchar(200)` com trim e CHECK 1..200; `conteudo jsonb` com envelope nativo sem bytes; `revisao bigint DEFAULT 0 CHECK revisao >= 0`; `ultima_operacao_id uuid` fornecido pela operação de criação; `estado text DEFAULT 'ativo' CHECK IN ('ativo','excluindo')`; `criado_em`, `atualizado_em timestamptz DEFAULT now()`; FK composta `(pasta_id, proprietario_id) REFERENCES pastas(id, proprietario_id)` |
| `arquivos_quadro` | `quadro_id uuid FK quadros(id)`; `file_id text` com CHECK comprimento 1..128; `sha256 text CHECK padrão hexadecimal minúsculo de 64 caracteres`; `mime_type text` restrito aos tipos aceitos pelo produto/editor; `tamanho_bytes bigint CHECK > 0 AND <= 10485760`; `criado_nativo bigint CHECK >= 0` (milissegundos do registro Excalidraw); `criado_em timestamptz DEFAULT now()`; PK composta `(quadro_id, file_id)` |

Não há coluna proprietário nos arquivos: derivá-lo do quadro. Caminho do objeto é calculado pelo contrato `<proprietario_id>/<quadro_id>/<sha256>`, no bucket fixo privado `quadros-imagens`. Não persistir URL assinada nem duplicar o caminho derivável. Registros com fileIds nativos distintos podem apontar para o mesmo hash; por isso **não** criar UNIQUE(quadro_id, sha256). A deduplicação ocorre no objeto, enquanto a PK preserva o mapeamento nativo. Metadados MIME/tamanho de um mesmo hash devem ser coerentes, validados no registro RPC.

`conteudo` conserva `type`, `version`, `source`, `elements` e appState persistível. CHECKs verificam objeto JSON, tipo nativo e array de elementos; RPC valida manifesto/referências e limite de tamanho. Não guardar dataURL nesse JSONB. O conjunto relacional `arquivos_quadro` permite reconstruir `files`; incluir um arquivo nesse registro não significa, isoladamente, que a cena já foi sincronizada. Nem todos os detalhes do formato gráfico precisam virar CHECK de banco.

Não impor unicidade a `ultima_operacao_id` entre quadros: o identificador integra o protocolo por quadro. Para criação, o cliente gera UUID do quadro e da operação antes da primeira chamada; retry com o mesmo ID verifica proprietário e resultado existente.

### Relacionamentos, obrigatoriedades e exclusões

| Origem | Destino e cardinalidade | Estratégia |
|---|---|---|
| `auth.users` | 1 para 0..1 `perfis`; perfil exige 1 identidade | Trigger de provisionamento torna a relação 1:1 para usuários da aplicação; FK externa identificada no DER |
| `perfis` | 1 para 0..N `pastas` | Cada pasta exige 1 perfil; FK `ON DELETE RESTRICT` |
| `perfis` | 1 para 0..N `quadros` | Cada quadro exige 1 perfil; FK `ON DELETE RESTRICT` |
| `pastas` | 1 para 0..N `quadros` | Cada quadro tem 0..1 pasta; FK composta MATCH SIMPLE, `ON DELETE RESTRICT` |
| `quadros` | 1 para 0..N `arquivos_quadro` | Cada registro exige 1 quadro; FK `ON DELETE CASCADE`, depois da limpeza Storage |

`perfis.id -> auth.users.id` usará **RESTRICT**, para impedir que exclusão administrativa da identidade deixe objetos sem proprietário antes da limpeza. Exclusão de conta não é função do MVP; seu runbook exige apagar quadros/objetos, pastas e perfil antes da identidade. Não usar cascata do Auth até Storage como se fosse atômica. Para pasta, RPC move os quadros e depois apaga a pasta, em transação. Evitar SET NULL da FK composta, que poderia tentar nulificar o proprietário.

Propriedade não é transferível. Triggers/RPCs gerenciam atualizado_em; clientes não controlam criado_em, revisão ou autorizações. Perfil é criado por trigger mínimo no Auth, com fallback de nome determinístico válido; falha dessa trigger pode bloquear cadastro e precisa de teste. A remoção de pasta deve bloquear os quadros afetados e incrementar suas revisões ao movê-los para a raiz, invalidando gravações de abas antigas; a operação inteira ocorre em uma transação.

Índices: PKs/UNIQUE acima; `quadros(proprietario_id, atualizado_em DESC, id)` para listagem paginada; `quadros(pasta_id, proprietario_id)` para FK/listagem por pasta; `arquivos_quadro(quadro_id, sha256)` não único; índice de proprietário de pastas já coberto pelo UNIQUE. Não criar GIN do JSONB sem consulta concreta. Listagens consultam somente metadados, nunca todas as cenas/imagens.

`auth.users` e o bucket/políticas de `storage.objects` são **dependências gerenciadas**, fora das quatro tabelas de domínio. DER e dicionário mostrarão a PK externa utilizada e os contratos com Storage; não recriar schemas internos nem documentar como se credenciais fossem mantidas pela aplicação.

### Evoluções deliberadamente fora da migration inicial

`versoes_quadro` poderá ter PK UUID, quadro_id, numero/checkpoint único por quadro, conteudo JSONB, autor e data, com referências aos arquivos retidos. Criar apenas por comando manual ou checkpoint com política de retenção; não por movimento ou autosave. `compartilhamentos` poderá ser uma associação `(quadro_id, usuario_id)` única, permissão leitura/edição, concedente e data. Ambas exigem revisão de segurança, imagens, exclusão e cotas. Seus nomes não devem aparecer no DER final do MVP como tabelas existentes.

## 8. Persistência e sincronização

### Fluxo normal

1. Login resolve usuário; buscar metadados e abrir quadro consultando conteúdo/revisão e seus arquivos. Downloads privados autenticados são convertidos em BinaryFiles. Liberar autosave somente após hidratação consistente; erro em imagem não deve gerar gravação removendo-a.
2. `onChange` atualiza memória e agenda rascunho IndexedDB por `(usuario_id, quadro_id, aba_id)`, incluindo revisão-base, operação, cena e arquivos. Cache por aba impede duas abas substituírem o único rascunho local. Usar idb-keyval, já adotado upstream, e tratar falhas de cota/acesso.
3. Detectar alteração de conteúdo persistível; cursor, seleção, hover e indicadores de interface não provocam save. Usar versão de cena como sinal barato e fingerprint da projeção persistível após debounce; não calcular hash de todos os bytes a cada evento.
4. Debounce de nuvem inicial **2 s** de inatividade com limite de espera de **15 s** durante edição contínua; parâmetros a medir no protótipo. Nunca disparar chamadas por movimento do mouse. Cache local tem debounce curto independente, inicialmente 300–500 ms.
5. Uma gravação em voo por quadro/aba. Capturar geração local da cena, fazer upload idempotente dos arquivos novos, registrar mapeamentos e chamar RPC de salvamento com revisão esperada e operação UUID. Se alterações ocorrerem durante o envio, a confirmação só limpa a geração enviada e agenda a próxima.
6. RPC compara revisão, valida proprietário/estado/arquivos, troca cena, incrementa revisão e grava ultima_operacao_id na mesma transação. Renomear/mover também participa do controle de revisão. Só depois da resposta compatível atualizar revisão-base e estado sincronizado.
7. “Salvar agora” remove a espera do debounce e usa a mesma fila. Sair do quadro ou fazer logout verifica pendências e oferece salvar, manter rascunho ou exportar. Ao trocar de usuário, nenhum rascunho privado da conta anterior é carregado.

### Concorrência, retry e recuperação

CAS obrigatório: `UPDATE ... WHERE id = alvo AND revisao = esperada`, incremento feito no banco; zero linhas exige distinguir não autorizado/inexistente de conflito sem revelar dados de terceiros. Função pode usar bloqueio de linha para validar estado e referências consistentemente. Nunca fazer SELECT e depois UPDATE irrestrito no cliente.

Conflito pausa autosave e preserva cópia local. Oferecer abrir versão remota, exportar rascunho ou **salvar rascunho como novo quadro**; não tentar merge automático de elementos nem aceitar “última aba vence”. BroadcastChannel pode avisar outras abas, mas CAS do banco é a proteção real.

Retry com backoff e jitter, por exemplo 2/5/10/30 s, retomando em `online`, foco e comando manual. Não repetir erros permanentes de permissão, validação ou cota indefinidamente. JWT expirado tenta renovação; sessão inválida requer login, mantendo rascunho. Resposta perdida após commit é resolvida consultando revisão/ultima_operacao_id. Se a operação já não for a última por haver outra gravação, tratar como conflito conservador; não prometer idempotência ilimitada com uma só coluna.

Na abertura, comparar cache e revisão remota. Rascunho pendente com mesma base pode continuar; com base antiga exige escolha de recuperação. `beforeunload`/visibilitychange tentam persistência local e aviso, mas não garantem upload assíncrono ao fechar aba. Não usar unload como mecanismo principal de salvamento.

Estados visíveis: **Alterações pendentes**, **Salvando…**, **Sincronizado às HH:mm**, **Falha ao sincronizar — tentar novamente**, além de **Conflito** e **Exclusão pendente** quando aplicáveis. `navigator.onLine` é apenas indício. Não remover mensagem de erro antes de sucesso confirmado. Conteúdo ainda não sincronizado pode ser perdido se o usuário apagar o cache; informar isso no contexto da pendência.

## 9. Imagens, arquivos e limites do produto

Usar Storage privado desde a primeira versão com imagens; não empilhar base64 em JSONB nem copiar binários a cada autosave. Identificar objeto por SHA-256 dos bytes e quadro. Reutilização é **dentro do quadro**; duplicação entre quadros é aceita para manter exclusão e autorização simples.

Ordem: validar importação/MIME/tamanho → cache local dos bytes → upload sem overwrite para caminho determinístico → registrar fileId/hash/metadados → commit CAS da cena. RPC de commit exige que cada referência de imagem ativa tenha registro válido e objeto correspondente no Storage. Somente registrar uma linha não prova upload concluído. A ordem e as políticas deverão permitir upload para quadro ativo sem permitir uso de quadro de outro usuário.

Storage e PostgreSQL não têm transação conjunta. Upload sem commit deixa objeto órfão, recuperável por retry. Registros/objetos são imutáveis; não permitir UPDATE/upsert nem remoção de imagens de quadros ativos no cliente. Imagens retiradas da cena podem permanecer até exclusão do quadro no MVP, preservando undo e simplificando segurança; informar consumo e não prometer coleta automática. Uma limpeza administrativa futura só poderá remover objetos sem referências e sem uploads ativos, com período de segurança e teste específico.

Exclusão de quadro é retomável: RPC CAS marca `excluindo` e bloqueia novas gravações/uploads; cliente remove objetos pelo **Storage API**, em lotes, e solicita finalização no banco. Se falhar, manter registro técnico e permitir retomar; não exibir conclusão falsa. Pode haver corrida com upload previamente iniciado; executar nova listagem/limpeza, manter runbook de reconciliação de órfãos e testar interrupções. Não apagar linhas diretamente de storage.objects, pois isso não é a remoção correta dos binários. O marcador técnico não oferece restauração de desenho.

Inicialmente propor limites de produto de **10 MiB por imagem**, **50 MiB totais de imagens referenciadas por quadro**, **5 MiB de JSON serializado sem binários** e **100 MiB por importação nativa**. São escolhas do produto, não cotas anunciadas do Supabase; confirmar desempenho e ajustar explicitamente no protótipo. Validar no cliente e, onde aplicável, bucket/RPC; a soma por quadro deve ser calculada por hashes distintos, evitando contagem duplicada. Começar pelos MIME de imagens suportados e saneados pelo editor, sem aceitar executáveis ou URLs externas arbitrárias. Não renderizar SVG importado diretamente no DOM sem o tratamento do editor.

Exportação reconstrói `files` completo com dataURLs, ids e metadados nativos e usa serialização local oficial. Falha de download de uma imagem deve bloquear a indicação de exportação completa. Importação preserva fileIds ou os remapeia juntamente com os elementos se necessário; jamais remapear apenas um lado. URLs assinadas, se usadas, terão validade curta e não serão persistidas no desenho.

## 10. Autenticação e segurança

Supabase Auth é a única origem de identidade. Primeiro login OAuth cria conta; configuração requer aplicativo OAuth GitHub, segredo somente no Supabase e URLs exatas de callback/redirecionamento. Preferir fluxo PKCE suportado pelo cliente Supabase; revisar troca do código e limpeza da URL. Pedir apenas escopos necessários à identidade, sem acesso aos repositórios privados. Recuperação de credencial pertence ao GitHub no MVP.

Todas as tabelas de domínio terão RLS habilitada explicitamente por migrations. `anon` sem acesso a dados; `authenticated` com leitura restrita ao proprietário; arquivos usam EXISTS do quadro autorizado. Usar grants mínimos, políticas USING/WITH CHECK nas operações diretas autorizadas e impedir troca de propriedade. Não usar user_metadata editável para autorização.

Para **quadros**, revogar DML direto de anon/authenticated e mediar mutações pelas RPCs, impedindo contornar CAS por REST. Aplicar o mesmo princípio às operações de pasta que precisam atualizar quadros e aos registros de arquivo. SELECT continua sob RLS. Perfis admitem apenas atualização dos campos públicos próprios permitidos; identidade/datas são protegidas por grants de coluna ou RPC.

RPCs preferem SECURITY INVOKER quando possível. As que precisam mutar tabelas sem DML público usarão SECURITY DEFINER pequeno e auditável: `search_path` fixo/vazio, nomes qualificados, verificação explícita de `auth.uid()`, proprietário e estado, sem confiar no bypass de RLS do dono da função. Revogar EXECUTE de PUBLIC/anon e conceder apenas funções necessárias a authenticated. Validação de input e autorização em **cada** função, incluindo criação, rename, move, save, registrar arquivo, marcar/finalizar exclusão e remover pasta.

Bucket privado com políticas por `bucket_id`, caminho e quadro: SELECT somente do proprietário; INSERT somente em quadro próprio ativo com caminho/hash válido e limites de bucket; UPDATE negado; DELETE somente durante exclusão autorizada. Também impedir remoção de arquivos em quadro ativo por chamada Storage direta. Testar listagem, download, upload, overwrite e exclusão cruzados. Não criar URLs públicas. Revisar privilégios de views/funções; não criar views privilegiadas expostas sem necessidade.

Controles adicionais: validar envelope JSON e tamanho também no RPC; mensagens sem tokens/segredos; `.env.example` com placeholders; `.gitignore` excluindo credenciais/dumps/dados privados; CSP compatível, validação de imports e dependências fixadas. Não alegar proteção contra acesso de administradores do projeto: não haverá E2EE. Usar dados fictícios e contas de teste.

## 11. Estrutura de arquivos prevista

```text
README.md                     # execução, objetivo, limites, atribuição
PLAN.md                       # este plano e decisões aprovadas
AGENTS.md                     # comandos, invariantes e limites do trabalho
THIRD_PARTY_NOTICES.md
.env.example
.gitignore
package.json / yarn.lock / configs TypeScript, Vite, lint e testes
src/
  app/                        # rotas, sessão, layout e temas
  features/auth/
  features/quadros/            # listagem, pastas e comandos
  features/editor/            # adapter oficial, arquivos e sync
  lib/supabase.ts
  lib/database.types.ts       # gerado do banco
  lib/local-cache.ts
supabase/
  config.toml
  migrations/                 # DDL, constraints, funções, RLS, Storage
  seed.sql                    # domínio fictício, dependente das identidades de teste
  tests/                      # integridade, políticas e concorrência
scripts/
  seed-test-users.*            # via Auth Admin somente ambiente de teste
  inspect-schema.*
  generate-dictionary.*
  check-model-consistency.*
  backup.* / restore-test.*
tests/e2e/
docs/
  minimundo.md
  requisitos-regras.md
  arquitetura.md
  instalacao-implantacao.md
  testes-evidencias.md
  modelo/catalogo.json         # extraído do catálogo aplicado
  modelo/der-logico.<nativo>    # formato editável efetivo do brModelo
  dicionario-dados.md
outputs/
  PLAN.md                     # cópia de entrega desta sessão
  der-logico.svg / der-logico.png
  documentacao-academica.docx / documentacao-academica.pdf
work/                         # fontes oficiais, pesquisa e intermediários
```

Não criar todos esses artefatos vazios nesta sessão. A extensão nativa do DER será confirmada na versão escolhida do brModelo; não inventar formato nem substituir sua exigência por Mermaid. Banco e aplicação ficam em um único repositório pequeno; clone de pesquisa e outputs temporários não entram no build. AGENTS será curto, incluindo invariantes de RLS/CAS, comandos e proibição de segredos no frontend.

## 12. Etapas com entregas verificáveis

| Etapa | Dependências | Entrega e condição de saída |
|---|---|---|
| E0 — aprovar este plano | Leitura do plano | Arquitetura/escopo aprovados; nenhuma implementação antes disso |
| E1 — banco e contrato | E0 | Migrations, constraints, RPCs, RLS e políticas Storage; dados fictícios; SQL aplicável em Supabase limpo; testes de integridade/isolamento/CAS |
| E2 — pacote acadêmico | E1 | Minimundo/regras, DER no brModelo, dicionário extraído, SQL completo, documento nos quatro capítulos do modelo; revisão de consistência |
| E3 — protótipo do editor | E0; independente de cloud | SPA com pacote fixado; cena e imagem exportadas/reimportadas; build estático; adapter validado |
| E4 — Auth e metadados | E1 + E3 + sessão Supabase/GitHub preparada | Primeiro cadastro OAuth, login/logout, perfis, CRUD de quadros/pastas e isolamento comprovado |
| E5 — persistência completa | E4 | Save manual, arquivos privados e recuperação em outra sessão; exportação nativa completa |
| E6 — sincronização resiliente | E5 | Debounce/fila/cache/retry, conflito de abas, confirmação perdida, pendências e exclusão retomável testados |
| E7 — validação e entrega | E2 + E6 | Build, typecheck, lint, testes, ensaio de demonstração e evidências; docs revisadas |
| E8 — implantação | E7 + autorização de publicação + conta host pronta | Site estático no ar, OAuth de produção, smoke test e recuperação em outra máquina |

E1–E2 são a prioridade: asseguram uma entrega acadêmica utilizável mesmo se houver dificuldade no frontend. E3 pode ser feito em paralelo por responsável separado sem editar migrations/docs concorrentes, após aprovação. Dentro de E1, primeiro fechar o contrato das quatro tabelas, depois gerar todos os artefatos dele. Evitar esforço visual antes de save/import/export com imagem passar.

Supabase CLI local normalmente demanda runtime de containers; a inspeção de PATH encontrou Node, npm e Python, mas não docker, psql ou yarn. Isso não prova ausência absoluta no computador. Verificar disponibilidade/permissões na próxima sessão. Se containers não estiverem acessíveis na VM, não tornar isso bloqueador: aplicar/testar migrations em **projeto Supabase novo e dedicado**, após autorização de implementação e preparação da sessão. Não tratar PostgreSQL puro sem auth/storage como validação suficiente de Supabase.

## 13. Plano de documentação acadêmica e consistência

Entregar conforme o modelo, em português brasileiro, preservando seus títulos principais:

1. **Capa:** instituição, título Excalidraw Cloud, nomes completos, turma e data real. Dados pessoais acadêmicos faltantes serão solicitados somente para finalizar a capa.
2. **Apresentação — 0,75:** problema real, aplicação, minimundo, limites do MVP, requisitos RF/RNF e RN numeradas/verificáveis. Explicar JSONB e identidade externa sem transformar o texto em manual técnico.
3. **Diagrama Entidade Relacionamento (DER) de Nível Lógico — 0,75:** quatro entidades, todos os atributos/tipos, PK/FK, nulabilidade, obrigatoriedades e cardinalidades. Mostrar FK composta e entidade externa auth.users identificada como gerenciada. Entregar arquivo nativo brModelo e exportação vetorial + PNG de alta resolução legível; página paisagem se necessário.
4. **Dicionário de Dados — 0,75:** por tabela, descrição e relação com o minimundo; por coluna, nome, descrição, tipo exato, PK, FK/destino, obrigatório/NULL, NOT NULL, default, CHECK/UNIQUE e exclusão. Manter colunas do exemplo (Coluna, Tipo, Nulo, Links para, Comentários) e acrescentar os campos necessários ou codificá-los claramente nos comentários.
5. **Modelo Físico — 0,75:** SQL PostgreSQL completo em ordem de execução, com destaque de sintaxe; extensões necessárias, tabelas, constraints, índices, triggers, funções, grants, RLS e bucket/políticas. Separar dados de teste do DDL. Não expor segredos.

Arquitetura, instalação, implantação, testes e backup podem ser apêndices e documentos do repositório, sem remover os quatro capítulos exigidos. Gerar DOCX/PDF e verificar visualmente todas as páginas antes da entrega; nesta sessão não são artefatos finais pedidos nem produzidos.

Fonte de verdade: **migrations versionadas + catálogo do Supabase em que foram aplicadas do zero**. Extrair `information_schema` e `pg_catalog` para nomes/tipos/nulabilidade/defaults/PK/FK/CHECK/UNIQUE/índices/RLS/grants; gerar dicionário, tipos TS e catálogo JSON. Script de verificação compara o catálogo com o contrato aprovado e a documentação gerada. O DER brModelo terá revisão cruzada a partir desse catálogo; não prometer comparação automática completa de um formato nativo ainda não investigado. Se viável extrair metadados do arquivo brModelo, adicionar checagem; caso contrário manter checklist manual explícito.

Rastrear RF/RN → tabela/constraint/policy/RPC → teste → seção acadêmica. Congelar migrations da entrega e regenerar dicionário/tipos/SQL incorporado após qualquer alteração. Não afirmar pontuação máxima garantida: evidenciar cada critério e cumprir exigências conhecidas.

## 14. Estratégia de testes e critérios de prova

| Grupo | Cenários essenciais planejados | Evidência esperada |
|---|---|---|
| SQL e integridade | Instalação do zero; FK inválida; pasta de outro usuário; nomes vazios/duplicados; UUID/JSON inválidos; limites; exclusão com dependências | Saída de migrations/testes SQL e catálogo extraído |
| RLS/RPC | Usuários A/B/anônimo; SELECT/INSERT/UPDATE/DELETE diretos; RPCs próprias/cruzadas; troca de proprietário; EXECUTE indevido; JWT expirado | Testes com JWTs reais de teste e resultados permitidos/negados |
| Storage | Download/listagem/upload/overwrite/delete por A/B/anônimo; caminhos falsos; quadro excluindo; MIME/tamanho; URLs assinadas se usadas | Requests e asserts sem gravar tokens em evidências |
| Concorrência | Duas escritas com mesma revisão; rename contra save; operação repetida; resposta perdida; exclusão durante envio | Só uma revisão vence; cópia perdedora preservada |
| Editor/adapter | Formas/textos/setas/imagem; import/export nativo; load sem save acidental; troca de quadro limpa undo; referências corrompidas | Round-trip e cena reaberta corretamente |
| Sincronização | Debounce sob movimento; edição durante request; offline/online; falha/quota; rascunho após reload; falha IndexedDB | Quantidade limitada de requests e estados corretos |
| E2E | Cadastro OAuth; múltiplos quadros; pastas; rename; exclusão com confirmação/retry; logout; dois usuários | Playwright com dados fictícios e relatório |
| Recuperação | Salvar com imagem, fechar sessão, apagar dados do site ou usar contexto limpo, login, reabrir | Conteúdo e bytes recuperados da nuvem |
| Backup | Exportar/reimportar .excalidraw; dump + Storage restaurados em ambiente descartável | Relatório de restauração, sem contaminar produção |
| Qualidade | Build, typecheck, lint; tema claro/escuro; teclado, foco, modal e viewport móvel | Comandos aprovados e inspeção visual |

Testes de banco devem cobrir a API com papéis reais: executar tudo como postgres/service_role não prova RLS. Usuários de teste provisionados por Auth API/CLI apropriada, não por senhas de produção embutidas em SQL. Usar pgTAP/Supabase test db se o ambiente oferecer suporte e testes JS de integração para Data API/Storage. Relatórios distinguem setup, testes locais e cloud.

**Executado nesta sessão:** inventário local; leitura do template público completo em texto; clone e inspeção estática do commit; leitura de manifestos, persistência, serialização, menus/licença/configs; consulta às fontes oficiais/registry; verificação de ferramentas no PATH. **Não executado:** migrations, banco real, RLS, Auth, upload, build, unitários, E2E, backup/restauração ou implantação. A presença de código de testes upstream não conta como teste executado.

## 15. Limitações verificadas dos serviços gratuitos

Consulta em 27/11/2026; reconferir no momento de provisionamento. Valores anunciados pelo serviço não representam capacidade ilimitada do produto.

| Serviço | Limites/condições oficiais relevantes | Consequência |
|---|---|---|
| Supabase Free | US$0; até 2 projetos ativos; 500 MB banco; 1 GB arquivos; 50 mil MAU; 5 GB egress e 5 GB cached egress; CPU compartilhada e 500 MB RAM | MVP pequeno; monitorar uso; JSON sem base64; não carregar cenas na listagem |
| Supabase Free / atividade | Pausa após uma semana de inatividade; documentação de pausa considera janela de baixa atividade de 7 dias e atualmente permite restaurar pelo Dashboard em até um ano | Não garantir disponibilidade contínua; verificar projeto antes da apresentação; não usar keepalive artificial |
| Storage Free | Upload máximo global de 50 MB por arquivo, bucket pode restringir mais | Limite inicial do produto é menor; compressão nativa e validação |
| E-mail Auth padrão | Restrito a endereços autorizados da equipe; 2 mensagens/hora; sem garantia de entrega | Escolher GitHub OAuth no MVP; SMTP próprio seria dependência adicional |
| Backup Supabase | Free precisa de exportação própria; backups gerenciados diários são apresentados nos planos pagos; dump não inclui bytes de Storage | Dump e cópia de objetos separados; exportação portátil; teste de restauração |
| Cloudflare Pages Free | 500 builds/mês; um build simultâneo; timeout de 20 min; 20 mil arquivos/site; 25 MiB por asset | Adequado à SPA; medir fontes/bundle; imagens de usuário ficam no Supabase |

Não somar os dois tipos de egress como se todo tráfego pudesse usar livremente qualquer uma das cotas. Requisições API anunciadas como ilimitadas continuam sujeitas a recursos, tráfego e políticas do serviço. Não habilitar extras pagos, domínio próprio pago, PITR ou upgrade automático. Free não substitui backup nem oferece garantia de continuidade. SMTP gratuito externo não foi selecionado/verificado e não integra a promessa de custo zero deste MVP.

Estimativa de consumo deve ser medida: uma cena de 200 KB enviada 100 vezes representa aproximadamente 20 MB de payload antes de overhead; imagens de 5 MB baixadas 100 vezes representam cerca de 500 MB. Isso é exemplo de tráfego, não estimativa de armazenamento multiplicado por autosave nem medição real da aplicação.

## 16. Riscos técnicos e respostas

| Risco | Resposta e validação |
|---|---|
| Divergência docs/master/release | Pin da release, adapter público e round-trip com imagem antes da nuvem |
| Autosave não fornecido pelo componente | Cache próprio por usuário/quadro/aba; fila e estados explícitos |
| Sobrescrita por aba antiga | RPC CAS sem DML direto; conflito preserva rascunho |
| Commit ocorreu e resposta sumiu | Identificador de operação, consulta de revisão e recuperação conservadora |
| Imagem enviada sem cena ou cena sem imagem | Upload antes do commit; validação de referências e retry idempotente |
| Objetos órfãos/exclusão incompleta | Estado excluindo, retomada e reconciliação; não fingir transação SQL+Storage |
| Dados acadêmicos divergentes | Catálogo aplicado como fonte, geração e revisão do DER brModelo |
| Auth por e-mail indisponível no Free | OAuth GitHub explícito; não desativar confirmação como atalho de produção |
| Free pausado/cota atingida | Monitorar, exportar/backup, informar erro e recuperar projeto antes da demo |
| RLS contornada por função privilegiada | Auth explícito, privilégios mínimos, search_path e testes cruzados |
| VM sem Docker/limites de instalação | Projeto remoto novo dedicado após sessão pronta; nenhum servidor local permanente |
| Conta OAuth externa indisponível | Rascunho/exportação existentes continuam recuperáveis localmente; acesso cloud aguarda autenticação |
| JSON/import muito grande ou malformado | Limites, validação, tratamento de erros; medir UI e memória |
| Dependência de assets remotos | Servir assets fixados no host e verificar fontes em produção |
| Pouco tempo | E1/E2 primeiro; sem histórico/compartilhamento; congelar escopo após contrato |

## 17. Automação futura e intervenção humana

Após aprovação, automatizar localmente geração de migrations/docs/tipos, execução de testes, build, seeds fictícios e conferência de consistência. Preferir CLI/API; usar navegador quando configuração gráfica for mais eficiente.

Operações futuras pelo navegador preparado: criar **projeto Supabase novo gratuito**, conferir região/cotas, configurar provedor OAuth e redirects, aplicar/revisar SQL quando CLI não for possível, criar bucket privado/políticas, inspecionar dados fictícios/logs, executar cenários da aplicação e configurar host gratuito. Quando CLI/API fornecerem reprodução melhor, registrar comandos equivalentes e preservar migrations no Git. Não alterar projetos existentes sem relação com o trabalho.

Protocolo obrigatório do usuário: antes de plataforma autenticada, informar plataforma, URL exata e condições; aguardar confirmação de sessão pronta; depois assumir somente operações autorizadas. Não tentar login, solicitar senha ou contornar MFA/CAPTCHA. Agrupar plataformas por etapa e fazer trabalho local independente enquanto a sessão não estiver pronta.

| Etapa futura | URL que será solicitada | Preparação/intervenção humana |
|---|---|---|
| Banco/Auth | https://supabase.com/dashboard | Usuário faz login; confirma sessão pronta e organização onde criar projeto novo; informar se os 2 projetos grátis já estão ocupados |
| Versionamento/OAuth | https://github.com/ e https://github.com/settings/developers | Login; permissões para repositório novo e OAuth App; consentimentos exigidos pelo provedor |
| Hospedagem | https://dash.cloudflare.com/ | Login e sessão pronta; autorizar publicação externa e vínculo do repositório quando aplicável |
| Teste de cadastro | URL local ou futura URL publicada, a ser informada | Login/consentimento OAuth pelo usuário se exigido; contas de teste separadas |

Não é necessário preparar sessões autenticadas para concluir este planejamento. Permissões ausentes, MFA, CAPTCHA, limite de projeto gratuito ocupado, contratação, exclusão irreversível e publicação ainda não autorizada requerem intervenção. Se a criação do projeto exigir senha administrativa, o usuário a define/guarda na interface sem enviá-la no chat. Segredos de integração devem ser transferidos diretamente para o local seguro apropriado, nunca para evidências ou documentos.

Também faltam instituição, turma e integrantes para a capa final. Eles não bloqueiam modelagem ou desenvolvimento local. A instalação/uso da versão adequada do brModelo precisa ser verificada antes da entrega do DER; se exigir interação manual do sistema operacional, pedir somente essa intervenção concreta.

## 18. Backup, checklist e sequência mais rápida

Backup pessoal mínimo: exportação `.excalidraw` completa a qualquer momento e instrução clara para guardá-la fora do armazenamento do site. Backup operacional: schema/migrations + dump de dados + cópia dos objetos privados e manifesto com hashes, guardados fora do projeto Supabase. Não incluir tokens; proteger dados pessoais; documentar autenticação/identidades no processo de restauração e confirmar que o método CLI não omite dependências necessárias. Testar restauração em ambiente descartável, não apenas a criação do arquivo. Não automatizar publicação de backups privados no Git.

Checklist para considerar a implementação concluída (todos pendentes nesta sessão):

- [ ] Plano aprovado; escopo e contrato de dados congelados.
- [ ] Migrations funcionam do zero em Supabase limpo, incluindo dependências Auth/Storage.
- [ ] Quatro tabelas, constraints, FK composta, índices, grants, RPCs e RLS verificados.
- [ ] DER nativo brModelo e exportações legíveis correspondem ao catálogo.
- [ ] Dicionário e SQL possuem os mesmos nomes, tipos, nulabilidade e restrições do DER.
- [ ] Documentação segue capa + quatro capítulos do modelo e evidencia os quatro critérios.
- [ ] Cadastro real OAuth cria identidade/perfil; login/logout e redirects funcionam.
- [ ] Criar/listar/abrir/editar/renomear/excluir quadros e organizar pastas funciona.
- [ ] Save manual e automático não disparam por movimento de mouse.
- [ ] Imagens retornam em outro contexto limpo e na exportação/importação nativa.
- [ ] Conteúdo sincronizado sobrevive à limpeza dos dados do navegador.
- [ ] Anônimo e usuário B não acessam nem alteram quadro/arquivo privado de A.
- [ ] CAS, duas abas, offline, quota, falha de cache e confirmação perdida estão testados.
- [ ] Exclusão interrompida pode ser retomada e não deixa sucesso falso.
- [ ] Build/typecheck/lint/testes essenciais passaram; resultados registrados como executados.
- [ ] README, instruções, exemplos de ambiente, avisos de licença e runbook de backup completos.
- [ ] Backup e restauração testados; cotas e limites explicados ao usuário.
- [ ] Após autorização, frontend publicado em host gratuito; smoke test real concluído.
- [ ] Aplicação continua disponível sem servidor na VM do usuário, sujeita às condições Free documentadas.

Sequência recomendada imediatamente após aprovação: **(1)** migrations/testes do banco; **(2)** DER/dicionário/documento acadêmico; **(3)** protótipo pacote+imagem+build; **(4)** OAuth e CRUD; **(5)** save manual completo e recuperação; **(6)** autosave/cache/CAS/erros; **(7)** evidências e revisão final; **(8)** publicação autorizada. Não iniciar por colaboração, redesenho do editor ou histórico.

## Referências oficiais

Refinamento de 01/12/2026: testes práticos do editor passam a incluir movimento reduzido por padrão e seleção opcional do Chrome instalado. Regra CSS de acessibilidade usa duração de transição exatamente zero: duração não nula criava uma transição de largura na textarea nativa. Diagnóstico A/B, regressão e implantação registrados em PROGRESS.md e docs/editor-stability.md. Sem alteração de arquitetura ou schema.

Fontes consultadas em 27/11/2026; verificar novamente informações comerciais na implantação.

- [Código-fonte oficial, commit investigado](https://github.com/excalidraw/excalidraw/tree/f4e5226a3d84d51758e5967c23674f3671c11ea5), [organização](https://github.com/excalidraw), [aplicação pública](https://excalidraw.com/) e [SDK oficial](https://plus.excalidraw.com/docs/sdk).
- [Instalação do SDK](https://plus.excalidraw.com/docs/sdk/excalidraw/installation), [props](https://plus.excalidraw.com/docs/sdk/excalidraw/api/props), [API imperativa](https://plus.excalidraw.com/docs/sdk/excalidraw/api/props/excalidraw-api), [utilitários](https://plus.excalidraw.com/docs/sdk/excalidraw/api/utils), [MainMenu](https://plus.excalidraw.com/docs/sdk/excalidraw/api/children-components/main-menu) e [FAQ](https://plus.excalidraw.com/docs/sdk/excalidraw/faq).
- [Manifesto do pacote](https://github.com/excalidraw/excalidraw/blob/f4e5226a3d84d51758e5967c23674f3671c11ea5/packages/excalidraw/package.json), [registry npm público](https://registry.npmjs.org/@excalidraw%2fexcalidraw/latest).
- [Modelo acadêmico obrigatório](https://docs.google.com/document/d/1HcVGTYTMM2S3R50ggjXw2NRh3xSQZxN0QcdNJEqHEgc/).
- [Supabase preços](https://supabase.com/pricing), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [gestão de perfis/Auth](https://supabase.com/docs/guides/auth/managing-user-data), [funções PostgreSQL](https://supabase.com/docs/guides/database/functions).
- [GitHub OAuth no Supabase](https://supabase.com/docs/guides/auth/social-sign-in/auth-github), [restrições SMTP](https://supabase.com/docs/guides/auth/auth-smtp).
- [Storage access control](https://supabase.com/docs/guides/storage/security/access-control), [limites de arquivo](https://supabase.com/docs/guides/storage/uploads/file-limits), [remoção de objetos](https://supabase.com/docs/guides/storage/management/delete-objects).
- [Pausa Free](https://supabase.com/docs/guides/platform/free-project-pausing), [backups](https://supabase.com/docs/guides/platform/backups), [isolamento transacional PostgreSQL](https://www.postgresql.org/docs/current/transaction-iso.html).
- [Cloudflare Pages limites](https://developers.cloudflare.com/pages/platform/limits/).
