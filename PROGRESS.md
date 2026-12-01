> Registro cronológico: o estado atual está na seção mais recente. Pendências de sessões/publicação em seções anteriores são históricas.

# Progresso da implementação

Atualizado em 27/11/2026. Plano aprovado pelo usuário; implementação local concluída nesta etapa. **MVP ainda não validado de ponta a ponta: faltam projeto Supabase/OAuth e demonstração real em contexto limpo.**

## Concluído e verificado localmente

- Repositório Git em main, estrutura React/TypeScript/Vite e dependências npm, sem Docker ou instalação administrativa.
- Excalidraw oficial 0.18.1, CSS/fontes locais e avisos MIT/fontes preservados.
- Migration com quatro tabelas, constraints, índices, FK composta pasta/proprietário, triggers, RPCs CAS, grants, RLS e bucket privado.
- Frontend real: OAuth GitHub preparado, quadros/pastas CRUD, editor, temas, save manual/auto, upload privado SHA-256 e download com integridade, import/export completo.
- Cache IndexedDB por usuário/quadro/aba, retry, conflitos e salvar cópia. Corrigidas perdas potenciais de edição durante cópia e exportação indisponível quando cloud falha; exclusão interrompe em falta de progresso.
- DER .brM3 gerado e reaberto no brModelo oficial 3.3.2, inclusive desktop. Quatro tabelas de domínio + auth.users externa, 27 colunas representadas e 5 FKs. PNG 4560×3560.
- Documentação acadêmica gerada do catálogo PostgreSQL local aplicado: minimundo, requisitos/regras, DER, dicionário e SQL completo. DOCX/PDF de 15 páginas, revisados visualmente; capa com campos explícitos pendentes.
- Scripts de geração e checagem de consistência; README/AGENTS, arquitetura, instalação/implantação e backup documentados.

## Testes efetivamente executados

| Verificação | Resultado | Limite |
|---|---|---|
| npm run test:db:local | 18 grupos aprovados | PostgreSQL/PGlite com substitutos SQL Auth/Storage; não prova cloud/bytes |
| npm test | 8 testes aprovados | Bytes/hash, entradas inválidas e limites imagem/JSON |
| typecheck, lint, format:check | Passaram | Aplicação src |
| npm run build | Passou | Build estático; aviso de chunks grandes do editor/diagramas |
| Playwright Chromium | Passou; zero pageerrors | Login sem configuração, temas desktop/móvel, round-trip adapter com imagem, montagem real do editor isolado |
| brModelo round-trip | Passou | Nomes/tipos/NULL/PK/UNIQUE/FK e referências comparados ao catálogo local; abertura desktop registrada |
| npm run check:model | Passou | Hash catálogo/docs/DER, migrations, SQL normalizado, dicionário e RLS |
| npm run test:cloud:check | Passou sem rede | Pré-validação do script; não é teste remoto |
| npm audit produção | 0 crítico/alto/moderado; 4 baixos | Alertas baixos transitivos editor/Mermaid/KaTeX permanecem |
| DOCX/PDF | Exportado no Word; páginas inspecionadas | render_docx.py falhou por ausência de LibreOffice; usado Word instalado |

Uma execução inicial de npm test coletou o clone upstream e falhou em suites que dependem do monorepo original. Corrigido o escopo Vitest para src/**/*.test.ts; execução final de 8 testes passou. O comparador SQL foi ajustado para normalizar CRLF Windows/Unix, sem diferenças de conteúdo.

Overrides específicos de nanoid e lodash-es eliminaram alertas altos da primeira auditoria; editor revalidado após ajuste. Não houve downgrade do Excalidraw.

## Não executado e não declarado concluído

- Projeto/migrations Supabase remoto, catálogo remoto, OAuth GitHub real.
- Data API/Storage reais com duas contas fictícias.
- Demonstração completa: salvar desenho+imagem, logout, contexto limpo, login e recuperação.
- Backup/restauração operacional real do banco e Storage.
- Publicação Cloudflare e repositório GitHub remoto.

## Pendências humanas e próximas ações

