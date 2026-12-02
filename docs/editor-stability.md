# Estabilização do editor — 01/12/2026

Nota de continuidade (02/12): o relato abaixo registra a correção da versão 0.18.1. A rodada de desempenho adotou e validou o SDK oficial exato 0.18.0-30a4c63; nele a geometria/viewport são nativos e permanece somente a reserva de largura anterior ao input em scripts/editor-caret-reserve.mjs, aplicada por scripts/patch-editor-reserve.mjs. A regra de movimento reduzido com duração 0s permanece. Consulte PERFORMANCE.md e PROGRESS.md para a validação e publicação desta atualização. Os scripts antigos de geometria são preservados como histórico, sem aplicação no novo SDK.

## Refinamento imersivo — 02/12/2026

O cabeçalho personalizado foi removido, incluindo seus 73 px de altura. Ações de nuvem integradas ao MainMenu público e indicador ao Footer público. No modo móvel, onde esse slot não é renderizado pela versão 0.18.1, indicador discreto fica acima do canto inferior direito. O estado é distribuído por contexto apenas aos componentes de nuvem; o editor mantém snapshot inicial estável e não recebe status de sincronização. O título da aba acompanha o nome do quadro. Renomeação reutiliza a RPC existente com revisão esperada, serializada com o salvamento. Sem mudanças de schema ou no algoritmo de digitação.

Suíte imersiva em scripts/test-editor-immersion.mjs: altura total, nome da aba, renomeação remota, ações do menu, retorno à lista, três dimensões (1440×1000, 900×650, 390×844) e dois temas. Passou localmente com Supabase real e em produção. Capturas de cada dimensão/tema inspecionadas. A suíte de 21 cenários passou na publicação com Chrome 158 e movimento reduzido: 7.600 medições, rolagem interna zero, nenhum pageerror, uma imagem enviada uma única vez. Concorrência entre abas também aprovada. Ensaios intermediários foram interrompidos ou falharam por hot reload, tradução/codificação e seletores antigos; não são contados como aprovações. A suíte local antiga permanece como evidência histórica da correção anterior; a aprovação completa deste refinamento é a de produção.

Implantação Cloudflare: 4ca91a98-9b98-469d-afa1-88aef34da0e4; 367 arquivos, ZIP validado e HTML público conferido com dist. Bundle index-BHKgvgDB.js. Documentação acadêmica e banco não foram alterados. Limites de cobertura anteriores permanecem: Chromium/Chrome, sem ensaio de aparelhos físicos ou Firefox/Safari.

**Diagnóstico atual confirmado no Chrome real do usuário:** a regra global de movimento reduzido definia `transition-duration: 0.01ms` em todos os elementos. Isso criava uma transição CSS de largura na textarea nativa (`transition-property: all`), deixando sua largura efetiva atrasada durante a tecla. Chrome 158, com essa preferência ativa: até 17 px de rolagem interna. Alterando exclusivamente a duração para `0s`, na mesma aba e com as mesmas teclas: nenhuma transição de largura e rolagem zero. A correção está na própria regra de `src/styles.css`, sem alterar preferências do usuário. Os diagnósticos e aprovações anteriores abaixo são históricos e não demonstravam resolução desse cenário, pois os ensaios anteriores não emulavam movimento reduzido.

**Validação da correção atual:** 21 cenários completos passaram localmente e em produção usando Chrome instalado 158.0.8127.88 e movimento reduzido ativo. Cada execução acumulou 7.600 medições, rolagem máxima zero durante input/frames e nenhum pageerror. Nova regressão falhou no build anterior antes de passar no corrigido. Testes separados de concorrência e produção também passaram novamente. Relatórios em `outputs/editor-stability-local/report.json`, `outputs/editor-stability-production/report.json` e resumo nativo em `outputs/reduced-motion-native-regression.json`. Implantação Cloudflare `9d609f24-0545-40d1-9f1c-9350ac11cc73`, bundle `index-D5yONzKV.js`. Capturas finais inspecionadas e teclas físicas repetidas no Chrome real após recarregamento da publicação permanente.

O teste `npm run test:editor` emula movimento reduzido por padrão. Em PowerShell, `$env:CLOUD_TEST_BROWSER_CHANNEL='chrome'` seleciona o Chrome instalado; `$env:CLOUD_TEST_REDUCED_MOTION='no-preference'` permite repetir sem essa preferência. O teste usa apenas sessões e quadros fictícios do projeto dedicado. Não altera as preferências do sistema nem as extensões. OAuth não foi reexecutado nesta rodada. Firefox/Safari e aparelhos físicos permanecem fora da cobertura executada.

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

