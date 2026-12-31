# Avisos de terceiros

Drawly incorpora o componente `@excalidraw/excalidraw` 0.18.0-30a4c63, projeto de código aberto sob licença MIT. Copyright (c) 2020 Excalidraw. O laser do documento usa o mesmo rastro, ícone e cursor, com `@excalidraw/laser-pointer` (MIT). O texto integral está em `LICENSE-EXCALIDRAW` e é redistribuído no frontend em `public/LICENSE-EXCALIDRAW.txt`.

Fontes do editor são redistribuídas como assets não modificados do próprio pacote. Avisos de copyright e licença extraídos dos metadados das fontes estão em `public/FONT-NOTICES.txt`, incluído no build. Dependências adicionais mantêm suas respectivas licenças em node_modules; não remover os avisos da distribuição gerada.

O projeto não é serviço oficial Excalidraw nem Excalidraw+. Não utiliza recursos privados do produto comercial.

brModelo é ferramenta externa de Carlos Henrique Cândido e colaboradores, disponibilizada sob GPL-3.0 em https://github.com/chcandido/brModelo. É usada para produzir/reabrir o DER editável e sua exportação, sem inclusão de suas classes no aplicativo web. Os scripts usam o JAR oficial mantido em work/ e não distribuem cópia modificada da ferramenta.

Na versão anterior 0.18.1 foi aplicado um backport localizado de getEditorPlacement do projeto original, sob a mesma licença MIT. A geometria agora é fornecida pelo pacote oficial atualizado; os arquivos anteriores permanecem como histórico, sem aplicação no build atual. Fonte e commit: docs/editor-stability.md.

A versão atual preserva somente a reserva de largura antes de input/paste em scripts/editor-caret-reserve.mjs, aplicada por scripts/patch-editor-reserve.mjs com verificação da versão exata. Esse código específico do Excalidraw Cloud deriva da integração anterior; não é apresentado como cópia integral do upstream. Texto, seleção, ferramentas, renderização e histórico permanecem implementados pelo editor oficial. Avaliação do SDK e fontes primárias adicionais: PERFORMANCE.md.

A letra cursiva do MCP usa a fonte de traço único EMS Allure (`mcp/EMSAllure.svg`), sob SIL Open Font License 1.1. O MCP também usa `@dagrejs/dagre`, sob licença MIT, para posicionar diagramas.

O Drawly 2.0 usa, sem modificação, BlockNote (`@blocknote/*`, MPL-2.0; código em https://github.com/TypeCellOS/BlockNote), Mantine (MIT) e Yjs (MIT) no documento, `@dagrejs/dagre` (MIT) nos diagramas e o SDK oficial da Anthropic (`@anthropic-ai/sdk`, Apache-2.0) para quem usa a própria chave. O MCP também usa `web-push` (MPL-2.0; código em https://github.com/web-push-libs/web-push) para os avisos no celular.

A interface usa a fonte Inter (`public/fonts/inter.woff2`), sob SIL Open Font License 1.1; a licença está em `public/fonts/OFL-Inter.txt`.

Os logos de `src/lib/icons.json` e `src/lib/icons-mais.json` vêm do Simple Icons (CC0-1.0; versões 16 e 9) e os ícones simples do Lucide (ISC). Outras 35 marcas, quase todas brasileiras (`scripts/marcas-extras.json`), vêm do Wikimedia Commons (domínio público por serem só letras e formas simples), de https://github.com/Tgentil/Bancos-em-SVG, do Iconify e dos sites das próprias empresas, recortadas e reduzidas. As marcas pertencem aos seus donos; aparecem só para identificar o serviço desenhado.

Os rostos, as cenas e o personagem da IA (`public/identidade`) são desenhos próprios do Drawly.