1. Confirmar sessões prontas em https://supabase.com/dashboard (organização para projeto novo Free) e https://github.com/settings/developers (OAuth App). Solicitação enviada; nenhuma sessão autenticada usada sem confirmação.
2. Se Supabase exigir senha administrativa, usuário a define no painel sem enviar no chat.
3. Instituição e cinco integrantes recebidos e incorporados à capa. Falta somente informar a turma. Dados de geração da capa preservados localmente em work/capa.json.
4. Publicação externa exige autorização específica posterior.

Após confirmação: criar projeto dedicado, configurar OAuth, aplicar migrations, executar testes remotos e cenário principal; extrair catálogo remoto, regenerar DER/dicionário/documento e registrar resultados. Cloudflare preparado/documentado, sem publicação não autorizada.

## Revisão acadêmica solicitada

Documentação anterior preservada. Reconstrução a partir do DOCX público original e do PDF obrigatório do professor, com inspeção individual das 6 páginas de referência e 15 anteriores. Revisão final de 8 páginas: capa sem número, apresentação em uma página, DER na terceira página A4 paisagem, dicionário de cinco colunas com tabelas inteiras e modelo físico com destaque de sintaxe.

Todas as 8 páginas finais foram renderizadas e abertas individualmente; usada confirmação em alta resolução e Poppler. DER reorganizado usando classes oficiais do brModelo e validado por reabertura nativa. DDL formatado executado em PostgreSQL/PGlite e comparado com o original: 26 colunas, tipos, nulabilidade e valores padrão iguais. SQL integral separado tem hash idêntico à migration; mecanismos complementares explicitamente indicados no documento. Nenhuma mudança de schema ou arquitetura.

Entregáveis revisados têm nomes próprios com sufixo revisada/revisado; arquivos anteriores não foram sobrescritos. Esta revisão não declara validação Supabase Cloud.

## Retomada em 30/11/2026

Turma confirmada: 1ºA, já incorporada à capa. Revisão acadêmica concluída após nova inspeção individual das oito páginas. Corrigida falha de exportação Word que omitia o cabeçalho da tabela ARQUIVOS_QUADRO: tabelas inteiras usam cabeçalho normal sem repetição. Documentos anteriores preservados. SQL integral continua idêntico à migration; comparação de DDL formatado executada novamente com sucesso local. Pendência externa permanece: confirmação das sessões Supabase/GitHub para configuração e validação remota.

O PDF de entrega usa páginas de impressão em 200 dpi para eliminar omissões de glifos da exportação Word em certas escalas. DOCX editável e exportação vetorial original permanecem preservados; o PDF de impressão não tem texto selecionável. DER nativo e PNG de alta resolução acompanham a entrega.

## Refinamentos aprovados e implantação autorizada

Publicação externa gratuita autorizada pelo usuário em 30/11/2026. Preparação conjunta das sessões Supabase/GitHub/Cloudflare solicitada; aguarda confirmação antes de interação autenticada.

Mantidas oito páginas; DER em paisagem com legenda explícita de PK/FK/chaves compostas. Corrigida largura de Links para na tabela QUADROS. PDF agora usa texto nativo pesquisável/selecionável e linhas vetoriais, reconstruídos das posições e fontes da exportação Word; somente o DER permanece imagem de alta resolução, sem rasterizar páginas. DOCX contém quatro tabelas editáveis e não tem proteção de edição. SQL integral no ZIP corresponde byte a byte à migration. Relatório outputs/verificacao-refinamentos.json. Todas as oito páginas renderizadas e inspecionadas após os ajustes.

## Provisionamento remoto iniciado

Sessões Supabase/GitHub/Cloudflare confirmadas pelo usuário. Organização nova Excalidraw Cloud (zdohsesayqnusavprate), Free; projeto novo excalidraw-cloud (mbhgkjekulzhdyvpgqge), sa-east-1, saudável. Nenhum projeto anterior alterado. Data API ativada; grants automáticos de novas tabelas desativados. Credencial técnica guardada protegida por DPAPI local em work/.secrets (ignorado pelo Git). Próximo: aplicar migration, configurar OAuth e hospedagem, validar isolamento e recuperação no serviço real.

## Implantação e validação remota — 30/11/2026

