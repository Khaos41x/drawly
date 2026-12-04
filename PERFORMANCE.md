# Desempenho do Drawly

Investigação de **02/12/2026**, anterior à adoção da marca Drawly em 03/12; URLs, versões e evidências históricas abaixo foram preservadas. Versão publicada em https://excalidraw-cloud-7ya.pages.dev/. Schema, autenticação, documentos acadêmicos e quadros dos usuários foram preservados. Todos os ensaios usam contas e conteúdo fictícios.

## Diagnóstico e alterações

Foram confirmados quatro gargalos:

1. **Serialização no caminho de interação.** A integração capturava e comparava cenas completas em alterações do editor. A captura foi adiada para pausa, persistência, exportação e navegação. O resultado canônico é reutilizado por snapshot imutável; seleção, ponteiro e zoom não provocam serialização.
2. **Filtro sobre os canvases no tema escuro.** O SDK 0.18.1 usava invert(0.93) hue-rotate(180deg) nas superfícies estática e interativa. Foi adotado o renderer oficial mais recente, que preserva as cores sem aplicar esses filtros ao canvas completo.
3. **Timers órfãos de autosave.** Uma confirmação ou retry substituía o identificador de um timer sem cancelar o agendamento anterior. O cancelamento agora acontece imediatamente antes da substituição, depois das esperas assíncronas.
4. **Trabalho repetido durante envio lento.** A proteção de requisição em andamento ocorria depois de capturar a cena. Após 15 segundos, novas tentativas repetiam essa captura. A proteção foi movida para antes da materialização; alterações durante o envio mantêm o cache local, deixando o próximo envio para confirmação/retry.

A aplicação continua usando o editor oficial. Não foram introduzidos renderer paralelo, backend, worker próprio, redução de DPR/resolução, limitação do histórico ou modo extra de desempenho.

## Ambiente e método

- Chrome **158.0.8127.88**, viewport **1280×900**, DPR **1** e CPU limitada em **4×** por CDP nos benchmarks.
- CDP identificou SwiftShader e canvas/composição/rasterização por software. Não alteramos configurações administrativas ou mecanismos de segurança da VM. Throttling de CPU não reproduz toda a pilha do SERPRO Virtual.
- Cenas equivalentes de **100, 1.000 e 3.000 retângulos**, com uma trajetória de **100 movimentos de desenho livre**. O renderer conserva suas próprias otimizações de visibilidade e cache.
- **Três execuções por tema/aplicação**, com contexto e quadro novos. O site oficial importa o mesmo arquivo pelo menu nativo. A cena é verificada por pixels, o tema pela classe efetiva e a ferramenta por seu estado ativo.
- As tabelas mostram medianas. O p95 é calculado por execução e depois resumido pela mediana; não é intervalo de confiança estatístico.
- Instrumentação: requestAnimationFrame, PerformanceObserver, CDP Performance/SystemInfo, rede e traces devtools.timeline/v8. Agregação em scripts/summarize-performance.py.

**Limites das métricas:** rAF aproxima a cadência, sem medir FPS físicos apresentados, frames realmente perdidos ou input-to-photon. ScriptDuration/TaskDuration não são percentual global de CPU. RAM física e memória de bitmaps fora do heap JS não foram medidas. Contagem de commits React em produção não foi medida.

Baseline: commit **7c7be59**, tag **perf-baseline-20261202**, Pages **4ca91a98-9b98-469d-afa1-88aef34da0e4**. O site oficial foi medido como servido no dia, sem presumir o mesmo commit do npm. React, Supabase JS, Vite e demais dependências diretas mantiveram as versões anteriores; o SDK foi a alteração direta de runtime.

## Cadência comparativa

Valores em milissegundos; menores são melhores.

