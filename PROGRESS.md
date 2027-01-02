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

### Reabertura do defeito de digitação — 01/12/2026

Usuário informou que a tremulação persistia: a entrega anterior não pode ser considerada aprovação da experiência. Investigação ampliada compara evento input, microtask, timeout e oito frames, incluindo ancestrais da textarea e linhas que ultrapassam a tela. Publicação anterior reproduziu scrollLeft=11 durante input em texto curto e até 653 durante linha longa; os testes anteriores mediam principalmente frames posteriores e linhas com quebras intencionais. Origem geométrica não era o único mecanismo. Evidência bruta em outputs/caret-investigation (somente texto fictício).

Correção local em avaliação: reserva de largura antes da inserção da tecla, margem para caret, altura suficiente aos glifos e viewport separado que acompanha o cursor via pan do canvas. Não altera texto, seleção, histórico ou cena no retorno do salvamento. Primeiro ensaio ampliado local/isolado zerou rolagem da textarea tanto no evento input quanto nos oito frames, inclusive linha longa. Ainda faltam regressões de alinhamentos/fontes, instalação limpa, produção e publicação; não declarar conclusão com base neste ensaio. Mudanças limitadas aos scripts do backport e teste. Nenhum quadro anterior/schema/documento acadêmico alterado.

### Correção do defeito mostrado no vídeo — publicação final de 01/12/2026

Vídeo do usuário (76,57 s, 50 fps) examinado em sequência e em frames ampliados. O recorte momentâneo do início de “Opa”, perto de 6,5 s, corresponde à revelação do caret dentro de uma caixa ainda estreita. Original preservado no Desktop; extrações mantidas somente em work/, sem envio ao Git nem a plataformas externas. A segunda implementação antecipa a largura antes da inserção, mantém margem para o caret, elimina o limite de largura da textarea e acompanha o cursor em viewport próprio. Corrigido também o retorno de Home/End e substituição de linha longa por curta, considerando o painel nativo. Texto, seleção e histórico continuam nativos. prebuild confere se o patch instalado corresponde ao código-fonte; uma cópia antiga não passa silenciosamente.

Resultados finais, efetivamente executados:

- `npm ci` em instalação limpa reaplicou a integração dev/prod com sucesso. 12 testes Vitest, três testes geométricos, typecheck, lint, formatação e build aprovados. Nenhuma alteração de dependências, migration ou schema nesta rodada.
- A nova regressão falhou na publicação anterior: deslocamento de 10 px no evento input. Isso demonstra a lacuna da aprovação anterior. Comparação local ampliada reproduziu 11 px em texto curto e 653 px em linha longa antes da segunda correção.
- Vinte cenários completos passaram no frontend local conectado ao Supabase real e, novamente, no endereço público corrigido. Em produção: **7.600 medições**, máximo de rolagem interna **0 durante input e nos frames**, nenhum pageerror, 35 saves e um único upload de imagem. O relatório final contém medições acumuladas antes do reload; o coletor é reiniciado pela navegação e não pode ser confundido com ausência de movimentos.
- Reprodução direta do vídeo: primeiro “O” comparado pixel a pixel após cada tecla de “Opa codex, teste”. Também passaram primeira linha fixa durante edição de outra linha, três fontes × três alinhamentos, cinco níveis de zoom, linhas sem quebra além da tela, retorno do cursor, edição durante RPC lenta, edição contínua, autosave, offline/reconexão, retentativa, imagem, ferramentas nativas, temas, biblioteca, viewport móvel e contexto realmente novo com recuperação de cena/bytes.
- Ensaio adicional em escala 125% e CPU 4× mais lenta passou nos casos de digitação, fontes/alinhamentos, linha longa, retorno do cursor e save lento. Essa execução de estresse NÃO é contada como suíte completa: o passo de digitação extensa atingiu o prazo original de 30 s da automação. Suítes completas finais foram executadas em velocidade normal. O teste passou a ter prazo explícito de 120 s para esse passo.
- `test:concurrency` passou novamente em produção, preservando o rascunho da aba desatualizada e salvando cópia. `test:production` existente passou novamente: autosave real, desenho/imagem, importação/exportação, falha, reconexão, contexto sem cache e isolamento entre contas fictícias.

Cloudflare Pages: implantação **e5518604-aad1-4d77-a912-698ebe5e1d5d**, 367 arquivos, ZIP conferido byte a byte com dist e CRC válido. HTML público e URL imutável da implantação correspondem ao build `assets/index-CUxHBsQn.js`. Houve uma tentativa de teste durante propagação que abriu o bundle anterior e não é contada como aprovação; repetição só após conferir a versão efetiva. Inspeção pessoal adicional no navegador integrado: novo quadro “QA descartável — digitação do vídeo”, texto com acentos em 100%/80%, foco e confirmação de save. Quadros existentes preservados. Capturas finais desktop/escura/móvel abertas individualmente. Documentação acadêmica inalterada.

Limites: testes Chromium; Firefox/Safari e aparelhos físicos não ensaiados. Integração de caret vinculada ao pacote 0.18.1 requer reavaliação na próxima atualização. Cotas Free e quatro alertas baixos transitivos já documentados permanecem. Não se declara ausência universal de defeitos com base nesses testes; a regressão específica do vídeo e os fluxos listados foram aprovados.

### Nova reabertura: causa confirmada na preferência de movimento reduzido

Usuário informou persistência após a segunda entrega. O defeito continuou sendo tratado como aberto. Inspeção na janela real do Chrome 158 instalado no Windows confirmou bundle novo, sem atribuir o problema a cache ou ao usuário. Teste isolado com teclas físicas: sem rolagem. Aplicação completa, mesma máquina: 1.250 amostras e até 17 px de rolagem; largura declarada 18 px enquanto clientWidth permanecia 10 px.

Causa diretamente observada: preferência `prefers-reduced-motion: reduce` ativa e regra global da própria aplicação `transition-duration: 0.01ms !important`. Como transition-property nativa é all, essa regra CRIAVA uma CSSTransition de width onde não deveria existir transição. Chrome confirmou animação de largura com duração 0,01 ms. A largura ficava temporariamente antiga e o navegador rolava o texto para revelar o caret. Ensaios anteriores não emulavam essa preferência e por isso não reproduziam o mesmo ambiente.

Ensaio A/B na mesma aba real, sem mudar preferências do sistema, extensões ou editor: alterar somente a duração para 0s eliminou a CSSTransition e produziu 510 amostras com rolagem máxima zero. Correção aplicada em src/styles.css, na origem da regra. Registros brutos, capturas nativas e o vídeo do usuário permanecem privados em work/ e nos caminhos originais; somente resumo fictício será versionado. Quadro novo “QA Windows — entrada física” usado para o ensaio; demais quadros preservados.

Novo teste com Chrome instalado e reducedMotion=reduce falhou na publicação anterior (esperado 0s, recebido 1e-05s), reproduzindo a causa. Não reutilizar a aprovação das duas entregas anteriores como confirmação deste defeito.

Validação final desta correção, efetivamente concluída:

- Typecheck, 12 testes unitários, lint e build aprovados. O patch instalado do editor foi verificado pelo prebuild; não houve alteração de dependências, schema ou migrations.
- Suíte completa de 21 cenários aprovada no frontend local conectado ao Supabase real e novamente na produção publicada. Ambas com Chrome instalado 158.0.8127.88 e movimento reduzido ativo: 7.600 medições por execução, rolagem interna máxima zero durante input e frames, nenhum pageerror. Produção: 29 saves e somente um upload de imagem. Relatórios locais e de produção versionados separadamente.
- Regressões existentes de concorrência entre abas e produção passaram novamente, incluindo preservação do conflito, cópia independente, importação/exportação, falha/reconexão, imagens e recuperação integral em contexto novo. Essas automações usam sessões fictícias válidas; não reexecutam OAuth.
- No Chrome real do usuário, recarregamento completo confirmou bundle publicado novo e transition-duration=0s. Repetido teste com teclas físicas, múltiplas linhas e exclusão no quadro descartável; confirmação de todas as alterações salvas observada. Coletores temporários removidos pelo recarregamento. Preferências do Windows e extensões não foram alteradas.
- Capturas finais desktop, tema escuro e viewport móvel renderizadas e inspecionadas individualmente. Documentação acadêmica aprovada, quadros anteriores e banco preservados.

