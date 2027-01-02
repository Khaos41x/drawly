# Identidade visual Drawly

Marca fornecida pelo usuário em 03/12/2026: ícone preto com lápis branco e traço azul; wordmark Drawly. O PNG original fica em `public/brand/drawly-icon-original.png`. `scripts/build-brand.mjs` traz o mesmo desenho em vetor e gera todos os ícones e as prévias de link, sem sobra transparente em volta. Letra: San Francisco nos aparelhos da Apple e Inter nos outros (`public/fonts`); a SF Pro não é redistribuída. A letra do quadro (Excalifont) é a segunda e última família: nomes de coluna e notas, o que alguém escreveria à mão.

A marca registrada é o traço azul feito à mão: embaixo do título, uma vez por tela.

Desenhos próprios (`public/identidade`, gerados por `scripts/exportar-identidade.mjs`): 30 rostos, 18 cenas e a IA. Grade de 200 por 200, um traço só de 5,4, preto entre 13% e 26% da área e azul `#2b6cff` até 3%, sempre como um ponto. Fundo `#efeff1`; no quadro o rosto usa traço grosso e disco pastel, para se ver gente mesmo com 20% de zoom. O rosto é igual no claro e no escuro; a cena tem versão escura. Cada pessoa tem um rosto (`src/Avatar.tsx`), sorteado pela conta até ela escolher outro; onde precisa saber de quem é o cursor, o contorno leva a cor dele. A IA se chama Otto, qualquer que seja o serviço por trás: um disco com monóculo e gravata-borboleta azuis, sem cabelo nem pele, para nunca parecer gente. Os olhos e a boca mostram o estado: parado, pensando, desenhando, pronto, erro. Uma cena por tela, só em tela vazia, espera ou convite. As mesmas regras estão no MCP (`guia` identidade) e nas instruções da IA do site.

Quadro: os modos (Documento, Lado a lado, Quadro) ficam à esquerda, junto do Voltar; as ferramentas de desenho, sozinhas no centro; pessoas, comentários, Compartilhar e IA, à direita. O que se usa pouco fica no Mais e no botão de inserir. Lado a lado não tem moldura: mesmo fundo e uma linha quase invisível.

Índice do documento (`src/DocumentOutline.tsx`): sempre barras na borda direita, no meio da altura, uma por título; nunca texto fixo na página. Os nomes só existem enquanto a lista está aberta (mouse em cima, toque, ou Enter nas barras) e somem de uma vez, sem esmaecer. Mede o espaço do documento, nunca a janela, porque o Otto e o quadro dividem a tela: abaixo de 780px as barras encostariam no texto ou nas conversas, então somem. Onde se está lendo: barra em preto, nome em azul.

Comentário no documento: o balão da barra comenta o trecho selecionado, ao lado dele; sem seleção, abre o painel com o campo da página toda. Nunca leva ao quadro. A marca acompanha as letras (posições do Yjs em `src/lib/textAnchor.ts`), e o cartão aberto usa a margem vazia sem sair da página.

Mão do Otto (`src/lib/stage.ts`, ordem em `src/lib/swarm.ts`): ele desenha como gente, uma peça por vez. O contorno sai da ponta do cursor, as letras entram uma a uma, o ícone pousa, a seta cresce de uma caixa até a outra e só depois de as duas existirem. A tinta é o próprio desenho do editor, então nada pula quando vira peça de verdade. O braço anda em curva, acelera e freia. Título primeiro, depois as áreas, depois as peças. No modo Fast são até seis cursores, cada um com a sua cor, que saem do Otto e voltam para ele. Tempo máximo perto de 15 s sozinho e 6 s em enxame. Movimento reduzido, aba escondida ou "Parar": tudo entra de uma vez. Um Ctrl+Z desfaz o trabalho inteiro.

Padrão dos desenhos (`mcp/diagrama.mjs`, arranjo em `mcp/arrumado.mjs`, palavras em `mcp/guia.mjs` e `mcp/otto.mjs`). Medido nos quadros "Identidade visual" e "Landing e Início". Quatro ideias: um manda, cada forma diz uma coisa, o vazio trabalha, à mão mas não torto.

