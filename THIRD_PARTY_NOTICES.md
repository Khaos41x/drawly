# Avisos de terceiros

Excalidraw Cloud incorpora o componente `@excalidraw/excalidraw` 0.18.1, projeto de código aberto sob licença MIT. Copyright (c) 2020 Excalidraw. O texto integral está em `LICENSE-EXCALIDRAW` e deve acompanhar distribuições.

Fontes do editor são redistribuídas como assets não modificados do próprio pacote. Avisos de copyright e licença extraídos dos metadados das fontes estão em `public/FONT-NOTICES.txt`, incluído no build. Dependências adicionais mantêm suas respectivas licenças em node_modules; não remover os avisos da distribuição gerada.

O projeto não é serviço oficial Excalidraw nem Excalidraw+. Não utiliza recursos privados do produto comercial.

brModelo é ferramenta externa de Carlos Henrique Cândido e colaboradores, disponibilizada sob GPL-3.0 em https://github.com/chcandido/brModelo. É usada para produzir/reabrir o DER editável e sua exportação, sem inclusão de suas classes no aplicativo web. Os scripts usam o JAR oficial mantido em work/ e não distribuem cópia modificada da ferramenta.

O posicionamento da caixa nativa de texto em @excalidraw/excalidraw 0.18.1 recebe um backport localizado do algoritmo getEditorPlacement do projeto original, sob a mesma licença MIT. Fonte, commit, limites e aplicação reproduzível: docs/editor-stability.md e scripts/patch-editor-text.mjs.

A integração do cursor em scripts/editor-caret.mjs adapta o viewport de texto à API 0.18.1 e antecipa o dimensionamento antes da inserção. Essa parte contém código específico do Excalidraw Cloud; não é apresentada como cópia integral do upstream. Texto, seleção, ferramentas e histórico permanecem implementados pelo editor oficial.