Cloudflare Pages: implantação **9d609f24-0545-40d1-9f1c-9350ac11cc73**, 367 arquivos conferidos com dist. Build ativo `assets/index-D5yONzKV.js`, CSS `assets/index-B45X6a4b.css`; HTML público idêntico ao build local. Endereço: https://excalidraw-cloud-7ya.pages.dev/. `npm run test:editor` agora emula movimento reduzido por padrão; para repetir no Chrome instalado, definir CLOUD_TEST_BROWSER_CHANNEL=chrome. CLOUD_TEST_REDUCED_MOTION=no-preference permite ensaio complementar.

Resumo do A/B nativo: outputs/reduced-motion-native-regression.json. Falha anterior comprovada: outputs/motion-before-regression/report.json. Limites mantidos: Firefox/Safari e aparelhos físicos não testados; OAuth validado em entrega anterior, sem nova execução nesta rodada. Não se afirma ausência universal de defeitos.


### Refinamento imersivo publicado — 02/12/2026

Solicitação restrita à interface: cabeçalho personalizado removido com seus 73 px; canvas ocupa toda a altura. Nome, voltar, renomear, exportação completa e detalhes de sincronização integrados ao MainMenu público. Footer público recebe indicador discreto no desktop; modo móvel usa indicador acima do canto inferior direito, pois o componente oficial não renderiza esse Footer no móvel. Nenhuma barra substituta. Título da aba acompanha o quadro. Contexto atualiza apenas os controles de nuvem; snapshot e eventos do editor continuam estáveis. A renomeação usa a RPC existente e a revisão esperada, sem mudança de banco.

Verificações realmente concluídas:

- Typecheck, lint sem avisos, 12 testes unitários, formatação e build aprovados. Correção CSS de movimento reduzido e patch instalado do editor preservados.
- Suíte imersiva aprovada localmente com Supabase real e em produção: canvas inteiro, renomeação remota, título da aba, detalhes no menu e retorno à lista. Capturas em 1440×1000, 900×650 e 390×844, nos temas claro/escuro, abertas e inspecionadas individualmente. Ajustado contraste do indicador móvel escuro.
- Suíte completa de 21 cenários aprovada na produção nova com Chrome instalado 158 e movimento reduzido: 7.600 medições, rolagem interna máxima zero, nenhum pageerror, 39 saves e somente um upload de imagem. Inclui texto, zoom, save lento, edição contínua, offline, retentativa, imagem, ferramentas nativas e contexto sem cache.
- Testes existentes de concorrência e produção aprovados novamente: conflito não sobrescreve, exportação preserva rascunho, cópia independente, pastas, importação/exportação com bytes e isolamento visual entre contas fictícias. OAuth não reexecutado nesta rodada; sessões fictícias válidas usadas nos testes.
- Inspeção pessoal adicional no navegador integrado confirmou canvas sem cabeçalho e ações no menu. Quadros de teste fictícios; quadros anteriores, schema e documentação acadêmica preservados.

Tentativas intermediárias interrompidas/falhas por hot reload durante edição, codificação de novos textos e seletores que dependiam do cabeçalho foram corrigidas; não são contadas como testes aprovados. Relatório local antigo de estabilidade restaurado como evidência histórica, sem atribuir a ele a aprovação deste refinamento. A suíte imersiva local atual tem relatório separado.

Publicação Cloudflare Pages: 4ca91a98-9b98-469d-afa1-88aef34da0e4, 367 arquivos. ZIP conferido byte a byte com dist e CRC válido; HTML público igual ao build index-BHKgvgDB.js. Endereço atual https://excalidraw-cloud-7ya.pages.dev/. Relatórios em outputs/editor-immersion-production e outputs/editor-stability-production; script reproduzível scripts/test-editor-immersion.mjs. Limites: Firefox/Safari e aparelhos físicos não testados.


### Otimização de desempenho concluída — 02/12/2026

Publicada em https://excalidraw-cloud-7ya.pages.dev/. Diagnóstico completo, séries medidas, reprodução e limites em PERFORMANCE.md. Nenhuma alteração no schema, autenticação ou documentação acadêmica.

**Correções comprovadas:** captura/serialização retirada do caminho de interação; renderer oficial sem filtros de superfície no modo escuro; cancelamento dos timers órfãos de autosave; proteção de envio em andamento antes da captura de cenas grandes. A disponibilidade dos bytes de imagem faz parte da detecção de alteração. Cena legada é normalizada uma vez sem criar revisão artificial. A confirmação remota não reaplica a cena nem remonta o editor.

SDK fixado exatamente em 0.18.0-30a4c63, snapshot oficial next com as correções upstream. Não é release estável; risco e rollback documentados. Geometria/viewport agora nativos; permanece somente a reserva beforeinput/paste com guardas de versão e correspondência dev/prod. Correção da transição de digitação em 0s preservada. Indicador móvel reposicionado para não interceptar controles nativos; não houve redesign.

**Medições:** Chrome 158, CPU 4×, renderização por software confirmada por CDP, DPR 1, cenas equivalentes e três repetições por tema. Com 3.000 elementos, cadência média rAF de 81,24/70,20 ms (claro/escuro) para 17,98/18,10 ms; p95 de 250 para 16,8 ms. Com 1.000, build final 18,16/18,10 ms, próximo ao original 17,54/17,62 ms. Ensaio longo de 1.200 movimentos: quatro RPCs durante o gesto em vez de 18/19; todos os 1.201 pontos finais conferidos nas execuções corrigidas. Essas métricas não são FPS físicos nem percentual global de CPU.

**Regressões reais antes da correção:** timers produziram três saves em 6,6 s de digitação; requisição longa produziu 84 capturas grandes em 22 s. Os mesmos ensaios passaram em produção após correção: um save durante a edição e um final; zero capturas redundantes durante o envio longo, mantendo cache legítimo em pausa e texto remoto exato. Evidências negativas preservadas como diagnóstico, não contadas como aprovações.

**Validação executada:** typecheck, lint, format, build e 12 testes Vitest aprovados. PostgreSQL/PGlite local: 18 grupos, com substitutos locais Auth/Storage; Supabase Cloud real: 10 grupos de API/RPC/Auth/Storage/RLS. Editor público: 21 cenários, 7.600 amostras, rolagem interna zero e nenhum pageerror. Concorrência, contexto limpo, importação/exportação, bytes de imagem, offline/reconexão, salvamento durante digitação e recuperação aprovados. Exportações nativas PNG/SVG nos dois temas preservaram imagem e dimensões. Legado misto fictício de 01/12 recuperado sem save artificial. Lazy loading do SDK no dashboard confirmado. Sessão de 302,6 s e oito ciclos de abrir/fechar executados; listeners/nós estáveis na série nova, com crescimento inicial de heap documentado. npm audit de produção sem alertas na execução registrada. OAuth humano não foi repetido; sessões Auth fictícias válidas foram usadas.

Capturas finais em três dimensões e dois temas inspecionadas. Experimentos de remoção simples do filtro e matriz SVG foram descartados por cores incorretas ou ausência de benefício. Nenhuma redução de resolução, qualidade de exportação, histórico ou segurança.

**Publicação:** Cloudflare Pages 73afa751-56ef-42ac-b297-5f145944fad3, 376 arquivos; index-OCCsFizE.js / index-1ZRbQ9bz.css. Último upload acrescentou apenas o aviso MIT; os 375 arquivos de runtime são idênticos ao deployment b5f49f5b-eaeb-47f6-a745-1c4dabaeb9d2 testado. ZIP validado por CRC/bytes; Success observado; HTML/JS/CSS/SDK/licença públicos com HTTPS 200 e bytes iguais ao build, registrados em outputs/performance/release-validation.json. Agregados e evidências fictícias acompanham o código; vídeos/traces brutos e segredos permanecem ignorados.

**Rollback:** tag perf-baseline-20261202 aponta para 7c7be597b1a31d8b832c455281ed0bb637e179b2; deployment estável 4ca91a98-9b98-469d-afa1-88aef34da0e4 e ZIP anterior preservados. Retorno do frontend não exige migration ou exclusão de dados. Exportar antes de retornar a SDK antigo se houver tipos exclusivos da versão nova.

**Limites reais:** não foram medidos FPS físicos, RAM total, CPU global ou commits React; a VM completa do SERPRO, Firefox/Safari, DPR 2, muitas fotos grandes e sessões de várias horas continuam fora da cobertura. O traço denso longo fica perto de 20 ms no Cloud e no oficial, com p95 próximo de 33 ms. Não foi criada garantia universal de 60 FPS. Próxima validação útil é a utilização na VM real; Google Auth e cadastro convencional continuam etapa separada.

### Refinamento visual de Meus quadros — 02/12/2026