- Projeto Supabase dedicado `mbhgkjekulzhdyvpgqge`, organização Excalidraw Cloud Free, região São Paulo; migration integral executada com sucesso no SQL Editor. Tabelas, constraints, índices, triggers, funções, RLS e bucket privado configurados.
- Frontend publicado por Direct Upload em https://excalidraw-cloud-7ya.pages.dev, com URL e chave publishable dedicadas. HTTPS acessado com Chromium/Playwright; sem servidor permanente na VM.
- Repositório privado criado: https://github.com/Khaos41x/excalidraw-cloud. Push registrado abaixo quando confirmado.
- Site URL e três redirects exatos configurados no Supabase: produção, localhost:5173 e 127.0.0.1:5173.
- OAuth App GitHub criado (ID 4069982), callback dedicado registrado. GitHub exige confirmação pessoal de identidade ao gerar o client secret. Provedor GitHub no Supabase e teste OAuth permanecem pendentes desse passo humano obrigatório. Homepage temporária do OAuth App ainda precisa ser atualizada ao endereço de produção.
- Dez grupos do `npm run test:cloud` passaram no Supabase real: Auth fictício A/B, RPC, isolamento anônimo/cruzado, imagens privadas, metadados, revisão antiga, repetição imediata, recuperação sem cache e exclusão. Limpeza dessa execução passou. Relatório `outputs/testes-cloud.json`.
- Catálogo real exportado pelo SQL Editor para `docs/modelo/catalogo-remoto.json`: quatro tabelas, 26 colunas; `node scripts/check-remote-catalog.mjs` passou para colunas/defaults/constraints/índices/RLS. Diferenças limitadas a ordenação e metadados adicionais da extração. Documentação acadêmica aprovada preservada, sem alteração estética ou de schema.
- Playwright em produção exercitou criação de pasta/quadro, desenho de retângulo, inserção de PNG pela interface do editor oficial, gravação manual, falha de rede explícita com exportação preservada, reconexão, logout, contexto Chromium novo sem cache, recuperação de elementos e bytes exatos, importação nativa em outro quadro e isolamento visual da segunda conta. Sessões Auth fictícias válidas foram fornecidas ao contexto: isso NÃO comprova o OAuth GitHub. Seletor de imagem usou fallback HTML sem File System Access API no Chromium headless.
- Script reproduzível `scripts/test-production.mjs` usa JWTs fictícios de `.env.test`; não utiliza chave administrativa. Objetos de demonstração permanecem somente nas contas fictícias. Relatório `outputs/testes-producao.json`, screenshots em `outputs/producao-*`.
- Auditoria encontrou alertas críticos somente no Vitest de desenvolvimento. Atualizado para 5.1.2, compatível com Node 22.12/Vite existentes conforme guia oficial. Oito testes unitários passaram novamente; typecheck, lint e check:model passaram. Auditoria final: quatro alertas baixos transitivos do editor; nenhum moderado/alto/crítico.
- Chave administrativa dedicada foi protegida por DPAPI em `work/.secrets`, fora do Git e do build, usada somente para preparar contas fictícias sem envio de e-mail. Testes de isolamento usam exclusivamente chave pública e JWTs A/B. Falha inicial de transferência segura corrigida com PowerShell 7; não se deve confiar na antiga cópia da senha do banco sem validá-la. Nenhuma necessidade de senha do banco para o frontend.

Próximo passo: usuário concluir confirmação pessoal do GitHub; então concluir segredo OAuth/provedor, atualizar homepage, validar login/cadastro OAuth no domínio público e ensaio final. Não declarar entrega completa antes disso.

Push confirmado no GitHub privado: commit `6560464` em `origin/main`, verificado por `git ls-remote`. Pacote acadêmico final, fontes, migrations, catálogo remoto e relatórios reais incluídos. Sem segredos no conteúdo staged; arquivos binários marcados em .gitattributes para preservar bytes. Teste reproduzível de produção final passou com zero pageerrors e confirmação do autosave; relatório atualizado no repositório.

Retomada após confirmação GitHub: aba 2 em `https://github.com/settings/applications/4069982/client_secret`, tela Confirm access. Concluir confirmação pessoal e geração do client secret na própria interface, sem enviar no chat. Em seguida configurar provedor GitHub no Supabase dedicado e substituir homepage temporária pelo domínio Pages; testar OAuth publicamente. As demais plataformas continuam autenticadas; não solicitar criação manual de recursos.

## OAuth concluído e entrega funcional — 30/11/2026