- Um manda: uma peça em destaque, letra 40 contra 24 das outras, azul `#2b6cff` sobre `#dfe8ff`. O azul só volta no risco do título e na setinha das notas.
- Forma: caixa é etapa, cilindro guarda, casas em linha são fila, losango decide, rosto é gente, frase solta é exemplo, tracejado é "às vezes". Sem hachura, sem fundo cinza, sem ícone genérico; só logo de tecnologia real.
- Título 72, apoio 26 em `#6e6e73` ao lado (embaixo se não couber), risco só sob a última palavra.
- Nota em preto 20, até 12 palavras, com seta azul fina.
- De 5 a 9 peças, no máximo uma ou duas áreas. Passou de 16, tudo encolhe junto.
- Arranjo: peças perto do que se relacionam, em degraus, setas curtas que não cruzam peça. Ideias e resumos usam `direcao: "volta"`, com fios sem ponta.
- Rostos no quadro: fundo pastel `#ffeab0`, `#dcebff`, `#ddf1d8` ou `#ffdfd6`.

Laser do documento (`src/DocumentLaser.tsx`): o mesmo do quadro em cor, rastro, duração, ícone e cursor. Quem está junto vê na cor da pessoa. Ligado, a página não reage ao clique; Esc desliga.

Página do link (`/v/código`, `src/PublicPage.tsx`): quem mostrou, título com o traço, texto e desenho no mesmo papel, "Feito com Drawly" embaixo. Sem barra de ferramentas e sem pedir conta.

Paleta (15/12/2026): somente branco, preto e cinzas neutros, definida nos tokens de `src/styles.css`. O único azul é o traço da própria marca, com foco e seleção. Notas de Kanban podem ser amarelas, azuis, rosas ou verdes (`src/kanban.css`). Vermelho aparece só em erro e exclusão. Os tons violeta padrão do Excalidraw são trocados pelos mesmos neutros; as cores dos desenhos e dos cursores dos participantes não mudam, pois identificam conteúdo e pessoas.

Dashboard: barra lateral com pastas compartilhadas e pessoais, prévia real de cada quadro, um único botão principal por tela. Bordas discretas, respiro, sem gradiente, brilho ou efeito pesado. Animação apenas em transições curtas de CSS, desligadas com `prefers-reduced-motion`.

Tema claro/escuro: botão no dashboard e dentro do quadro, ao lado de Compartilhar. É preferência de cada pessoa, não do quadro.

Editor mantém a implementação oficial, os controles e a tela cheia. Voltar e renomear ficam no menu do quadro. Não reintroduzir cabeçalhos no editor.

Acessibilidade: foco visível, nomes acessíveis, contraste, modais com foco protegido, navegação móvel sem overflow. Atribuições e licença do Excalidraw permanecem; formato .excalidraw e identificadores internos de compatibilidade não são marcas de produto.

Calculadora e timer: botões no canto superior direito do quadro, um painel por vez, sem bloquear o desenho. No celular o painel vira uma folha embaixo. Com o timer rodando, o botão mostra anel e tempo; em janelas estreitas, só o anel. O som do aviso é sintetizado em `src/lib/chime.ts`, sem arquivo de áudio.

Amigos: uma coluna de leitura, sem cartões nem medalhas. A barra fina compara com quem está na frente; avatar preenchido quer dizer "estudando agora". No timer em grupo, os botões valem para todos e a chave vale só para a pessoa.

Peças comuns: `ActionMenu` (reticências e botão direito abrem o mesmo menu), `Select` no lugar do seletor do navegador, `Dialog` para toda janela. Botão principal é uma cápsula preta. Barra de rolagem é uma pílula fina, igual em todo lugar. Excluir cartão não pergunta: acontece e oferece Desfazer. Movimento só com `--ease-out`, até 250 ms, e nunca em ação repetida pelo teclado.

Tabela, esquema elétrico, desenho técnico e planta (`mcp/tabela.mjs`, `circuito.mjs`, `tecnico.mjs`, `planta.mjs`) abrem com o mesmo cabeçalho (`mcp/folha.mjs`): título à mão, risco azul na última palavra, meia frase em cinza. Preto é o desenho, cinza é a medida e o apoio, azul é uma coisa só: a coluna recomendada, a peça principal, a chamada. Símbolo técnico e cota saem retos; o resto, à mão.

Imagem copiada é a exceção: mantém as cores dela nos dois temas. Cor terminada em `fe` não é invertida no escuro.
