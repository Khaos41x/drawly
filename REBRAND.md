# Identidade Drawly — entrega de 03/12/2026

Produto: Drawly. Principal: https://drawly-agu.pages.dev/. Código privado: https://github.com/Khaos41x/drawly. A mudança preserva o projeto Supabase mbhgkjekulzhdyvpgqge, usuários, tabelas, RLS, objetos Storage e todos os quadros.

## Aplicação da marca

Arte fornecida pelo usuário: ícone preto com lápis branco/traço azul e wordmark Drawly. Os anexos disponíveis são PNGs; os SVGs encontrados no Downloads são de outra marca e não foram utilizados. Assets web são redimensionamentos determinísticos da arte, sem redesenho. A arte original está preservada. Não há conversão raster disfarçada de vetor.

Logotipo na entrada/dashboard/móvel/tela vazia, títulos da aba, favicon, Apple touch icon, manifesto, descrição e metadados sociais atualizados. Fonte da marca mantida na arte; UI usa fontes de sistema, sem redistribuir SF Pro. Superfícies neutras, sem roxo. O pequeno wordmark é invertido no escuro; não se aplicou filtro ao canvas. WelcomeScreen usa a API pública do componente oficial. Autosave, caret, cache e renderização gráfica não foram reimplementados.

GitHub: repositório renomeado, mantido privado, origin local atualizado; OAuth App 4069982 com nome, logo, cor de fundo, descrição e homepage Drawly. Mesmo client ID/callback/escopos; nenhum segredo regenerado. Supabase: nomes de projeto/organização Drawly; Site URL novo e redirect exato adicionado, mantendo o anterior. O slug interno da organização e a referência do projeto não mudam.

## Endereço anterior e compatibilidade

https://excalidraw-cloud-7ya.pages.dev/ serve a mesma versão Drawly. Não foi redirecionado automaticamente: armazenamento local pertence à origem e um rascunho ainda não sincronizado poderia deixar de ser acessível ao trocar de domínio. Sincronizar ou exportar no endereço antigo antes de limpar seus dados. No novo endereço, entrar com a mesma conta recupera os quadros remotos.

O identificador interno IndexedDB excalidraw-cloud/drafts foi mantido, com comentário explícito. Formato .excalidraw, namespaces/classes do pacote, licenças, migrations já aplicadas, valor histórico de source no SQL e evidências antigas permanecem tecnicamente corretos. Não houve substituição cega de strings de protocolo ou dos desenhos dos usuários.

Referências oficiais: [URLs permitidas no Supabase Auth](https://supabase.com/docs/guides/auth/redirect-urls) e [projetos Cloudflare Pages](https://developers.cloudflare.com/api/resources/pages/subresources/projects/methods/create/). A configuração foi conferida no painel, não inferida apenas da documentação.

## Publicação

Primeira publicação Drawly: afc4659a-2a95-49bc-8842-cd0a93cc0307. Final: a8e2c2b9-1ee5-4dba-91de-34067d90f170. Compatibilidade no endereço antigo: 867cc0e1-3430-4daa-b87c-e3b44213b687. Ambos com 383 arquivos. O ZIP final difere do primeiro somente em index.html (canonical/social); todos os assets/runtime que passaram as suítes completas são idênticos. HTTPS e hashes conferidos em outputs/branding-drawly/release.json.

Baseline preservado: commit d411dd4 / Pages cc7643d6-ffec-4602-b743-647a1dc891f3. Sem migration para rollback de frontend. Segredos, sessões e traces brutos não fazem parte do Git ou dos assets publicados.

## Verificação executada

- Build, typecheck, lint, format e 12 testes Vitest aprovados. Dependências mantidas; apenas o nome npm mudou para drawly.
- 21 cenários no endereço Drawly, 7.600 amostras de digitação, rolagem interna zero e nenhum pageerror; inclui edição durante RPC lenta, autosave, offline/reconexão, imagens, zoom, movimentos, undo/redo e contexto limpo.
- Dashboard: oito layouts claros/escuros, menus/pastas, renomeação/movimentação, exclusão da pasta fictícia preservando três quadros e novo quadro criado na pasta correta. Suíte imersiva e concorrência entre duas abas aprovadas.
- Produção: desenho/imagem, autosave, exportação/importação, falha de rede, logout, recuperação integral em contexto limpo e isolamento da segunda conta aprovados, com Supabase real e dados fictícios.
- Cena mista fictícia criada em 01/12 recuperada no novo domínio: texto/geometria/bytes de imagem preservados; zero saves ao abrir.
- Marca: entrada desktop/móvel clara/escura, recursos carregados, manifesto, títulos e destino OAuth testados nos dois domínios. O harness foi corrigido para aguardar decode de todas as imagens; a checagem imediata anterior tinha corrida de carregamento, sem caracterizar arquivo quebrado.
- Login OAuth real executado pelo navegador integrado com a sessão GitHub já autorizada: retornou para https://drawly-agu.pages.dev e abriu Meus quadros com título Drawly. Nenhum conteúdo de quadro real foi aberto ou alterado. O teste automatizado de destino OAuth é interceptado e não é apresentado como login humano.
- Tela vazia do editor conferida visualmente em desktop claro/escuro e celular escuro, além do dashboard desktop/celular: logos íntegros, sem sobreposição ou deslocamento dos controles nativos. Inspeção automatizada confirmou filter: none em todos os canvases e ausência de pageerrors. Evidências em outputs/branding-drawly/editor-empty*.

## Material acadêmico

Somente duas ocorrências nominais alteradas na cópia do DOCX aprovado: capa e apresentação. Formatação de runs/parágrafos, dados dos integrantes, data, tabelas, SQL e DER preservados. Exportado pelo Word: oito páginas, DER na terceira em paisagem, texto selecionável/pesquisável, vínculo pastas.proprietario_id íntegro. Todas as oito páginas renderizadas e inspecionadas. DOCX continua editável; DER continua no formato nativo brModelo. Versão anterior preservada.

Novos arquivos: outputs/documentacao-academica-drawly.docx, outputs/documentacao-academica-drawly.pdf e outputs/drawly-documentacao-academica.zip. O ZIP inclui DER nativo/exportado e modelo-fisico-completo.sql, estes três copiados byte a byte do pacote aprovado, sem alterar o modelo físico.

Limites: Chrome/Chromium; sem nova execução de Safari/Firefox ou benchmark nesta etapa de identidade. SVGs Drawly não foram recebidos. Não foi comprado domínio ou plano pago. Evidências históricas de desempenho continuam em PERFORMANCE.md.