### Primeira rodada publicada — cobertura insuficiente

Produção validada em 01/12/2026: 17 cenários aprovados, 353 amostras de frames, nenhum pageerror e apenas um upload da imagem durante a sessão completa. A suíte cobre edição durante requisição atrasada, digitação contínua superior a 15 segundos, offline/reconexão, erro com retentativa, ferramentas nativas, temas, biblioteca, viewport móvel e recuperação integral em contexto novo. Relatório: `outputs/editor-stability-production/report.json`. Teste separado de duas abas e regressão de produção existente também passaram. OAuth real foi validado anteriormente; estes ensaios usam contas fictícias com sessões Supabase válidas.

Instalação limpa, 12 testes Vitest, três testes geométricos, typecheck, lint, formatação e build passaram. Banco: 18 grupos locais e dez grupos Supabase reais, registrados separadamente. A ponte de tema controla somente transições nativas novas para evitar realimentação React; regras CSS escuras também excluem os controles do editor. Capturas desktop, escura e móvel inspecionadas.

Os casos instrumentados de digitação dentro da área visível tiveram deslocamento interno zero. Textos que ultrapassam a área visível continuam usando a rolagem nativa para acompanhar o cursor. Não foram testados Firefox, Safari ou dispositivos físicos. A pequena adaptação do pacote permanece vinculada à versão 0.18.1 e deve ser reavaliada na próxima atualização.

### Reabertura a partir do relato e da gravação do usuário

A primeira rodada não resolveu a experiência relatada. O vídeo fornecido em 01/12/2026 foi examinado em sequência e em frames: em torno de 6,5 segundos, a inserção de uma letra em “Opa” corta momentaneamente o início da palavra, que volta no frame seguinte. A gravação original permanece na localização fornecida; as extrações ficam apenas em `work/`, sem envio ao repositório ou serviço externo.

A instrumentação ampliada reproduziu `scrollLeft=10/11` no próprio evento input da publicação anterior. O teste anterior amostrava principalmente requestAnimationFrame, depois que a caixa já havia crescido. Por isso os frames medidos em zero não demonstravam ausência do defeito transitório. Linhas sem quebra ainda mantinham rolagem interna de até 653 px: outro caso não coberto pelos parágrafos com quebras intencionais.

A segunda correção preserva a geometria ancorada e acrescenta dimensionamento antes de o navegador inserir o caractere (`beforeinput`), espaço para o cursor e altura suficiente aos glifos. O texto livre recebe sua largura real, sem ser limitado à largura restante da tela. Um viewport separado acompanha o cursor por movimentação do canvas. Home/End e a substituição de texto longo também retornam à área visível, considerando o painel de propriedades. O texto e seu histórico continuam sob controle do editor nativo; o mecanismo não troca a cena, não esconde a edição nem desabilita o cursor.

O posicionamento básico e a ideia do viewport têm referência no código oficial citado acima. A antecipação do dimensionamento e a adaptação à API da versão 0.18.1 são código específico deste projeto, em `scripts/editor-caret.mjs`; não devem ser descritos como cópia integral de uma correção oficial. O postinstall verifica cada ponto de integração em dev/prod e exige reavaliação na atualização do pacote.

Regressões novas: comparação dos pixels da primeira linha enquanto outra cresce, três fontes × três alinhamentos, medição durante input e nos frames seguintes, linha maior que a tela, Home/End, substituição por texto curto e reprodução do prefixo da gravação. A suíte admite `CLOUD_TEST_DEVICE_SCALE=1.25` e `CLOUD_TEST_CPU_RATE=4` para testar escala fracionária e main thread mais lenta. Resultados finais desta rodada constam em PROGRESS.md e no relatório gerado após a execução, sem reaproveitar a aprovação da suíte anterior como prova desta correção.

Resultado final em produção: **20 cenários aprovados; 7.600 medições; zero rolagem interna no evento input e nos frames; zero pageerrors**. O primeiro “O” permaneceu pixel a pixel igual após cada tecla da reprodução. Autosave, recuperação, imagens, importação/exportação e concorrência passaram novamente no endereço público. Build publicado: `index-CUxHBsQn.js`; implantação Cloudflare `e5518604-aad1-4d77-a912-698ebe5e1d5d`. Os resultados completos e limites do ensaio de CPU/escala estão em PROGRESS.md. O vídeo original do usuário permanece privado e não integra o pacote de evidências versionado.