Publicado no endereço atual, Cloudflare Pages 1362c3bc-d402-4b1f-9df7-13e427f5a43c, 376 arquivos. HTML/JS/CSS públicos com HTTPS 200 e bytes iguais ao build (outputs/workspace-design-production/release.json). A versão anterior otimizada permanece no commit e427642 e deployment 73afa751-56ef-42ac-b297-5f145944fad3.

Dashboard com paleta neutra clara/escura, tipografia de sistema, cabeçalho compacto, navegação com estado acessível e cartões centrados em título, pasta e data. Removidas as áreas vazias que simulavam prévias e a abertura duplicada pelo título. Um único botão de abertura conserva o nome acessível completo. Ações de renomear/mover/excluir continuam disponíveis; exclusão exige a confirmação existente. Títulos longos, controles, foco e diálogo foram revistos no celular. Sem gradientes, novas fontes, bibliotecas ou efeitos de filtro no dashboard; o backdrop do diálogo não usa blur.

Cores/fontes novas limitadas ao ancestral .workspace. Editor, SDK, cache, persistência e dependências conferidos byte a byte com o commit anterior, sem alterações. Nenhuma migration, configuração Auth, quadro real ou documento acadêmico foi modificado. Os seletores de abertura dos scripts passaram a usar o nome acessível Abrir + título, que também existia na versão anterior.

Validação executada: build, typecheck, lint, format e 12 testes Vitest aprovados. Novo teste scripts/test-workspace-design.mjs aprovado localmente e em produção: quatro larguras (1440, 900, 390 e 320), dois temas, contraste do botão principal superior a 4,5:1, sem overflow horizontal, títulos longos, busca/estado vazio, foco/abertura por teclado, renomeação e mudança de pasta persistidas no Supabase real, cancelamento da confirmação de exclusão preservando o quadro. Todas as oito capturas finais e diálogo/estado vazio inspecionados individualmente. Evidências em outputs/workspace-design-local e outputs/workspace-design-production.

Regressão do editor no build local: 21 cenários, 7.600 amostras, rolagem interna zero, sem pageerror, com Supabase real; inclui digitação, RPC lenta, offline/reconexão, imagens, movimento, zoom, desfazer/refazer e contexto limpo. Em produção passaram novamente a suíte imersiva de três dimensões/dois temas, concorrência entre abas e demonstração ponta a ponta com pasta, quadro, imagem, salvamento automático, exportação/importação, falha de rede, contexto limpo e isolamento da segunda conta. OAuth humano não foi repetido. Nenhum benchmark novo de desempenho foi realizado nesta etapa visual.

Ensaios intermediários do novo harness precisaram corrigir seleção do combobox e colisão de títulos fictícios após repetição. Não foram falhas do produto e não são contados como aprovações. Somente as execuções finais completas constam como aprovadas. Testes usam exclusivamente contas/dados fictícios; não houve exclusão de quadros existentes. Limites: Chrome/Chromium automatizado, sem aparelho físico ou nova cobertura de Firefox/Safari.

### Ações contextuais e navegação de pastas — 02/12/2026

Publicado no endereço atual: Cloudflare cc7643d6-ffec-4602-b743-647a1dc891f3, 376 arquivos, ZIP validado por CRC e bytes, Success observado, HTML/JS/CSS HTTPS 200 iguais ao build. Versão anterior abf3af9 / deployment 1362c3bc-d402-4b1f-9df7-13e427f5a43c preservada.

Removidos o filtro de navegação Sem pasta e o botão Excluir pasta da área principal. Clique no nome abre a pasta; clique esquerdo no botão … abre Renomear/Excluir pasta, sem precisar entrar nela. Menu nativo Popover auto, sem dependências novas, com clique fora, Escape, retorno do foco, navegação por setas/Home/End e posicionamento dentro do viewport. No celular, mesmo menu junto ao seletor de pasta. Confirmação de exclusão preservada, com mensagem explícita de que os quadros continuam em Todos os quadros.

Criar uma pasta já a seleciona. Trocar de pasta limpa a busca anterior; estado vazio e subtítulo distinguem uma pasta vazia da lista geral. Novo quadro/importação continuam usando a pasta selecionada. Nenhuma alteração no editor, persistência, dependências, schema ou documentação acadêmica.

Build/typecheck, lint, format e 12 testes unitários aprovados. Harness do dashboard expandido e aprovado localmente e em produção: oito layouts (quatro larguras/dois temas), menus por clique esquerdo, limites do viewport, Escape/foco, clique fora e teclado; renomeação remota; cancelar exclusão; excluir somente a pasta fictícia criada pelo próprio ensaio, comprovando por UUID no Supabase que seus três quadros permanecem e ficam sem vínculo com a pasta; criação de pasta pela UI com seleção automática e criação de quadro nela com FK remota conferida. Capturas dos menus nos dois temas/desktop/celular inspecionadas. Uma execução intermediária usou títulos repetidos na consulta de conferência; o harness foi corrigido para conferir somente os três UUIDs desta execução, sem caracterizar falha do produto.

Demonstração de produção repetida: desenho, imagem privada, autosave, falha de rede, exportação/importação, contexto limpo e isolamento entre contas passaram, sem pageerrors. OAuth humano não foi repetido. Dados e pastas reais do usuário não foram alterados; somente conteúdo fictício. Evidências atualizadas em outputs/workspace-design-{local,production} e outputs/testes-producao.json. Chrome/Chromium; sem nova cobertura de outros navegadores ou benchmarks nesta tarefa.

### Drawly — identidade e novo endereço concluídos — 03/12/2026

Principal https://drawly-agu.pages.dev/; código privado renomeado para https://github.com/Khaos41x/drawly, mantendo histórico/visibilidade e atualizando origin local. GitHub OAuth App com nome/logo/descrição/homepage/cor de fundo Drawly. Projeto e organização Supabase renomeados visualmente; mesmo ref, banco, Auth, RLS e Storage. Site URL novo e redirect exato conferidos; anterior mantido. Nenhuma credencial regenerada, novo escopo ou migration.

Logos fornecidos em PNG (SVGs Drawly não estavam anexados), com derivados web determinísticos, sem redesenho. Marca em entrada, dashboard, móvel e WelcomeScreen público do editor; títulos, favicon, Apple touch icon, manifesto e metadados sociais. Paleta neutra/preto/branco quente/azul, sem filtros no canvas ou fontes proprietárias redistribuídas. Licença/atribuição/formato Excalidraw preservados.

Final Pages Drawly a8e2c2b9-1ee5-4dba-91de-34067d90f170; endereço anterior 867cc0e1-3430-4daa-b87c-e3b44213b687 serve mesma marca/build. 383 arquivos; ZIP validado, Success observado e HTML/JS/CSS/manifesto/logos públicos com HTTPS 200 e hashes iguais ao build nos dois domínios. Último upload só acrescentou canonical/social ao index.html; todos os assets/runtime são idênticos à primeira publicação afc4659a-2a95-49bc-8842-cd0a93cc0307 testada nas suítes completas. Relatório em outputs/branding-drawly/release.json.

Compatibilidade: nenhum redirecionamento forçado que esconda rascunhos do domínio antigo. Namespace IndexedDB excalidraw-cloud/drafts mantido por integridade; entrar com mesma conta no novo endereço recupera quadros sincronizados. Migrations/evidências históricas e source histórico do SQL não são alterados por uma troca de marca. Detalhes em REBRAND.md; baseline d411dd4 / Pages cc7643d6 preservado.

Testes executados: build, typecheck, lint, format e 12 Vitest aprovados. Editor no novo domínio: 21 cenários, 7.600 amostras, scroll interno zero, nenhum pageerror, incluindo texto durante RPC, imagens, offline/reconexão e contexto limpo. Dashboard oito layouts/menus e suíte imersiva seis layouts aprovados; concorrência, exportação/importação, persistência e isolamento de contas aprovados com Supabase real/dados fictícios. Cena mista fictícia de 01/12 recuperada no novo domínio sem saves, geometria/texto/imagens íntegros. Teste de marca nos dois domínios aprovado (desktop/móvel/temas, imagens, manifesto, título e destino OAuth interceptado). Um harness intermediário não aguardava todos os logos decodificarem; essa corrida de checagem foi corrigida, sem evidência de asset quebrado.

OAuth real também executado via sessão GitHub previamente autorizada: retorno ao domínio Drawly e dashboard/título corretos. Nenhum conteúdo de quadro real aberto ou alterado. Esta prova é separada do teste automatizado interceptado. Logo OAuth confirmado após envio pelo seletor ativado por teclado; cliques anteriores não abriram o seletor nessa tela do GitHub.