Usuário concluiu a confirmação pessoal e gerou o segredo do OAuth App GitHub. Segredo transferido diretamente para o provedor GitHub do Supabase dedicado, sem saída em logs/Git/variáveis VITE. Provedor confirmado ENABLED. Homepage atualizada ao domínio de produção; callback exato mantido, sem wildcard.

Cadastro OAuth no primeiro acesso funcionou: GitHub → callback Supabase → domínio Pages → painel de quadros. Solicitado somente `user:email`. Importação de quadro fictício com PNG e salvamento na conta autenticada passaram. Logout, fechamento da aba, nova aba, novo login OAuth e reabertura recuperaram o quadro e a imagem. Comparação das exportações antes/depois: elementos idênticos e arquivos com id, MIME, created e bytes idênticos. Relatório `outputs/testes-oauth.json`.

Limite da evidência: a nova aba do navegador integrado compartilha armazenamento por origem; não declarar esse ensaio isoladamente como limpeza de cache. O contexto Chromium realmente novo sem cache foi testado separadamente com contas fictícias e JWT Auth válido, no domínio público, conforme `outputs/testes-producao.json`. Em conjunto, os testes verificam o fluxo OAuth real e a independência da persistência em relação aos dados locais.

Aplicação funcional disponível, banco privado real configurado, código e pacote acadêmico no repositório privado. Documentação de uso e implantação atualizada. Nenhum backend permanente na VM. Cotas e pausa por inatividade do plano gratuito se aplicam; quatro alertas baixos transitivos do editor permanecem. Backup/exportação nativa testado; restauração operacional completa de banco+Storage não foi executada.

### Correção verificada de concorrência na entrega

Teste adicional de duas abas revelou revisões indevidas ao abrir uma cena: JSONB altera a ordem das propriedades, e o editor restaura `boundElements: null` como lista vazia. Comparação da cena agora ignora a ordem de propriedades e reconhece esses vínculos vazios equivalentes, mantendo ordem das camadas e mudanças reais. Sem alteração de banco/arquitetura.

Onze testes unitários passaram, incluindo regressões de JSONB, camadas e vínculos. Typecheck, lint e build passaram. Build corrigido publicado no mesmo Cloudflare Pages, pacote completo com 367 arquivos e CRC ZIP conferido; HTML de produção comparado com o build local e idêntico.

Teste real de concorrência na versão final passou: primeira aba grava uma nova revisão; segunda aba recebe conflito; losango pendente permanece no arquivo exportado; “Salvar como novo quadro” cria cópia independente sincronizada. Relatório `outputs/testes-concorrencia-ui.json`; script `scripts/test-concurrency.mjs`, com sessões fictícias do projeto dedicado. As tentativas iniciais que revelaram a falha NÃO são contadas como aprovadas.

Regressão final após publicação da correção: `npm run test:production` passou novamente — autosave confirmado por resposta RPC real, desenho/PNG, salvamento manual, falha offline, reconexão, logout, contexto Chromium novo sem cache, bytes recuperados, importação/exportação e isolamento visual B; zero pageerrors. Relatório atualizado. Nenhuma pendência de login/implantação; limites restantes são cotas/pausa Free, alertas transitivos baixos e restauração operacional não ensaiada.

## Estabilização do editor iniciada — 01/12/2026

Reprodução real no navegador integrado, comparação com excalidraw.com, gravação e amostragem por frame em Chromium. Pacote 0.18.1 isolado sem persistência reproduziu o mesmo deslocamento: largura fracionária/origem central da caixa de texto geravam scroll interno de 1 px em quadros renderizados. Editor original atual: zero. Backport localizado do posicionamento da fonte oficial reduziu a zero no componente isolado e na aplicação local. Nada foi resolvido por CSS que esconda o problema.

NativeCanvas isolado dos estados de persistência, filtro de mudanças relevantes e base64 fora da serialização por tecla. Estilos genéricos da aplicação não atingem mais os controles nativos. Botão principal manual removido; autosave padrão, indicador fixo, offline e retentativa de erro. Menu e Ctrl+S opcionais preservados; nenhuma afirmação acadêmica exige mudar os oito documentos/páginas aprovados. Nenhuma migration/schema alterado.

