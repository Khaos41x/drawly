# Estabilização do editor — 01/12/2026

## Diagnóstico reproduzido

Comparação real no navegador integrado com excalidraw.com e gravação/instrumentação Chromium em três superfícies: aplicação publicada, componente 0.18.1 isolado sem CSS/persistência da aplicação, e editor original. O pacote isolado e a aplicação mantiveram `scrollLeft=1` em quadros renderizados; o original ficou em zero. O transform do pacote tinha origem central dependente da largura fracionária do texto; o original atual usa origem 0 0, âncora de alinhamento e largura inteira para texto sem quebra automática. Não foi identificada remontagem durante o save como causa dessa diferença.

Aplicado backport localizado do posicionamento nativo, sem esconder texto, desabilitar scroll/caret ou usar overlay. O patch mantém largura exata do texto com quebra, rotação, alinhamento e escala. Fonte MIT: [getEditorPlacement no repositório oficial](https://github.com/excalidraw/excalidraw/blob/f4e5226a3d84d51758e5967c23674f3671c11ea5/packages/excalidraw/wysiwyg/textWysiwyg.tsx). O npm foi consultado: latest continua 0.18.1; não foi adotado pacote preview.

`scripts/patch-editor-text.mjs` aplica o ajuste nos bundles dev/prod durante postinstall. Verifica versão e uma única correspondência para cada alteração; falha se a distribuição mudar, em vez de aplicar um patch incerto. Algoritmo e testes geométricos em scripts/editor-text-placement*.mjs. Remover/reavaliar esse backport ao atualizar o editor para release que incorpore a correção.

## Integração

- NativeCanvas memorizado: cena inicial e callbacks estáveis; status do save não é propriedade do editor. Resposta Supabase só atualiza revisão/baseline/cache; não chama updateScene nem troca a cena.
- onChange usa getSceneVersion e os quatro campos appState exportáveis da versão fixada (fundo e opções de grade). Seleção, ferramenta, ponteiro e zoom não serializam a cena.
- Captura da cena não serializa base64 de imagens a cada tecla; bytes imutáveis ficam separados até exportação/upload. Validação e imagens privadas permanecem.
- CSS de botões/inputs/títulos da aplicação exclui descendentes do Excalidraw. Corrige interferência observada nos seletores de cores e controles nativos.
- Menu nativo preservado, incluindo biblioteca, importação, exportação/imagens, ajuda, limpar canvas, fundo e alternância de tema integrada ao estado da aplicação.

## Salvamento

Autosave depois de até 2 segundos de inatividade, com prazo máximo de 15 segundos para edições contínuas; cache de recuperação após 400 ms. Uma gravação por vez. Alterações posteriores ao snapshot enviado continuam pendentes e ganham novo envio após a confirmação, sem substituir o canvas aberto. Falhas temporárias de rede têm retentativa progressiva; online dispara a retomada. Erros mantêm rascunho/exportação, com ação explícita de tentar novamente. Conflitos preservam a revisão local e permitem exportar/salvar como outro quadro.

O header tem altura fixa; status usa linha reservada e ícone fixo. Avisos sobrepõem a área do editor sem mudar as dimensões do canvas. Não existe botão “Salvar agora” no header. Ctrl+S e a ação secundária “Salvar na nuvem” do menu permanecem opcionais; os trechos acadêmicos sobre salvamento manual continuam corretos e o documento aprovado não precisa ser refeito.

## Evidências e limites

Arquivos baseline e after-local em outputs/text-investigation, com gravações WebM e snapshots de frames. O deslocamento interno renderizado passou de 1 px para 0 no componente e na aplicação corrigidos. Testes de browser reproduzíveis em scripts/test-editor-experience.mjs, sem chave administrativa; somente quadros/contas fictícios do projeto dedicado. Relatórios distinguem teste local conectado ao Supabase real de teste no endereço de produção. OAuth já validado em entrega anterior, não inferido de tokens de teste.

Não afirmar equivalência de versões: excalidraw.com tem recursos mais recentes do que o pacote npm estável; o projeto preserva as ferramentas disponibilizadas pela versão oficial fixada. Nenhuma mudança de schema ou nos quadros anteriores. Os limites Free e os limites de tamanho do produto continuam aplicáveis.

### Resultado publicado

Produção validada em 01/12/2026: 17 cenários aprovados, 353 amostras de frames, nenhum pageerror e apenas um upload da imagem durante a sessão completa. A suíte cobre edição durante requisição atrasada, digitação contínua superior a 15 segundos, offline/reconexão, erro com retentativa, ferramentas nativas, temas, biblioteca, viewport móvel e recuperação integral em contexto novo. Relatório: `outputs/editor-stability-production/report.json`. Teste separado de duas abas e regressão de produção existente também passaram. OAuth real foi validado anteriormente; estes ensaios usam contas fictícias com sessões Supabase válidas.

Instalação limpa, 12 testes Vitest, três testes geométricos, typecheck, lint, formatação e build passaram. Banco: 18 grupos locais e dez grupos Supabase reais, registrados separadamente. A ponte de tema controla somente transições nativas novas para evitar realimentação React; regras CSS escuras também excluem os controles do editor. Capturas desktop, escura e móvel inspecionadas.

Os casos instrumentados de digitação dentro da área visível tiveram deslocamento interno zero. Textos que ultrapassam a área visível continuam usando a rolagem nativa para acompanhar o cursor. Não foram testados Firefox, Safari ou dispositivos físicos. A pequena adaptação do pacote permanece vinculada à versão 0.18.1 e deve ser reavaliada na próxima atualização.