Documentação acadêmica: cópia Drawly do DOCX aprovado com apenas duas substituições nominais. Word exportou oito páginas; DER terceiro em paisagem; PDF texto nativo pesquisável e sem corte de pastas.proprietario_id. Todas as oito páginas renderizadas/inspecionadas, DOCX editável. Novo ZIP Drawly com DER brModelo, PNG e SQL completo copiados byte a byte do pacote anterior, que permanece preservado. Arquivos outputs/documentacao-academica-drawly.{docx,pdf} e outputs/drawly-documentacao-academica.zip. Sem redesign acadêmico.

Sem domínio ou plano pago, novas dependências ou backend. Chrome/Chromium; sem novo benchmark/Safari/Firefox nesta etapa. Fontes oficiais e decisões de compatibilidade registradas em REBRAND.md. A aplicação Drawly ficou aberta e autenticada no navegador integrado.

Conferência visual final: tela vazia do editor desktop clara/escura e celular escura, mais dashboard desktop/celular, inspecionados individualmente. Marca legível e controles nativos preservados; canvases com filter: none e nenhum pageerror no ensaio. Evidências editor-empty* em outputs/branding-drawly.


### Autenticação e colaboração — em execução — 03/12/2026

Baseline estável: 8fd5ffb, URL https://drawly-agu.pages.dev. Autorizada implementação/publicação; não alterar outros projetos. Sessões Supabase/Google/Cloudflare/Resend preparadas pelo usuário. Google Cloud: criação de projeto dedicado bloqueada por cota de projetos (tela Increase Project Limit); projeto ClipMark existente não foi alterado. Resend: No domains yet; SMTP próprio ausente no Supabase e Confirm email continua habilitado. Usuário confirmou ausência de domínio e adiou Google/SMTP; não há projeto Google vazio comprovado e autorizado. Não bloquear a entrega nem expor cadastro público indisponível. Google/cadastro público permanecem atrás de flags até configuração/validação, sem recuperação de senha.

Implementados localmente painel de acesso por OAuth/e-mail, validação, erros seguros e username opcional/único para preservar perfis antigos. 14 testes Vitest, lint/typecheck e 18 testes PostgreSQL existentes aprovados durante a primeira etapa. Migrations 202612030001_auth_username e 202612030002_collaboration aplicadas via SQL Editor no projeto dedicado; segunda confirmou Success. No rows returned. Colunas/tabelas verificadas por REST autenticado. Sem recriar tabelas anteriores ou alterar quadros existentes.

Colaboração ainda em validação, flag de produção não ativada: participantes/convites de uso único com hash e 24h; proprietário administra; merge durável por ID/versão/nonce com tombstones; CAS original para quadros pessoais. Canais privados por época UUID, rotacionada ao mudar permissões; eventos transitórios enviados por Broadcast REST para reavaliar RLS por requisição, sem persistir cursores. Presence e reconciliador público oficial do SDK. Cache/undo/caret/renderer otimizado preservados. UI contextual sem cabeçalho novo.

Testes novos: nove casos PostgreSQL/PGlite de convites/permissões/merge/revogação aprovados (Auth/Storage/Realtime substitutos locais). Segurança Supabase real em duas contas fictícias aprovada: acesso não convidado bloqueado, Broadcast privado entregue, visualizador sem Broadcast de escrita, receptor já conectado revogado não recebe dados da nova época e REST na época antiga negado. Relatórios outputs/auth-collaboration/{local-db,cloud-security}.json. Primeiro join remoto encontrou MissingPartition; reconexão/configuração e partições gerenciadas conferidas, sem editar schema realtime manualmente. Harness REST corrigido para callback accessToken autenticado. Ensaios visuais/end-to-end, benchmark, catálogo/DER/documentos e publicação ainda pendentes; não declarar concluídos.


### Colaboração — validação final local e banco remoto — 03/12/2026

Três migrations incrementais aplicadas no Supabase existente; seis tabelas/43 colunas/dez FKs conferidos contra catálogo remoto exportado. Realtime configurado para aceitar somente canais privados. Sem modificação de projetos não relacionados ou conteúdo real.

Último build com colaboração habilitada, Google/cadastro público ocultos. Typecheck, lint, 14 Vitest, 18 casos PostgreSQL/PGlite existentes e dez de colaboração aprovados. Segurança remota em duas contas fictícias: canal privado, viewer sem escrita/upload, isolamento e receptor revogado sem novos dados aprovados. Login real por senha em conta fictícia pré-confirmada aprovado; não comprova entrega pública de e-mail.

Suíte final local entre dois contextos independentes: dez cenários aprovados (convite UI, presença, desenhos simultâneos, arraste concorrente do mesmo elemento, texto durante RPC lenta, offline/reconexão, imagem privada enviada uma vez, tombstone/undo/redo, viewer/revogação ativa, recuperação após fechar todos os contextos). Corrigida chegada prematura de imagens: elemento só é transmitido depois de os bytes estarem duráveis e recuperáveis.

Regressão do editor pessoal: 21 cenários, 7.600 amostras, scroll interno zero, nenhum pageerror. Harness ajustado ao novo deep link: reload agora reabre o editor diretamente, sem esperar botão do dashboard. Produto não precisou perder essa navegação.

Documentação afetada atualizada mantendo o template aprovado: DOCX editável/PDF texto nativo, dez páginas, DER terceiro em paisagem; todas renderizadas e inspecionadas individualmente. Novo DER nativo round-trip no brModelo (sete tabelas incluindo auth.users), PNG 4200×2700; pacote com oito artefatos e CRC verificado. Arquivos anteriores preservados. Benchmarks finais, publicação e repetição em produção em andamento.


### Autenticação e colaboração publicadas e validadas — 03/12/2026

Produção principal: https://drawly-agu.pages.dev, Pages f6394cdf-123b-41c4-abe1-a7c99b38f1a8; endereço anterior com mesmo build: f166ec64-ae4c-47bd-a0dc-ba25ebb3a9bb. Cloudflare mostrou Success em ambos. HTML/JS/CSS principal e HTML legado com hashes iguais ao dist; ZIP 384 entradas/383 arquivos enviados, sem env/sourcemaps/segredos privilegiados. Commit funcional fea9693 enviado ao repositório privado. Baseline 8fd5ffb/a8e2c2b9 preservada; rollback seguro e limitação de edição dos compartilhados em clientes antigos documentados em AUTH_COLLABORATION.md.

Produção efetivamente testada: 11 cenários da suíte colaborativa em duas contas/contextos independentes, incluindo alteração de papel e revogação pela UI. Desenhos simultâneos, arraste concorrente do mesmo elemento, texto durante RPC lenta, presença/cursores, imagens com bytes idênticos e upload único, exclusão/undo/redo, offline/reconexão, persistência após fechamento e contexto limpo passaram sem pageerrors. Diálogo inspecionado individualmente em 1440/390/320 px claro/escuro; corrigida compressão do nome do participante em 320 px.

Dois ensaios adicionais passaram em produção: compartilhar enquanto há alterações pendentes preserva a cena; uma aba pessoal aberta antes da ativação troca para a RPC compartilhada sem sobrescrever nem gerar conflito falso. Um primeiro assertion do harness exigia a existência do aviso que deveria estar ausente; corrigido para verificar zero avisos de conflito, sem alteração do produto.

Regressão pessoal pública: 21 cenários aprovados, 7.600 amostras, scroll interno zero, nenhum pageerror, autosave/offline/imagens/exportação/recuperação íntegros. Login real e-mail/senha, senha incorreta, persistência de sessão e logout aprovados em conta fictícia previamente confirmada pelo Admin (não valida entrega de e-mail público). OAuth GitHub real repetido via navegador integrado e retorno autenticado ao dashboard confirmado, sem abrir/alterar quadros reais. Google e signup público permanecem ocultos; confirmação de e-mail habilitada e pendências externas explicitamente adiadas pelo usuário.

Desempenho direcionado: 18 execuções, 1.000 elementos, cem movimentos/101 pontos verificados duravelmente no Supabase, Chrome 158, CPU CDP 4×, DPR 1, três repetições por tema/versão. p95 mediano 16,8 ms em todos os grupos. Média mediana: baseline claro/escuro 18,42/18,46 ms; final pessoal 17,63/18,51 ms; colaboração ativa 18,45/18,57 ms. Ausência de regressão relevante nesse ensaio; não equivale a FPS físicos/CPU global ou reprodução exata da VM. Heap pontual sensível a GC; não há alegação de vazamento descartado ou ganho de RAM. Detalhes e brutos em PERFORMANCE.md e outputs/auth-collaboration/performance.