Onze testes unitários, três testes geométricos do backport, typecheck, lint, 18 grupos SQL locais e build executados com sucesso nesta etapa. Teste SQL local regenerou somente metadados de data do catálogo; conteúdo semântico comparado e cópia acadêmica original preservada. check:model e comparação remota passaram. Regressão de browser ainda em execução; resultados finais registrados após a conclusão. Detalhes e fonte em docs/editor-stability.md.

Após instalação limpa: postinstall reaplicou automaticamente o backport em dev/prod, testes e build passaram. Um Vite antigo do próprio workspace mantinha esbuild.exe aberto e bloqueou a primeira tentativa npm ci no Windows; encerrados somente esses processos locais e npm ci executado novamente com sucesso. Auditoria identificou advisory novo em cross-spawn; atualização transitiva compatível eliminou o crítico, restando quatro alertas baixos do editor.

Teste ampliado real passou para redimensionamento, desenho livre e pan. Ao conferir a reabertura de traços livres, foi verificada a normalização nativa de lastCommittedPoint (marcador temporário do ponteiro), além de boundElements nulo/lista vazia. Comparação ajustada para não criar revisão artificial por esse marcador, preservando todos os pontos reais do traço; incluído teste de regressão. Total agora: 12 testes unitários e três geométricos aprovados. Comparador do ensaio de recuperação normaliza somente essas duas representações nativas equivalentes; texto, pontos, geometria, propriedades e bytes continuam comparados.

Ação de tema do menu precisou ser explicitamente habilitada em UIOptions por haver tema controlado externamente. Integração usa componente nativo ToggleTheme e mantém estado claro/escuro do aplicativo, sem recriar seletor. Versão final e ensaios de produção ainda em conclusão; não inferir aprovação total das tentativas intermediárias.

### Estabilização publicada e validada — 01/12/2026

Versão corrigida publicada no mesmo endereço https://excalidraw-cloud-7ya.pages.dev. Pacote Direct Upload com 367 arquivos e CRC verificado; HTML público corresponde ao build local (`assets/index-DdTMcSG0.js`). Inspeção final no navegador integrado confirmou esse bundle, digitação real com acentos, foco preservado, confirmação remota e menus legíveis nos dois temas. Ajustada também a regra CSS de botões escuros que afetava controles nativos. Ponte de tema reconhece somente transições nativas novas, evitando ciclos React entre o menu/atalho e o tema controlado.

Resultados efetivamente executados nesta etapa:

- 12 testes Vitest e três testes geométricos do backport aprovados; instalação limpa, typecheck, lint, formatação e build aprovados.
- 18 grupos PostgreSQL/PGlite locais aprovados; dez grupos no Supabase real aprovados, incluindo RLS, duas contas, acesso anônimo, arquivos privados e revisão esperada. Catálogo remoto e consistência acadêmica conferidos.
- Suíte ampliada em produção: 17 cenários aprovados, 353 amostras de frames, zero deslocamento interno nos casos instrumentados de digitação que cabem na área visível, zero pageerrors, 19 gravações e um único upload de imagem. Inclui zoom 50/80/100/130/200%, texto longo/rápido, edição contínua superior a 15 segundos, requisição lenta, offline/reconexão, falha/retentativa, imagem, seleção/movimentação, resize, desenho livre, undo/redo, pan, temas, biblioteca e viewport móvel. Recuperação em contexto Chromium realmente novo compara cena e bytes. Relatório `outputs/editor-stability-production/report.json`.
- Concorrência real entre duas abas aprovada: rascunho em conflito preservado, exportação e salvamento como novo quadro. Regressão existente `npm run test:production` aprovada novamente na versão publicada: autosave, desenho/imagem, exportação/importação, falha, reconexão, contexto novo e isolamento visual entre contas fictícias.

Evidências intermediárias com falhas não são resultados finais. Capturas finais desktop, escura e móvel abertas e inspecionadas individualmente. Texto maior que a largura visível ainda usa a rolagem nativa para acompanhar o cursor; isso é distinto do deslocamento de 1 px reproduzido no texto curto. Firefox/Safari e aparelhos físicos não foram testados. Backport deve ser reavaliado ao atualizar o pacote oficial. Auditoria final: quatro alertas baixos transitivos, nenhum moderado/alto/crítico. Schema, quadros anteriores e documentos acadêmicos aprovados preservados. Servidor local temporário não participa da aplicação publicada.