| Elementos | Tema | Cloud anterior: média | Cloud otimizado: média | Oficial: média | p95 anterior → otimizado |
|---:|---|---:|---:|---:|---:|
| 100 | Claro | 17,30 | 17,68 | 17,21 | 16,8 → 16,8 |
| 100 | Escuro | 21,55 | 17,97 | 17,22 | 33,4 → 16,8 |
| 1000 | Claro | 32,40 | 18,16 | 17,54 | 83,4 → 16,8 |
| 1000 | Escuro | 37,69 | 18,10 | 17,62 | 83,4 → 16,8 |
| 3000 | Claro | 81,24 | 17,98 | 17,96 | 250,0 → 16,8 |
| 3000 | Escuro | 70,20 | 18,10 | 17,96 | 250,0 → 16,8 |

Em cenas pequenas e claras, não há diferença que justifique afirmar ganho relevante. Nas maiores, a redução é ampla. A cadência clara/escura passou a se aproximar do original, sem reduzir qualidade.

Os casos 100/3.000 foram medidos após a troca do renderer, antes das últimas proteções de requisição em andamento. Não houve save na janela medida da versão otimizada nesses casos; o caminho gráfico é o mesmo. O caso 1.000 foi repetido no **build final**, com comparação remota dos **101 pontos completos** após a janela cronometrada.

Trabalho JS e intervalos altos na cena de 1.000 elementos:

| Tema | JS anterior (s) | JS final (s) | Intervalos rAF >33 ms | Long tasks |
|---|---:|---:|---:|---:|
| Claro | 9,168 | 1,021 | 25,82% → 2,70% | 97 → 3 |
| Escuro | 9,485 | 1,154 | 46,17% → 2,15% | 100 → 3 |

JS acumulado corresponde aos mesmos movimentos, com a duração necessária a cada versão. Não representa CPU global. Ainda existem outliers nativos; não prometemos 60 FPS em toda cena.

## Desenho contínuo e salvamento

Teste adicional: **1.200 movimentos**, 3.000 elementos, tema claro, CPU 4×, **duas execuções completas por condição**. Não misturar essa carga com o teste curto.

| Condição | Média rAF (ms) | p95 (ms) | RPCs durante o gesto, por execução |
|---|---:|---:|---|
| Antes da correção de timers | 22,08 | 33,4 | 18/19 |
| Timers corrigidos | 19,36 | 33,3 | 4/4 |
| Site oficial | 19,72 | 33,4 | — |

Antes da correção dos timers, as execuções duraram aproximadamente 75 segundos e fizeram 18/19 RPCs. Depois, aproximadamente 64–66 segundos, com quatro RPCs durante o gesto e uma final após a pausa. Os **1.201 pontos finais** foram comparados integralmente com a exportação nativa e recuperados do Supabase. A verificação inicial da série anterior conferia apenas quantidade de elementos; ela não é prova dos últimos pontos.

O p95 próximo de 33 ms também aparece no site oficial para esse traço denso. Não há evidência de custo adicional relevante da nuvem nessa carga. A proteção final de requisição lenta foi validada separadamente, sem mudar o renderer.

Regressões dirigidas:

- **Timer órfão:** antes, três requisições em aproximadamente 6,6 segundos de digitação contínua; depois, uma durante a edição e uma ao parar. O caminho de erro também foi reproduzido/corrigido. Nele, três requisições totais são intencionais: falha inicial, replay da operação pendente e última edição.
- **Requisição ativa por mais de 15 segundos:** antes, **84** capturas completas em aproximadamente 22 segundos; depois, **zero**, incluindo Ctrl+S repetido. A instrumentação conta JSON.parse de cenas grandes durante digitação contínua. Cache legítimo ao parar não é classificado como trabalho redundante. Foco e texto remoto exato foram verificados.
- **Comportamento final:** pausa de 2 segundos, agendamento máximo de 15 segundos durante edição, cache de recuperação em pausa de 400 ms e uma requisição por vez. Se um envio demora, o seguinte aguarda sua confirmação/erro; não há fila ilimitada. A confirmação remota nunca reaplica a cena.

Snapshots, revisão esperada, operação idempotente, rascunhos, conflitos e upload privado antes do commit foram preservados. Exportar, sair e copiar um conflito materializam a cena atual. Disponibilidade de imagens entra na assinatura sem serializar base64 por evento; isso também corrigiu uma corrida de imagem na exportação encontrada durante os testes.

## Modo escuro e decisões