Build, lint, typecheck, format, 14 Vitest, 18 casos DB locais existentes e dez novos de colaboração aprovados. Segurança remota repetida após o build final: viewer sem upload/Broadcast e revogação de receptor ativo aprovados. Catálogos local/remoto, DER brModelo, SQL completo e dicionário consistentes: seis tabelas, 43 colunas e dez FKs. DOCX/PDF final de dez páginas e pacote acadêmico completos, fontes editáveis e PDF texto nativo; dez páginas renderizadas e visualmente revisadas, apenas DER em paisagem. Nenhum schema recriado ou dado real excluído. Testes Chrome/Chromium; não houve certificação Safari/Firefox, teste prolongado de memória ou novo benchmark do site oficial nesta etapa.


### Revisão acadêmica final — 04/12/2026

Exclusivamente documentação; nenhum código funcional, migration, configuração ou dado de produção alterado. Backup dos entregáveis anteriores em work/revisao-academica-20261204. Nome do professor correto registrado como Guilherme Henrique no contexto; capa permanece sem campo adicional de professor, conforme template. Data Dezembro 2026; integrantes e turma preservados.

DOCX corrigido em estruturas nativas: grade/células/largura de tabela coerentes, margens internas explícitas, cabeçalhos repetíveis, linhas não divididas e comentários concisos. Removida configuração que induzia quebra por caractere. Conferidos automaticamente no PDF pastas.proprietario_id, ultima_operacao_id e gen_random_uuid() completos. Cabeçalho herdado de ARQUIVOS_QUADRO normalizado após a inspeção detectar sua ausência na primeira exportação. Word exportou dez páginas; PDF com texto nativo, links clicáveis e somente página DER em paisagem. Todas as dez páginas renderizadas e inspecionadas individualmente. LibreOffice não disponível no runtime; renderização usada foi Microsoft Word, não alegar validação Google Docs ou LibreOffice.

DER nativo regenerado e reaberto pelo carregador oficial brModelo: sete tabelas/44 atributos incluindo auth.users externo, equivalentes a seis entidades/43 atributos de domínio e dez FKs. Nomes/tipos/nulabilidade e colunas de PK/UNIQUE/FK comparados após reabertura. Incluída representação lógica do índice único parcial de username, distinção explícita criado_por/aceito_por e legenda de UNIQUE composto; roteamento afastado das legendas. PNG 4400×2840 revisado no documento. Catálogo remoto histórico aplicado permanece referência; nenhum novo acesso ao banco de produção.

Banco.sql preservado equivalente à concatenação ordenada das quatro migrations. Anexo-SQL.pdf, vinculado no Modelo Físico e incluído no ZIP, traz todo o SQL com destaque de sintaxe e texto selecionável (18 páginas). Primeira inspeção identificou linhas de GRANT extensas fora da margem; formatter corrigido para quebrar entre tokens/pontuação, sem quebrar identificadores ou operadores. Todas as 18 páginas finais renderizadas e inspecionadas; palavras dentro das margens conferidas automaticamente. SQL formatado do anexo executado em PGlite descartável com bootstrap de testes (não Supabase remoto); seis tabelas/43 colunas criadas. Strings longas usam concatenação nativa de literais adjacentes em linhas diferentes, preservando valores. Arquivo executável original não reescrito por essa formatação.

README e guias docs/guia-de-utilizacao.md e docs/reproducao-independente.md atualizados: Auth real disponível, quatro migrations, flags, RLS/Storage/Realtime privados, OAuth próprio, frontend estático e validação com contas próprias. Reprodução remota em projeto novo não foi executada nesta revisão. Supabase README e guia antigo apontam para os procedimentos atuais. Fontes oficiais Supabase e Cloudflare consultadas; nenhuma reimplantação do frontend ou teste desnecessário da aplicação.

PENDÊNCIA: solicitada ao usuário URL exata e preparação do Google Docs já compartilhado. Até recebê-la, não foi criada cópia de segurança remota, nem editado/validado o documento existente no Google Docs. Link e permissões do professor não foram alterados. Arquivos locais/GitHub não devem ser apresentados como prova dessa validação pendente.

Conferência final adicional: todos os 37.766 caracteres não brancos do código extraído do PDF do anexo coincidem com o SQL formatado executado em PGlite; nenhum comando omitido na renderização. DOCX conferido com seis tabelas nativas/43 linhas de atributos, grade e células de larguras iguais, sem proteção de edição. ZIP final com CRC aprovado e oito arquivos, incluindo os dois guias.


### Pastas compartilhadas, contas e interface neutra — 15/12/2026

Branch `feat/pastas-colaborativas`; nada publicado no site nem enviado ao GitHub nesta etapa. Escopo: pasta compartilhada ao vivo, cadastro com nome/e-mail/senha sem confirmação, comando de restauração de senha, tema dentro do quadro, paleta branco/preto/cinza e prévias reais dos quadros.

Supabase remoto, com autorização do usuário: migration 202612150001 aplicada pelo SQL Editor e "Confirm email" desligado. A migration é aditiva e mantém as RPCs usadas pelo site publicado.

Testado no Supabase remoto com o frontend local e duas contas fictícias em contextos Chrome separados: cadastro e login; e-mail sem conta recusado; pasta surgindo para a segunda pessoa sem recarregar; quadro em branco surgindo para a outra; presença por quadro; desenho simultâneo salvo dos dois lados; tema por pessoa; sair da pasta, com cada uma lendo só os próprios quadros depois; senha antiga recusada, temporária aceita, troca pela interface. Contas, quadros e pasta de teste foram excluídos e a ausência foi conferida.

Testado localmente: typecheck, lint, formatação, build, 14 Vitest e PostgreSQL/PGlite (18 casos existentes, suíte de colaboração e 9 novos em `scripts/test-folders-db.mjs`). Telas conferidas em 1360x860 e 390x844, nos dois temas, com respostas simuladas.

Não testado: Google OAuth (falta o cliente no Google Cloud), GitHub OAuth após a mudança, Safari/Firefox, mais de duas pessoas simultâneas. Os scripts de navegador que dependem de `.env.test` tiveram rótulos atualizados, mas não foram executados. `check:model` acusa diferença até o DER, o PDF e o Banco.sql de `entrega/` serem refeitos com a sétima tabela.


### Spaces por link, marca e Vercel — 15/12/2026

Autorizado pelo usuário: publicar em endereço curto da Vercel, commit e push. A inclusão por e-mail saiu; um Space agora tem link de convite. Migration 202612150002 aplicada no Supabase remoto pelo SQL Editor, com hash do texto igual ao do arquivo.

Testado localmente: 12 casos de Spaces em PostgreSQL/PGlite (`scripts/test-folders-db.mjs`), 18 casos existentes, suíte de colaboração, 14 Vitest, typecheck, lint e build. Telas de convite e de pessoas conferidas em 1360x860 e 390x844 com respostas simuladas.

Projeto Vercel `usedrawly`, ligado ao GitHub, com produção na `main` depois de juntar a branch `feat/pastas-colaborativas`, com autorização do usuário. O site anterior em Cloudflare Pages não foi republicado.

### Calculadora e timer no quadro — 15/12/2026

Publicado pela `main`, com autorização do usuário. Sem dependência nova e sem mudança no banco; timer e preferências ficam no navegador.

Testado: 45 casos novos no Vitest (59 no total), typecheck, lint e build. No build de produção, com Supabase simulado no navegador: contas pelo teclado, mouse e toque, foco entre calculadora e quadro, duas abas com um só aviso, recarregar com o timer rodando, notificação do sistema com a página oculta simulada, larguras de 360 a 1366 px, tema claro e escuro. O som foi medido (pico de -12 dB, sem distorção), não avaliado de ouvido.

### Amigos, ranking de estudo e timer em grupo — 16/12/2026

Publicado pela `main`, com autorização do usuário. Migration 202612160001 aplicada antes no Supabase remoto pelo SQL Editor, com hash do texto igual ao do arquivo.

Testado localmente: 8 casos em PostgreSQL/PGlite (`scripts/test-friends-db.mjs`) e 12 cenários em `scripts/test-friends-browser.mjs`, com até três pessoas em contextos Chrome separados sobre o mesmo PGlite, com as migrations reais; Auth e Realtime são substitutos. No Supabase remoto, um ensaio com duas contas fictícias em transação desfeita confirmou amizade, ranking, timer em grupo, permissões e avisos. Não testado: duas contas reais ao vivo no site, Safari/Firefox, aba em segundo plano por horas.

### MCP do Drawly — 26/12/2026

Branch `feat/mcp-drawly`; site e banco sem mudança. Servidor MCP local em `mcp/`, com a conta da própria pessoa e as mesmas RPCs do site. A versão 0.1.0 está no npm como `drawly-mcp`, publicada pelo usuário; arrumar, diagrama, planta, wireframe, transcrever, texto, estilo, apresentação e imagens ainda não estão nela.

Testado localmente: 25 casos em `npm run test:mcp`, com cliente MCP, SDK no Chrome e migrations reais em PostgreSQL/PGlite; Storage e Openverse simulados. Também typecheck, lint e 63 Vitest. A busca no Openverse foi conferida no serviço real.

No Supabase remoto, com a conta do usuário: login, listar, criar, ler, desenhar, pintar e desfazer. Pacote instalado do zero por `npx` no Windows. Não testado: funções novas e envio de imagens no Supabase remoto, Mac, Linux e quadro compartilhado real.

### Drawly 2.0 — 27/12/2026

Publicado pela `main`, com autorização do usuário. Migration 202612270001 aplicada antes no Supabase remoto pelo SQL Editor, com hash do texto igual ao do arquivo; os quadros existentes ficaram idênticos (mesma impressão digital antes e depois). Inclui a branch `feat/mcp-drawly`.

Entrou: página inicial nova, Início com busca e histórico, documento ao lado do quadro, comentários e menções, Kanban (um só no quadro e na página), texto que vira diagrama, ícones, IA da própria pessoa com proposta antes de mudar, celular, GitHub, foto em camadas e MCP 0.2.0 com `guia`. Migration nova: `202612270001_drawly_2.sql`, com sete tabelas, todas com RLS.

MCP 0.2.0 publicado no npm pelo usuário; instalado do zero e conferido.

Testado localmente: 82 Vitest; PostgreSQL/PGlite com as migrations reais; 32 casos do MCP; 11 percursos em `scripts/test-estudio.mjs` e 12 em `scripts/test-friends-browser.mjs`, no Chrome, com Auth, Storage e Realtime substitutos; typecheck, lint e build. Uma IA fraca de verdade (Haiku) fez quatro quadros pelo MCP, só com o que o MCP ensina, sem erro de ferramenta. O pacote 0.2.0 foi instalado do zero no Windows.

A revisão achou e corrigiu: timer e calculadora sumiam em telas com menos de 1420 px, e Compartilhar e Pedir à IA saíam da tela perto de 900 px.

Não testado: celular real (voz, câmera e avisos); repositório real do GitHub; camadas com foto e IA reais; chave da Anthropic real; Safari e Firefox. PDF, DER e Banco.sql de `entrega/` continuam descrevendo a versão acadêmica, e `check:model` acusa essa diferença.

### Atualização para todos — 27/12/2026

Os registros do Supabase mostraram gente em https://drawly-agu.pages.dev, que ficou na versão antiga. `endereco-antigo/_worker.js` faz esse endereço entregar o site da Vercel, sem redirecionar, para não perder rascunhos nem sessões. Enviado aos projetos `drawly` e `excalidraw-cloud` do Cloudflare Pages e conferido no ar; só precisa de novo envio se esse arquivo mudar.

Abas de versões antigas: um `/assets` que não existe mais agora entrega `recarregar.js`, que recarrega a aba uma vez. Abas abertas são avisadas quando sai versão nova. Teste: `scripts/test-atualizacao.mjs`.

### Refino nível estúdio — 27/12/2026

Branch `refino/nivel-estudio`, ainda não publicada. Sem migration: arquivar e a cor da nota ficam dentro de `kanbans.conteudo`.

Entrou: Kanban refeito (colunas da altura da tela, arrastar cartão e coluna, menu e botão direito, arquivar, duplicar, desfazer, cor da nota, janela do cartão), landing com antes e depois, letra Inter fora da Apple, barras de rolagem e menus próprios, Compartilhar e GitHub novos, editor de documento refeito, 1.399 marcas e o Lucide inteiro, ícone pedido por escrito no diagrama e com `/icone` no quadro. Correção: o nome Drawly sumia da landing para quem usa tema escuro. MCP 0.3.0 leva a biblioteca nova; falta publicar no npm.

Testado localmente: Vitest, typecheck, lint, build, PostgreSQL/PGlite, 32 casos do MCP, os percursos de `scripts/test-estudio.mjs`, `scripts/test-documento.mjs` e 12 de `scripts/test-friends-browser.mjs`, no Chrome, com Auth, Storage e Realtime substitutos. `celularInicio` precisa rodar separado de `celular`: os dois usam a mesma conta. Outros percursos podem estourar o tempo se três grupos rodarem juntos.

Não testado: site publicado com esta versão, celular real, Safari e Firefox, repositório privado real no GitHub, `scripts/test-collaboration-browser.mjs` e `scripts/test-sharing-transition.mjs` (pedem o Supabase remoto; só os nomes dos botões foram atualizados).

### Drawly 4.0 — 29/12/2026

Publicado pela `main`, com autorização do usuário. Migration 202612290001 aplicada antes no Supabase remoto pelo SQL Editor, com hash do texto igual ao do arquivo; quadros e documentos ficaram idênticos (mesma impressão digital antes e depois) e as permissões foram conferidas. MCP 0.4.0 publicado no npm pelo usuário; instalado do zero e conferido no Windows.

Entrou: barra do quadro separada (modos à esquerda, desenho no centro), lado a lado sem moldura, identidade visual em todo o app (rostos, cenas, IA), link para ler com página própria, aviso ao dono quando comentam e a quem é citado com @ no documento. MCP: identidade nas instruções e em `guia`, rostos, cenas e marcas nos desenhos, documento mudado por bloco, tabelas e listas dentro de listas, pessoa e cor no cartão, renomear coluna e desfazer até cinco passos.

Correções: quadro só seu, aberto no navegador, agora recebe o que a IA ou outra aba salvou e junta com o que falta salvar; aceitar uma proposta da IA não apaga mais uma peça que alguém editou depois do pedido; atalhos de desenho funcionam ao abrir, sem clicar antes; quem só vê não encerra conversa alheia.

Testado localmente: 114 Vitest, typecheck, lint, build; PostgreSQL/PGlite com as migrations reais (incluindo Spaces, amigos e colaboração); 36 casos do MCP; todos os percursos de `scripts/test-estudio.mjs` (novos: `pessoal`, `link`, `rosto`), `scripts/test-documento.mjs` e 12 de `scripts/test-friends-browser.mjs`, no Chrome, com Auth, Storage e Realtime substitutos. `camadas`, `celular` e `celularInicio` precisam rodar um de cada vez: usam a mesma conta. `estados` caiu duas vezes com a máquina carregada e passou duas vezes sozinho.

Não testado: celular real, Safari e Firefox, repositório privado real no GitHub. Limites: o link para ler não aceita comentário de visitante e a prévia do link é a mesma para todas as notas; o MCP não cria esse link.

### Marcas que faltavam — 28/12/2026

Publicado pela `main`, com autorização do usuário; sem mudança no banco. Entraram 35 marcas que o Simple Icons não tem: bancos, lojas e serviços brasileiros, Disney, Gucci, Louis Vuitton e SendGrid. Falta o Rolex, sem SVG em fonte aberta. Palavras comuns ("Banco", "Caixa", "Claro", "Email") não ganham logo sozinhas no diagrama. MCP 0.4.1 leva a biblioteca nova; publicado no npm pelo usuário, instalado do zero e conferido.

Testado localmente: 116 Vitest, typecheck, lint, build, 11 casos do MCP que tocam em ícones e guias, e os percursos `ia` e `kanban` no Chrome; painel de ícones conferido no claro e no escuro.

### Comando do MCP com `@latest` — 29/12/2026

Sem `@latest`, o npx fica preso na primeira versão que baixou. As instruções do site e do MCP agora usam `drawly-mcp@latest`. Publicado pela `main`, com autorização do usuário; o README do npm só muda na próxima versão. Testado localmente: typecheck, lint, build, percurso `ia` no Chrome e as telas no computador e em largura de celular.

## 0.4.2 (29/12/2026)

- Otto: conversa com histórico, modelo, esforço, busca na web e onze serviços por chave da própria pessoa, além do Claude Code e do Codex pelo computador. Pedidos prontos sobre o repositório do GitHub.
- Documento: Kanban pelo `/`, seleção por arrasto, cores da tabela sem corte, trecho escolhido de qualquer quadro.
- Compartilhar num diálogo só; "Ver ao vivo" bloqueia a edição e o convite diz antes o que a pessoa poderá fazer.
- Ajuda própria em `/ajuda`. Tema claro por padrão. Identidade redesenhada.