CSS e computed style confirmaram os filtros sobre os dois canvases no SDK antigo. No novo, ambos ficam sem filtro de superfície.

| Experimento | Resultado | Decisão |
|---|---|---|
| Remover somente o filtro antigo | Aproximadamente 17–18 ms, com cores incorretas | Diagnóstico causal; descartado como solução |
| Matriz SVG equivalente em sRGB | Diferença de pixels zero em paleta/imagem, mas aproximadamente 24–27 ms | Sem benefício relevante; descartada |
| Backport completo | Muitas rotinas de cores, cache, imagens e exportação | Evitado para não manter fork amplo |
| Pacote oficial exato com correções | Paridade aproximada entre temas, regressões executadas | Adotado |
| Redução de resolução/histórico | Desnecessária para a melhoria observada | Não implementada |
| Workers próprios, WASM/WebGL/WebGPU | Cópias repetidas e timers eram os gargalos da integração | Não introduzidos especulativamente |

Fontes primárias: [pacote exato](https://www.npmjs.com/package/@excalidraw/excalidraw/v/0.18.0-30a4c63), [commit 30a4c63](https://github.com/excalidraw/excalidraw/commit/30a4c63), [renderer estático — PR 10578](https://github.com/excalidraw/excalidraw/pull/10578), [renderer interativo — PR 12050](https://github.com/excalidraw/excalidraw/pull/12050).

Foi fixado **0.18.0-30a4c63**, publicado em 01/12/2026. É um **snapshot oficial do canal next**, anterior a uma release formal; não é latest. O pin exato/lockfile impedem atualização automática. Testes e rollback reduzem o risco do snapshot, sem garantir ausência universal de regressões. A alternativa de backport extenso teria maior manutenção.

A geometria/viewport de texto agora são nativos. O backport anterior foi aposentado; permaneceu somente a pequena reserva de largura antes de input/paste, porque o teste sem ela ainda rolou a textarea em 11 px. O patch verifica versão exata, correspondência única em dev/prod e concordância com o fonte em cada build. A regra de movimento reduzido continua em **0s**, evitando a antiga transição de largura.

## React, memória e integridade

NativeCanvas permanece separado do contexto de persistência, com cena inicial e callbacks estáveis. Os testes verificam continuidade de textarea/canvas, foco e geometria durante RPC lenta; não afirmamos contagem de renders React que não medimos.

Cenas legadas são normalizadas uma vez pelas APIs públicas restoreElements/restoreAppState; isso não vira edição. O campo nativo lockedMultiSelections também é preservado. Um quadro fictício misto de 01/12 abriu sem save: ordem, texto, dimensões, cores e imagem íntegros. PNG/SVG nativos claros/escuros preservaram a imagem incorporada e dimensões **750×430**; PNGs foram inspecionados.

Memória em oito ciclos de abrir/editar/fechar, alternando tema e coletando lixo:

- Nós DOM: **10024 → 10015**; listeners: **1638 → 1638**, estáveis na série nova. A série anterior crescia por ciclo. Níveis absolutos não são diretamente comparáveis, pois a conta fictícia acumulou mais quadros.
- Heap JS: **11,23 → 13,40 MB**; crescimento concentrado nos primeiros ciclos e desaceleração nos últimos. Não é prova de ausência de vazamento por horas.
- Sessão de **302,6 segundos**, 100 ciclos, perda/reconexão e texto remoto exato: heap **7,60 → 8,71 MB**, com texto/histórico crescendo, sem pageerror.

Traces agregados em outputs/performance/verified-trace-summary.json. Durações aninhadas não são aditivas; categoria de raster/compositor ausente não significa custo zero. Traces são diagnóstico e ficam fora das medianas. Não inferimos RAM física a partir de heap.

## Carregamento e aparência

O lazy import já existente foi mantido e verificado: o chunk do SDK e fontes exclusivas de desenho não são requisitados no dashboard. As duas fontes Assistant compartilhadas com a interface continuam necessárias. Não afirmamos redução de bundle/TTI que não medimos. Frontend estático e fontes locais foram mantidos.

Não há novo cabeçalho, barra ou seletor de desempenho. Somente o indicador móvel foi deslocado para acima dos controles nativos de undo/redo e retorno ao conteúdo, que mudaram no SDK. Foi acrescentado teste de interseção. Capturas de **1440×1000, 900×650 e 390×844**, nos dois temas, foram inspecionadas. Exportação e dados não tiveram qualidade reduzida.

## Validação executada

| Grupo | Resultado |
|---|---|
| Typecheck, lint, format e build | Aprovados |
| Vitest | 12 testes aprovados |
| PostgreSQL/PGlite local | 18 grupos; Auth/Storage substitutos locais, não Supabase Cloud |
| Supabase Cloud real | 10 grupos Data API/RPC/Auth getUser/Storage/RLS aprovados |
| Editor público | 21 cenários, 7600 amostras, scroll interno zero, nenhum pageerror |
| Produção | Pasta/quadro, desenho, imagem, autosave, offline, logout, contexto limpo, importação/exportação e isolamento |
| Concorrência | Revisão antiga rejeitada, rascunho/exportação/cópia preservados |
| Regressões dirigidas | Exportação/saída imediatas, timers, requisição >15 s, legados sem revisão artificial |
| Memória/resistência | Oito ciclos e sessão de cinco minutos, nos limites acima |
| Exports | JSON com bytes íntegros; PNG/SVG nos dois temas com imagem incorporada |
| Dependências de produção | npm audit --omit=dev: zero alertas na execução registrada |

OAuth humano não foi reexecutado nesta rodada; testes usam sessões Auth fictícias válidas. O provedor GitHub não mudou. Google Auth/cadastro por email estão fora desta tarefa.

Validade: medições iniciais do oficial com cena vazia foram descartadas, assim como pedidos de tema não confirmados. Somente séries verificadas entram na comparação. Seletores rádio/botão e um feature probe inconsistente de File System Access foram corrigidos no harness; falhas de preparação não são contadas como aprovações. Timers e requisição longa foram defeitos reais reproduzidos antes de corrigir.

## Reprodução

~~~powershell
npm ci
npm run typecheck
npm run lint
npm run format:check
npm test
npm run test:db:local
npm run build
~~~

Testes remotos exigem .env.test ignorado, duas contas fictícias e guard do projeto dedicado, conforme docs/testes-cloud.md. Não usar projetos não relacionados.

~~~powershell
$env:PERF_TARGET='cloud'
$env:PERF_ELEMENTS='1000'
$env:PERF_ACTION='draw'
$env:PERF_REPEATS='3'
$env:PERF_VERIFY_REMOTE='1'
$env:PERF_LABEL='nova-medicao'
node --env-file=.env.test scripts/benchmark-performance.mjs
python scripts/summarize-performance.py
~~~

O agregador exige três execuções completas por tema e nomes revisados explicitamente. PERF_TARGET=official usa o original; CLOUD_TEST_APP_URL=https://4ca91a98.excalidraw-cloud-7ya.pages.dev usa o baseline imutável. PERF_STEPS=1200 com PERF_ELEMENTS=3000 reproduz o traço longo. PERF_TRACE=1 é diagnóstico.

Scripts dirigidos: test-autosave-timers.mjs, test-slow-request-performance.mjs, test-immediate-snapshot.mjs, test-legacy-open.mjs, test-legacy-cloud-scene.mjs, test-loading.mjs, test-native-image-exports.mjs, test-performance-memory.mjs e test-performance-soak.mjs. test:production encerra a sessão fictícia; renovar suas credenciais de teste antes de outra execução. Segredos nunca são versionados.

## Implantação e rollback

- Entrega: **73afa751-56ef-42ac-b297-5f145944fad3**, Cloudflare Pages, **376 arquivos**. O último upload acrescentou somente LICENSE-EXCALIDRAW.txt; os 375 arquivos anteriores são idênticos por SHA-256 ao runtime b5f49f5b-eaeb-47f6-a745-1c4dabaeb9d2, no qual as regressões finais e o benchmark de 1.000 elementos foram executados.
- Build: **index-OCCsFizE.js**, **index-1ZRbQ9bz.css**. ZIP conferido por CRC/bytes, Success observado e HTML HTTPS 200 igual ao build. Manifesto em outputs/performance/release-validation.json.
- Baseline preservado: **perf-baseline-20261202 → 7c7be59**, Pages **4ca91a98-9b98-469d-afa1-88aef34da0e4**. Rollback de frontend não exige migration/apagar quadros. Exportar antes de retornar a SDK antigo se a cena usar tipos disponíveis somente na versão nova.
- SQL, RLS, Storage privado e documentação acadêmica mantidos. Sem servidor permanente na VM. Vídeos/traces brutos permanecem locais e ignorados; agregados e evidências verificadas acompanham o código.

## Limites e manutenção

A cobertura é Chrome/software/DPR 1 e as cargas descritas. Não foram testados Firefox/Safari, display físico, toda a pilha remota do SERPRO, muitas fotos grandes, DPR 2 ou várias horas de sessão. Prova de integridade não equivale a FPS constante; heap não cobre toda a RAM do navegador.

Não há pendência funcional observada nos cenários aprovados. Recomenda-se validar a sensação de uso na VM real, prolongar memória com imagens grandes e substituir o snapshot por release estável com os mesmos fixes após repetir a regressão. Não é necessária outra arquitetura para obter os ganhos registrados.

## Colaboração privada — regressão direcionada em 03/12/2026

Baseline publicada 8fd5ffb versus build final pessoal e compartilhado. Chrome 158.0.8127.88, viewport 1280×900, DPR 1, CPU CDP 4×, 1.000 retângulos e traço nativo de cem movimentos; três execuções por tema/versão, sequenciais. Colaboração com segundo contexto independente, participante e cursor remoto ativos. Somente a página medida recebe CPU throttling; isso não simula exatamente a VM nem rasterização puramente por software. Nenhum novo filtro ou alteração do renderer/caret.

| Versão | Tema | Frame médio mediano (ms) | p95 mediano (ms) | Script (s) | Heap JS observado (MiB) | Saves finais |
|---|---|---:|---:|---:|---:|---:|
| stable-before-collaboration | light | 18.42 | 16.80 | 0.968 | 29.2 | 1 |
| stable-before-collaboration | dark | 18.46 | 16.80 | 1.350 | 23.1 | 1 |
| final-private | light | 17.63 | 16.80 | 0.985 | 29.4 | 1 |
| final-private | dark | 18.51 | 16.80 | 0.884 | 23.8 | 1 |
| final-collaboration | light | 18.45 | 16.80 | 0.965 | 12.7 | 1 |
| final-collaboration | dark | 18.57 | 16.80 | 0.900 | 20.5 | 1 |

Nos 18 ensaios, a persistência final foi conferida no Supabase comparando exatamente os 101 pontos do traço com a exportação nativa. O p95 permaneceu em 16,8 ms em todos os grupos; a diferença de cadência média entre compartilhado e pessoal foi pequena nesta carga. Isso demonstra ausência de regressão relevante neste ensaio, não aceleração universal ou garantia de 60 FPS. Heap é amostra sensível a GC, não teste de vazamento ou memória física; não inferir economia de RAM a partir da diferença.

Não foram repetidos nesta etapa os benchmarks do site oficial/3.000 elementos nem uma sessão prolongada específica de memória. A baseline histórica e suas limitações acima continuam válidas; métricas brutas e identificação do navegador em outputs/auth-collaboration/performance. Build medido difere do final de publicação apenas pelo aria-label do botão Compartilhar e ajuste CSS das linhas do diálogo móvel (sem alteração do caminho computacional do canvas).

Colaboração acrescenta apenas reconciliação de elementos alterados, lotes transitórios e refresh de autorização no caminho compartilhado; quadros pessoais não abrem canais. Regressões visuais de texto: 7.600 amostras locais, zero scroll interno e nenhum pageerror. Testes colaborativos em dois contextos também verificam texto durante RPC lenta, imagens, offline e revogação. Resultados finais de produção em PROGRESS.md.