### Verificado localmente

Tipos, lint, 23 arquivos de teste unitário, 38 testes do MCP, 37 do banco (PGlite), 12 de pastas, 8 de amigos no banco e 12 no navegador com a versão compilada, e todos os roteiros de `test:estudio`. Uso real: Claude Code pelo site local, com busca na web e análise de um repositório público.

### Não verificado

Uso com conta no site publicado. Respostas de verdade dos serviços por chave: foram testados com servidores falsos, e o Gemini só com uma chave inválida. Safari e celular físico. `check:model` segue desatualizado desde o 2.0 (espera seis tabelas).

Publicado pela `main`, com autorização do usuário. Migration 202612300001 aplicada antes no Supabase remoto pelo SQL Editor, com hash do texto igual ao do arquivo; os 435 quadros ficaram idênticos (mesma impressão digital antes e depois) e as permissões das funções foram conferidas. Página inicial, `/ajuda` e login conferidos no ar como visitante. `drawly-mcp` 0.4.2 empacotado; a publicação no npm é do usuário.

## 0.4.3 (29/12/2026)

- Otto ao vivo: escreve no documento e desenha no quadro enquanto pensa, com o cursor dele à vista. "Desfazer" volta tudo, também depois de recarregar a página. Quem prefere decidir antes escolhe isso na página do Otto; o celular em pé continua perguntando.
- Otto também muda e apaga trechos do documento, dá título à página e refaz o que desenhou. Se não chegar tudo, o que já entrou fica com o "Desfazer".
- Busca na web ligada por padrão. Desligar vale só para aquela conversa (antes ficava desligada para sempre, e ele respondia que não tinha internet).
- Painel: passo atual em destaque, resumo do trabalho no fim, cartão do que mudou com "Ver" e "Desfazer". Em tela estreita ele cede metade do espaço.
- Documento: o título se edita com um clique; Kanban e figuras selecionados saem com Delete e Backspace.
- `drawly-mcp` 0.4.3: manda o trabalho em partes. Com o 0.4.2 o site novo funciona, mas tudo entra só no fim.

### Verificado localmente

Tipos, lint, build, 139 testes unitários, 43 do MCP, 37 do banco (PGlite, sem migration nova). No Chrome, com Auth, Storage e Realtime substitutos: 12 percursos de `scripts/test-documento.mjs` (novos: `titulo` e `apagar`), todos os de `scripts/test-estudio.mjs` e os 6 de `scripts/test-ao-vivo.mjs` (novo). Com duas baterias ao mesmo tempo, `link`, `documento` e `historico` caíram por demora e passaram sozinhos.

Uso real do Claude Code (Sonnet 5.6) pelo conector, no site local: pesquisa das notícias das últimas 48 h escrita no documento (2 min 26 s, 14 sites), desenho de uma arquitetura (30 s) e texto com troca de um trecho e título (13 s).

### Não verificado

Nada publicado: nem site, nem npm. Codex e serviços por chave de verdade nesta versão, celular físico, Safari e Firefox. `format:check` acusa `guide.md`, `icons.json` e `icons-mais.json`, que já estavam fora do padrão antes.

## Índice do documento (30/12/2026)

- O índice aparecia pela largura da janela (`@media`), não do documento: com o Otto aberto ele encostava no texto, e com a janela em 1240px sumia mesmo sobrando margem. Agora mede o próprio espaço (`@container`): lista, traços ou nada.
- Era um `float` e empurrava o título e o primeiro parágrafo 4px para o lado. Saiu do fluxo.
- Marca o título que se está lendo, mostra até duas linhas de cada nome, inclui títulos que são links, recua a partir do primeiro nível usado e rola sozinho quando há muitos títulos.
- Escolher um título o leva ao alto da página (antes, ao meio) e não tira o cursor do texto.

### Verificado localmente

No Chrome, com o banco local: percurso novo `indice` em `scripts/test-documento.mjs` (oito larguras, com e sem o Otto) e toque em 1024px. Os 13 percursos desse roteiro, os de `test-estudio.mjs` ligados ao documento (`documento`, `historico`, `link`, `camadas`, `celular`), 139 testes unitários, tipos, lint e build. `celular` caiu por demora na sequência e passou sozinho, com e sem esta mudança.

### Não verificado

Safari, Firefox e tablet físico. Nada publicado.

## Interruptor "Perguntar antes de mudar o quadro" (31/12/2026)

- O nome e a explicação saíam colados na mesma linha. Agora a explicação fica embaixo.
- Ligar ou desligar trocava um texto por outro de tamanho diferente: a linha mudava de altura, a página rolava 6px e o botão andava 5px. Os dois textos agora ocupam o mesmo lugar e nada se move.

### Verificado localmente

Tipos, lint, build e testes unitários. No Chrome, com Auth, Storage e Realtime substitutos: os 16 percursos de `scripts/test-estudio.mjs` (novo: `perguntar`, em 1440, 1100 e 390px) e os 6 de `scripts/test-ao-vivo.mjs`. Não verificado: Safari, Firefox e celular físico.

Publicado pela `main` junto com o índice do documento, com autorização do usuário. Sem migration.

## Índice do documento só em barras (31/12/2026)

- A lista de nomes ficava fixa em cinza na margem esquerda, como uma sobra de texto na página. Saiu: agora são sempre barras, na borda direita e no meio da altura.
- Os nomes aparecem só com o mouse em cima, com toque ou com Enter nas barras. Fechada, a lista não existe na página.
- Cada nome ocupa uma linha; o cortado aparece inteiro na dica. A lista abre no título que se está lendo.

### Verificado localmente

No Chrome, com o banco local: os 13 percursos de `scripts/test-documento.mjs` (`indice` refeito: seis larguras, com e sem o Otto, mouse, teclado, toque em 1024px e mais de 80 títulos) e `documento`, `historico`, `link`, `camadas` e `celular` de `scripts/test-estudio.mjs`. Tipos, lint, build e testes unitários. Não verificado: Safari, Firefox e tablet físico.

## Laser e comentários no documento (31/12/2026)

- Laser no documento, igual ao do quadro (cor, rastro, ícone e cursor). Quem está junto vê ao vivo, na cor da pessoa, preso ao mesmo trecho mesmo em outra largura de tela.
- O balão da barra, no documento, comentava só no quadro e abria o quadro ao lado. Agora comenta o trecho selecionado; sem seleção, a página toda. Também pelo menu da alça e por Ctrl+Shift+M. Clicar no trecho marcado abre a conversa.
- A marca do comentário ia sempre para a primeira palavra igual do bloco e se perdia quando o texto mudava. Agora acompanha as letras escolhidas. Comentários antigos continuam valendo pela busca do trecho.
- Conversa de um bloco apagado é lida no painel. Conversas na mesma linha não se cobrem. O cartão aberto não sai da página com o Otto aberto. Ponto azul no balão quando há novidade.
- Resultado de busca num arquivo criado como documento abre só o documento.
- Menu de três pontos do quadro: saiu o título "Gerar", que ficava sem nenhum item embaixo.

### Verificado localmente

Tipos, lint, build e testes unitários (novo: `laser.test.ts`). No Chrome, com Auth, Storage e Realtime substitutos: todos os percursos de `scripts/test-documento.mjs` (novos: `comentar` e `laser`), de `scripts/test-estudio.mjs` (novo: `ferramentas`) e de `scripts/test-ao-vivo.mjs`. Sem migration. Não verificado: Safari, Firefox, celular e tablet físicos.

## Otto que desenha como gente e modo Fast (31/12/2026)

- O cursor do Otto traça cada peça no quadro em vez de pular entre blocos prontos. Vale para qualquer IA, também com "Perguntar antes" ligado (a ideia tracejada é desenhada à mão antes de a pessoa decidir).
- Modo Fast (raio ao lado do globo, lembrado no navegador): até seis cursores em paralelo; sem esforço escolhido, usa o mais baixo que o modelo tiver.
- Diagramas: experimenta seis arranjos e fica com o que se lê melhor, ícone dentro da caixa (`icone` em cada nó), pessoa com rosto, setas que contornam as peças e nomes de seta que não caem uns sobre os outros. O site usa o mesmo motor (`mcp/distribuir.mjs`).
- Otto: nome curto num pedido é nome próprio (X é o antigo Twitter); desenho pedido não gera documento; página "Sem título" ganha nome, e o site dá um pelo título do desenho se a IA esquecer.
- Rostos do quadro com traço grosso e disco azul-claro.
- `drawly-mcp` 0.4.4. Com o 0.4.3 já valem o cursor, o Fast, os rostos, o título e o aviso contra documento; o desenho novo e o entendimento do pedido dependem do 0.4.4.

### Verificado localmente

Tipos, lint (0 erros), build, 148 testes unitários, 45 do MCP. No Chrome, com Auth, Storage e Realtime substitutos: 15 percursos de `scripts/test-documento.mjs`, os de `scripts/test-estudio.mjs` e os 8 de `scripts/test-ao-vivo.mjs` (novos: `pessoa` e `enxame`, com 11 peças, 11 setas e Ctrl+Z). `ia` e `celularInicio` caíram ao lado de partes que ligam um computador na mesma conta e passaram sozinhos; `texto` caiu na conta de quem não é dono do quadro (o título não muda) e passou na do dono.

Uso real do Claude Code (Haiku 5.5, Fast) no site local com "faça para mim um system design do X para aguentar um grande tráfego": entendeu o antigo Twitter, deu título, não criou documento, cerca de 30 s.

### Não verificado

Codex e serviços por chave de verdade com o desenho novo, celular físico, Safari e Firefox. Banco sem mudança: `test:db:local` não foi repetido.

## O padrão dos desenhos do Otto (31/12/2026)

- Os desenhos do Otto seguem o que foi medido em dois quadros do usuário, lidos com autorização dele pela sessão do conector e sem alteração: "Identidade visual" e "Landing e Início". As regras estão em `DESIGN.md`.
- Formas próprias para banco e fila, título com frase de apoio, notas com setinha azul, uma peça principal bem maior, menos peças e nenhum ícone genérico. O motor aplica; não depende de a IA lembrar.
- Arranjo novo (`mcp/arrumado.mjs`) para até 16 peças. Acima disso segue o de colunas, mais compacto.
- Brainstorm, resumo e comparação usam o mesmo motor, com a ideia principal no meio.
- Diagramas por texto do site: mesmos tamanhos e cores. Cilindro, fila e o arranjo novo ainda não existem neles, nem nos desenhos feitos com chave própria, que usam esse texto.
- `drawly-mcp` 0.4.5.

### Verificado localmente

Tipos, lint, build, 148 testes unitários e 46 do MCP. No Chrome, com serviços substitutos: os 8 percursos de `scripts/test-ao-vivo.mjs`, os 15 de `scripts/test-documento.mjs` e os de `scripts/test-estudio.mjs`. Uso real do Claude Code (Haiku 5.5, Fast) no site local, olhando cada imagem: system design do X, arquitetura do iFood, login com Google, brainstorm e resumo de aula, de 17 a 37 s.

### Não verificado

Codex e serviços por chave de verdade, celular físico, Safari e Firefox. Banco sem mudança.

## Vídeo do modo Fast (01/01/2027)

- `scripts/filme-fast`: vídeo de 33 s apresentando o modo Fast. Gera com `node scripts/filme-fast/gravar.mjs video <pasta>` (1080p a 60 quadros por segundo; `video <pasta> 3840 64` grava 4K e 1080p juntos, em 15 min, com a placa descansando metade do tempo; com três abas o computador travou); `folha` tira quadros para conferir.
- O desenho saiu do motor do Otto, o campo de mensagem foi fotografado do site, e as seis mãos seguem as regras de `src/lib/swarm.ts`. `material/` guarda essas peças.
- Câmera própria em WebGL, com foco e borrão de movimento por média de dezenas de amostras. Trilha e sons sintetizados no código, sem arquivo de terceiros. Codificação pelo próprio Chrome; nenhuma dependência nova.
- No vídeo o enxame leva cerca de 9 s, mais devagar que no produto, para dar tempo de ver. O tempo de a IA pensar não aparece.
- O vídeo fica em `outputs/fast`, fora do Git.

## Toda a parte de IA refeita (02/01/2027)

- Cursores contínuos (`src/lib/route.ts`): uma rota só, com velocidade e direção sem quebras. Desenho com mais de 60 peças é pintado em camadas numa varredura; a cópia de uma foto (1.900 peças) entra em cerca de 5 s.
- Painel e página do Otto refeitos: mesmo campo nos dois, rascunho guardado, imagem colada, arrastada ou escolhida, conversa que acompanha até o fim, falha com "Tentar de novo" e "Trocar de IA", pedido que começa da página e cria o quadro.
- opencode como terceira opção do computador ligado, com os modelos dos provedores da pessoa. Ferramentas dele limitadas às do Drawly e à web.
- Ferramentas novas: `tabela`, `circuito` (42 símbolos e `ci`, fios traçados), `desenho_tecnico` (vistas, cortes, cotas). `pintar` aceita a imagem do pedido, 2.000 peças por padrão e cores fiéis nos dois temas. Planta na identidade.
- As mesmas quatro valem para quem usa chave própria (`src/lib/aiDrawings.ts`); a foto é separada num worker.
- `drawly-mcp` 0.5.0.
- Migração `202701010001_drawly_43.sql`: aceita `opencode` em `pedidos_ia.agente`. Precisa entrar no Supabase antes do site.

### Verificado localmente

Tipos, lint (0 erros), build, 155 testes unitários, 59 do MCP e 38 no PostgreSQL local. No Chrome, com serviços substitutos: as 9 rotas de `scripts/test-ao-vivo.mjs` e as 17 partes de `scripts/test-estudio.mjs` (quatro repetidas em separado depois de falharem com todas juntas). Cursores a 58 a 60 quadros por segundo.

Uso real no site local, olhando cada imagem: Claude Code com Haiku 5.5 (esquema de sensor de luz, prateleira cotada, apartamento de 50 m², app de entregas, cópia de tabela e de esquema) e Sonnet 5.6 (cópia de uma foto de escritório). opencode de verdade com um modelo de teste local.

### Não verificado

opencode com um modelo de empresa (os gratuitos estavam no limite), Codex e chaves de verdade com as ferramentas novas, celular físico, Safari e Firefox. A exportação avisa que o worker de fontes do Excalidraw não carrega no site compilado e faz o mesmo trabalho na própria página.

## Fast que começa na hora e modelos padrão (02/01/2027)

- Fast antes passava uns 40 s olhando o quadro, procurando ícones e pensando. Agora o quadro vai junto com o pedido, as ferramentas de olhar e de buscar ícones ficam de fora, o esforço é o menor e o pensamento fica desligado nos modelos que aceitam (Haiku 5.5, Sonnet 5, Opus 5, 4.8 e 4.7). Escolher um esforço maior desliga o Fast.
- Ferramenta nova `design_system` (`mcp/vitrine.mjs`), no conector e com chave própria: a IA diz cores, letras, botões, campos, espaços, cantos, cartões e regras; lugar e contraste são calculados. Refaz um que já existe no mesmo lugar.
- Modelo padrão é o rápido de cada casa: Haiku 5.5, GPT-6 Luna (Codex e chave), Gemini Helium, DeepSeek Flash, Mistral Flash, Llama 4 Scout, Qwen Flash, Kimi Flash, GLM Flash e, na OpenRouter, Haiku 5.5. O Grok não tem um menor atual: fica o mais novo. Quem já tinha escolhido um modelo continua com ele.
- Entra no `drawly-mcp` 0.5.0, ainda não publicado. Conector antigo ignora o Fast novo e segue funcionando.

Medido com Haiku 5.5: redesign de um design system, primeira peça de 44,3 s para 6,4 s no conector. Pelo site, cursor em 4,2 s, primeiro traço em 8 s e tudo desenhado em 19 s. Dois pedidos ao mesmo tempo no mesmo computador: primeiro traço em 22 a 27 s.

### Verificado localmente

Tipos, lint (0 erros), build, 156 testes unitários, 61 do MCP e o PostgreSQL local. No Chrome, com serviços substitutos: as 9 rotas de `scripts/test-ao-vivo.mjs`, as 16 partes de `scripts/test-estudio.mjs` e as 15 de `scripts/test-documento.mjs` (`ia`, `celular` e `pessoas` repetidas em separado depois de falharem com tudo junto). Uso real: Claude Code com Haiku 5.5 e Codex com GPT-6 Luna.

### Não verificado

Chaves de verdade e os modelos padrão dos outros provedores, celular físico, Safari e Firefox.

### Publicação

Publicado pela `main`, com autorização do usuário, antes da migração `202701010001_drawly_43.sql`, que segue **pendente no Supabase remoto** (sem acesso ao painel na hora). O site não depende dela; só os pedidos pelo opencode. Ordem obrigatória: aplicar a migração e só depois publicar o `drawly-mcp` 0.5.0 no npm.
