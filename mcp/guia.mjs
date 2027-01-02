/** O que um bom desenhista sabe, dividido por assunto. Os exemplos são chamadas prontas: teste-novidades.mjs roda todas. */
export const GUIAS = {
  identidade: {
    para: "a cara do Drawly: cores, traço, marcas, rostos, cenas e a IA. Leia no primeiro desenho da conversa",
    texto: `Todo quadro do Drawly parece feito pela mesma mão. Se o quadro já tem um estilo da pessoa, siga o dela; esta é a cara para o que nasce do zero.

QUATRO IDEIAS MANDAM NO RESTO
- Um manda. Uma coisa grande por desenho, o resto acompanha: a letra principal tem 1,6 vez a das outras, e a caixa dela também é maior.
- Cada forma diz uma coisa. Caixa é etapa, elipse ou rosto é gente, losango decide, cilindro guarda, casas em linha são fila, tracejado acontece às vezes. Se a forma já disse, não repita com ícone, cor ou hachura.
- O vazio trabalha. Se dá para tirar, tire. O que sobra fica mais alto.
- À mão, não torto. Peças em degraus, tamanhos diferentes, setas em curva leve; nada em fileira e nada sobreposto.

CORES
- Preto #1e1e1e em quase tudo. Cinza #6e6e73 no texto de apoio. Fundo das caixas: nenhum.
- Azul #2b6cff é um fio, não um tema: a caixa principal (com fundo #dfe8ff), o risco do título e a setinha das notas. Apareceu em outro lugar? Tire.
- Vermelho #e03131 só para erro ou perigo. Hachura, cinza de enfeite, degradê, sombra, brilho e uma cor por grupo não fazem parte.
- Escreva as cores do tema claro. O quadro se adapta sozinho ao escuro. Só cor copiada de uma imagem leva fe no fim (#d94f2bfe): essa não muda.

TRAÇO E LETRA
- espessura 2, rugosidade 1, letra mao. Cantos arredondados. Sem sombra.
- Título em 72, de 2 a 5 palavras. Ao lado, na mesma linha de base, meia frase em 26 cinza. O risco azul (tipo marca, sublinhado, espessura 6) vai só embaixo da última palavra.
- Nome de peça em 24, a principal em 40, nota em 20, nome de seta em 18. Ar dentro da caixa: 40 de cada lado, 28 em cima e embaixo.

NOTAS
- Comentário é texto solto em preto, 20, até 12 palavras, a uns 60 de distância do que comenta, com uma seta azul fina (espessura 2, curva 0.16) até lá. Uma ou duas por desenho.

MARCAS (tipo marca, no máximo duas por quadro)
- sublinhado: título. circulo: o número ou a palavra que decide. seta: "olhe aqui". visto: feito, escolhido.

DESENHOS (tipo icone; ache com buscar_icones)
- rosto-*: uma pessoa. 110 a 120 de largura, nome embaixo em 24. A mesma pessoa tem sempre o mesmo rosto. Não use para retratar alguém real nem escolha pelo nome da pessoa.
- arte-*: um momento da história. Uma por quadro, 240 a 320, perto do título ou num canto vazio. Não é enfeite: se não ajuda a contar, tire.
- ia-*: a IA, um agente ou uma automação. É o Otto: um disco com monóculo e gravata-borboleta. O estado muda a gravata e os olhos: parada, pensando, desenhando, pronta, erro.
- Logo de marca só de tecnologia real, dentro da caixa, antes do nome. Ícone genérico (servidor, escudo, engrenagem, sino) em cada caixa é o que mais deixa um desenho com cara de feito por máquina.

O MESMO JEITO NO RESTO
- Diagrama: a ferramenta já aplica tudo isto. Você escolhe as peças, o destaque e as notas.
- Kanban: cartão sem cor, a não ser que a cor queira dizer algo.
- Documento: frases curtas, um título que conclui, um aviso no máximo.
- Texto na tela: português simples, sem ponto de exclamação e sem emoji.

CONFERIR: olhe a imagem com os olhos quase fechados. O que salta primeiro é o que importa? Tem ar em volta? Dá para tirar alguma peça sem perder a ideia?`,
    exemplo: ["desenhar", {
      adicionar: [
        { tipo: "texto", x: 0, y: 0, texto: "O pedido chega sozinho", tamanho_fonte: 72 },
        { tipo: "marca", marca: "sublinhado", x: 590, y: 82, largura: 240, altura: 48, espessura: 6 },
        { tipo: "texto", x: 890, y: 44, texto: "ninguém copia nada à mão", tamanho_fonte: 26, cor: "#6e6e73" },
        { tipo: "icone", ref: "cliente", icone: "rosto-rosa", x: 20, y: 220, tamanho: 116 },
        { tipo: "texto", x: 38, y: 346, texto: "Cliente", tamanho_fonte: 24 },
        { tipo: "icone", ref: "ia", icone: "ia-desenhando", x: 330, y: 300, tamanho: 116 },
        { tipo: "texto", x: 362, y: 426, texto: "Otto", tamanho_fonte: 24 },
        { tipo: "retangulo", ref: "loja", x: 660, y: 210, largura: 380, altura: 142, texto: "Pedidos da loja", tamanho_fonte: 40, arredondado: true, cor: "#2b6cff", fundo: "#dfe8ff", preenchimento: "solido", espessura: 3 },
        { tipo: "seta", de: "cliente", para: "ia", curva: 0.14, texto: "escreve", tamanho_fonte: 18 },
        { tipo: "seta", de: "ia", para: "loja", curva: -0.14 },
        { tipo: "texto", ref: "nota", x: 830, y: 440, texto: "o urgente vai\npara o topo", tamanho_fonte: 20 },
        { tipo: "seta", de: "nota", para: "loja", curva: 0.16, cor: "#2b6cff", espessura: 2 },
      ],
    }],
  },
  composicao: {
    para: "quadro feito com desenhar, quando diagrama não serve: linha do tempo, explicação ilustrada",
    texto: `O dono do Drawly não gosta de desenho simétrico e perfeito demais: fileiras de caixas iguais, colunas espelhadas, uma cor por coluna, tudo ligado por setas retas. Desenhe como alguém pensando num quadro.

ANTES DE DESENHAR, decida três coisas: qual é a ideia principal (vai grande), o que só comenta (vai solto e pequeno) e o que tem relação de verdade (só isso ganha seta).

REGRAS
- Um elemento domina. Letras em três tamanhos bem diferentes: 72, 28 a 40, 20. Nunca menos de 18.
- Caixa só para coisa ou etapa. Explicação, dúvida e comentário são texto solto perto do que comentam. Pelo menos um terço dos textos fica fora de caixa.
- Caixas com tamanhos diferentes, conforme a importância.
- Junte o que é do mesmo assunto (20 a 40 entre eles) e deixe 100 a 200 entre assuntos. Os vazios são desiguais.
- Seta com curva de 0.1 a 0.35, ora positiva, ora negativa.
- Quase tudo em #1e1e1e, com #2b6cff em um ou dois lugares que signifiquem algo.
- Poucas peças, de 5 a 10. Se dá para tirar, tire.
- Comentário é texto solto com uma seta azul fina até o que ele comenta.
- tipo marca para sublinhar a última palavra do título ou circular o principal. Pessoa, IA e cenas: guia identidade.
- Irregular não é bagunçado: nada sobreposto sem querer. Não trema posições ao acaso.

ESTRUTURA PELA IDEIA
- Processo: serpenteia; a etapa difícil é maior e tem nota ao lado.
- Comparação: lados desiguais; o escolhido maior, o outro menor com o motivo.
- Conceito: centro grande e notas em volta, a distâncias diferentes.
- Linha do tempo: um traço longo; trechos cheios e trechos vazios, como na vida.
- Tabela: ferramenta tabela.
- Resumo de aula: título grande, três ou quatro ideias, um desenho pequeno para a mais difícil.

COORDENADAS: x cresce para a direita, y para baixo; x,y é o canto superior esquerdo. Letra de tamanho T ocupa T/2 de largura por caractere e T*1.25 por linha. Reserve esse espaço antes de pôr algo ao lado.

CONFERIR: leia os avisos e olhe a imagem. Algo sobreposto, cortado ou pequeno? Corrija com editar e olhe de novo.`,
    exemplo: ["desenhar", {
      adicionar: [
        { tipo: "texto", x: 0, y: 0, texto: "Vender pelo\nWhatsApp?", tamanho_fonte: 72 },
        { tipo: "marca", marca: "sublinhado", x: 4, y: 176, largura: 290, altura: 54, espessura: 6 },
        { tipo: "retangulo", ref: "sim", x: 60, y: 280, largura: 330, altura: 130, texto: "Todo cliente já usa", tamanho_fonte: 28, arredondado: true },
        { tipo: "texto", x: 84, y: 428, texto: "ninguém baixa app\npara comprar camiseta", tamanho_fonte: 18, cor: "#6e6e73" },
        { tipo: "elipse", ref: "mas", x: 580, y: 210, largura: 190, altura: 90, texto: "vira bagunça" },
        { tipo: "seta", de: "sim", para: "mas", curva: -0.22, texto: "mas" },
        { tipo: "texto", x: 580, y: 370, texto: "testar 2 semanas\ncom 10 clientes", tamanho_fonte: 26, cor: "#2b6cff" },
        { tipo: "seta", de: "mas", pontos: [[634, 308], [640, 362]], curva: 0.15 },
      ],
    }],
  },
  diagrama: {
    para: "arquitetura, fluxo de sistema, organograma, mapa de projeto, brainstorm, mapa de ideias, resumo, comparação",
    texto: `Use a ferramenta diagrama: ela calcula posição, tamanhos e setas. Não calcule coordenadas à mão.
- Comece pela frase que o desenho prova. Ela vira o subtitulo. O que não ajuda a contá-la fica de fora.
- De 5 a 9 nós. Projeto de código pode ir a 14. Precisa de mais? Um diagrama geral e outro só do pedaço que importa.
- Leia o projeto antes. Só entra o que existe nele.
- destaque em um nó só: ele sai azul e bem maior.
- tipo diz a forma: banco (tudo que guarda), fila, decisao, pessoa. Com a forma certa, o nome fica curto: "Pedidos", não "Banco de pedidos".
- icone é logo de tecnologia real: redis, kafka, postgresql. Ícone genérico não entra.
- grupo cerca nós do mesmo lugar. Um basta; muitas vezes, nenhum.
- texto na ligação só quando a seta sozinha não explica, em uma ou duas palavras. Tracejada para o que é eventual.
- notas: uma ou duas, até 12 palavras, para o que surpreende: um limite, um motivo, um risco.
- Ideias, brainstorm, resumo, comparação: direcao "volta", a principal com destaque no meio, as outras em volta e os exemplos como nós tipo texto.
- id curto e estável; repetir o mesmo nome atualiza sem desfazer o que a pessoa moveu.`,
    exemplo: ["diagrama", {
      nome: "loja",
      titulo: "Como o pedido anda",
      subtitulo: "a loja vende mesmo com o pagamento fora do ar",
      nos: [{ id: "cliente", texto: "Cliente", tipo: "pessoa" }, { id: "site", texto: "Site" }, { id: "api", texto: "API da loja", destaque: true, grupo: "Servidor" }, { id: "banco", texto: "Pedidos", tipo: "banco", icone: "postgresql", grupo: "Servidor" }, { id: "pagamento", texto: "Pagamento", tipo: "externo", icone: "stripe" }],
      ligacoes: [{ de: "cliente", para: "site" }, { de: "site", para: "api", texto: "pedido" }, { de: "api", para: "banco" }, { de: "api", para: "pagamento", texto: "cobra" }],
      notas: [{ texto: "se cair, o pedido espera na fila", perto_de: "pagamento" }],
    }],
  },
  copiar: {
    para: "copiar uma imagem para o quadro: print, diagrama, tabela, planta, esquema, desenho, logo ou foto",
    texto: `Copiar não é colar: cada parte vira peça que a pessoa pode mexer. O que decide a ferramenta é o que há na imagem.
1. Olhe com calma e diga para você mesmo: o que é isto, quais são as partes, que textos existem, o que está ligado a quê, quais cores importam.
2. Escolha:
- Diagrama, fluxo, arquitetura, organograma: diagrama, com as mesmas peças, nomes e ligações. A disposição exata importa? transcrever.
- Tabela, planilha, comparativo: tabela, com todas as linhas e colunas.
- Esquema elétrico ou eletrônico: circuito, peça por peça e fio por fio.
- Planta baixa: planta. Peça mecânica, corte, fachada, detalhe cotado: desenho_tecnico, com as medidas que estão escritas.
- Tela de app ou site: wireframe; se for para ficar igual, desenhar com as cores da tela.
- Papel, lousa, caderno: transcrever.
- Foto, pintura, ilustração, logo, mapa: pintar, e por cima os textos que dão para ler.
- Mistura (slide com foto e texto): cada parte com a ferramenta dela, nas mesmas posições.
3. Conte as partes da imagem e as do desenho. Faltou uma caixa, uma linha, uma medida, um fio? Complete. Sobrou? Tire.
4. Compare as duas imagens lado a lado: textos iguais letra por letra, mesma ordem, mesmas proporções.
Ilegível fica de fora, e você conta na resposta. Nunca invente para completar.
Cores de uma imagem copiada com desenhar: escreva com fe no fim (#d94f2bfe) e elas ficam iguais no tema claro e no escuro.`,
    exemplo: ["pintar", { imagem: "FOTO", pecas: 500, foco: [{ x: 0.3, y: 0.2, largura: 0.35, altura: 0.5 }] }],
  },
  tabela: {
    para: "comparação, preços, especificação, horários, qualquer coisa com linhas e colunas",
    texto: `Use tabela. Ela mede o texto, alinha os números e desenha as linhas.
- Comece pela conclusão: ela é o subtitulo ("o Redis ganha em velocidade, e só nisso").
- De 3 a 6 colunas. A primeira é o nome da linha. Mais que isso, corte a que não muda a decisão.
- Célula curta, de 1 a 5 palavras, com a unidade. Frase longa vai para o documento.
- sim e não viram sinais. Coluna de número só tem número, para dar para comparar.
- destaque na coluna recomendada, se houver uma. Uma só.
- Ordene as linhas pelo que mais pesa na decisão. Números estimados: diga em nota.`,
    exemplo: ["tabela", {
      titulo: "Onde guardar os pedidos",
      subtitulo: "o PostgreSQL resolve tudo que a loja precisa hoje",
      colunas: ["Critério", "PostgreSQL", "MongoDB", "Redis"],
      linhas: [["Guarda para sempre", "sim", "sim", "não"], ["Busca por vários campos", "sim", "sim", "não"], ["Leitura comum", "2 ms", "3 ms", "0,2 ms"], ["Custo por mês", "R$ 90", "R$ 140", "R$ 60"]],
      destaque: "PostgreSQL",
      nota: "tempos estimados, servidor pequeno",
    }],
  },
  design_system: {
    para: "cores, tipografia, botões, campos, espaços e regras de uma marca ou app",
    texto: `Use design_system. Ela põe cada parte no lugar, escolhe a cor de letra que se lê e dá destaque à cor da marca.
- Mande tudo numa chamada: cores com nome e hex, tipografia do maior para o menor, botões com o tipo, campos com o estado.
- principal em uma cor só. Erro, sucesso e aviso têm o nome do que dizem.
- Botões: primário, secundário, perigo, desativado. Campos: normal, foco, erro com a frase de ajuda.
- Refazer um que já existe: apagar recebe os ids dele, e o novo traz tudo que o antigo tinha.
- Feche com 2 a 4 regras que alguém consiga seguir: "um botão primário por tela".`,
    exemplo: ["design_system", {
      titulo: "Design system da Loja",
      subtitulo: "uma cor manda, o resto apoia",
      cores: [{ nome: "Marca", hex: "#2b6cff", principal: true }, { nome: "Tinta", hex: "#1e1e1e" }, { nome: "Erro", hex: "#d92d20" }, { nome: "Sucesso", hex: "#2f9e44" }, { nome: "Fundo", hex: "#f5f5f7" }],
      tipografia: [{ nome: "Título", tamanho: 40, negrito: true }, { nome: "Subtítulo", tamanho: 24 }, { nome: "Texto", tamanho: 16 }, { nome: "Legenda", tamanho: 12 }],
      botoes: [{ texto: "Comprar", tipo: "primario", nome: "Primário" }, { texto: "Cancelar", tipo: "secundario", nome: "Secundário" }, { texto: "Excluir", tipo: "perigo", nome: "Perigo" }],
      campos: [{ texto: "Seu e-mail" }, { texto: "ana@loja", estado: "erro", ajuda: "Falta o final, como .com" }],
      espacos: [4, 8, 16, 24, 32],
      cantos: [8, 12],
      cartoes: [{ titulo: "Camiseta gato", texto: "R$ 79", botao: "Comprar" }],
      regras: ["Um botão primário por tela", "Erro sempre diz como corrigir"],
    }],
  },
  circuito: {
    para: "esquema elétrico e eletrônico, comando de motor, lógica digital, ligação de Arduino e sensores",
    texto: `Use circuito. Você escolhe as peças, a posição na grade e os pinos que se ligam; os fios se desenham sozinhos.
LEITURA: a energia entra à esquerda ou em cima, a saída fica à direita, o terra embaixo. Siga isso e qualquer técnico lê.
- Peça deitada (giro 0): a à esquerda, b à direita. Em pé (giro 90): a em cima, b embaixo.
- a é o positivo na bateria, na fonte_cc e no capacitor_polarizado, e o anodo no diodo, no zener e no led.
- Deixe uma coluna entre peças deitadas vizinhas e uma linha entre as de pé; não ponha duas no mesmo lugar.
- terra e alimentacao: uma de cada por ponto que precisa, em vez de um fio dando a volta no desenho.
- ci para placa, microcontrolador, regulador, 555, módulo: só os pinos usados, entradas à esquerda, saídas à direita, VCC em cima, GND embaixo.
- valor sempre com unidade: 330 Ω, 100 nF, 9 V. Confira a conta antes: LED pede resistor, bobina pede diodo, entrada de botão pede resistor de pull-up ou pull-down.
- Todo caminho fecha: da fonte, pela carga, de volta à fonte ou ao terra. Pino sem fio volta em avisos.
- destaque em uma peça, a que o esquema explica.
Rede elétrica (127 ou 220 V): desenhe o pedido, inclua a proteção e diga na resposta que um profissional confere antes de ligar.`,
    exemplo: ["circuito", {
      titulo: "LED com botão",
      subtitulo: "aperta, fecha o caminho e acende",
      pecas: [{ id: "B1", tipo: "bateria", coluna: 0, linha: 1, giro: 90, valor: "9 V" }, { id: "S1", tipo: "botao", coluna: 1, linha: 0 }, { id: "R1", tipo: "resistor", coluna: 2, linha: 0, valor: "330 Ω" }, { id: "D1", tipo: "led", coluna: 3, linha: 1, giro: 90, valor: "vermelho", destaque: true }],
      fios: [{ de: "B1.a", para: "S1.a" }, { de: "S1.b", para: "R1.a" }, { de: "R1.b", para: "D1.a" }, { de: "D1.b", para: "B1.b" }],
    }],
  },
  tecnico: {
    para: "peça mecânica, corte, fachada, estrutura, detalhe construtivo, tudo que leva cota",
    texto: `Use desenho_tecnico, com medidas reais. Planta com móveis é planta.
- Decida as vistas: a frontal mostra a forma principal; superior embaixo dela (mesma coluna), lateral à direita (mesma linha). Só as que acrescentam algo.
- Cada vista tem as próprias coordenadas, começando em 0,0. As medidas precisam bater entre as vistas: a largura da frontal é a da superior.
- traco visivel no contorno, oculta no que está atrás, eixo nos centros, corte onde a faca passa, fina no resto.
- Corte: hachura em todo material cortado, vazio nos furos e vãos.
- Cotas: cada medida uma vez só. As totais e as que alguém precisa para fazer a peça: posição e tamanho de furo, espessura, raio. Diâmetro e raio com em e raio.
- chamadas para material e acabamento: "chapa 3 mm", "concreto fck 25". De uma a quatro.
- Medida que ninguém deu é suposição sua: diga em notas.
- Estrutura, gás e elétrica de verdade: diga na resposta que um profissional habilitado confere.`,
    exemplo: ["desenho_tecnico", {
      titulo: "Suporte de parede",
      subtitulo: "duas buchas de 8 seguram 12 kg",
      unidade: "mm",
      vistas: [
        { nome: "Vista frontal", coluna: 0, linha: 0, formas: [{ tipo: "retangulo", x: 0, y: 0, largura: 120, altura: 80, raio: 8 }, { tipo: "circulo", x: 25, y: 25, raio: 4 }, { tipo: "circulo", x: 95, y: 25, raio: 4 }, { tipo: "linha", pontos: [[0, 68], [120, 68]], traco: "oculta" }], cotas: [{ de: [0, 0], para: [120, 0] }, { de: [25, 25], para: [95, 25], lado: "cima" }, { de: [120, 0], para: [120, 80] }, { em: [95, 25], raio: 4, texto: "2x Ø 8" }] },
        { nome: "Corte lateral", coluna: 1, linha: 0, formas: [{ tipo: "poligono", pontos: [[0, 0], [6, 0], [6, 68], [90, 68], [90, 80], [0, 80]], hachura: true }], cotas: [{ de: [0, 80], para: [90, 80], lado: "baixo" }, { de: [0, 0], para: [6, 0], lado: "cima" }], chamadas: [{ texto: "aço 1020", em: [50, 74] }] },
      ],
    }],
  },
  pintura: {
    para: "copiar uma foto, um ambiente, um retrato, uma paisagem ou uma ilustração",
    texto: `Use pintar; não trace à mão. Num pedido do site a imagem é a que a pessoa mandou; fora dele, informe o caminho completo.
1. Olhe a foto. O que faz alguém reconhecê-la? Rosto, objeto principal, letreiro. Isso vai em foco, com peso 8 a 15. Parede, céu e chão lisos vão com peso 0.3.
2. pintar com simular=true e pecas 2000. As cores saem iguais às da foto nos dois temas. Claridade só se a pessoa pedir mais clara.
3. Ponha em foco também as partes escuras ou finas que contam a história: cadeira, teclado, contorno de tela.
4. Compare com a foto. Algo virou mancha? Mais foco ali e pecas 2500. Logo ou ilustração chapada? 150 a 500 bastam.
5. Grave e guarde a "area" devolvida: ela diz onde cada parte da foto ficou. Um ponto (fx, fy) da foto está em x + fx*largura, y + fy*altura.
6. Por cima, com desenhar: textos ilegíveis, contornos finos do que importa (olhos, borda da mesa) e tipo "luz" para lâmpada, janela e fita de LED.
Para poder mexer em cada objeto depois, pinte um de cada vez, com recorte e nome; no site eles aparecem em Camadas da foto. Fundo primeiro, objetos da frente por último.
Estilos: aquarela = pecas 300 a 500; pôster = 80 a 150; realista = 2000 a 2500.
Não invente o que a foto não mostra.`,
    exemplo: ["pintar", { imagem: "FOTO", pecas: 700, foco: [{ x: 0.3, y: 0.2, largura: 0.35, altura: 0.5, peso: 10 }] }],
  },
  ilustracao: {
    para: "desenhar à mão um objeto, um cenário ou um esquema sem foto",
    texto: `Um desenho simples e reconhecível ganha de um detalhado e torto.
- Comece pela silhueta: 6 a 15 pontos numa linha fechada (o último ponto igual ao primeiro). Depois dois ou três detalhes que identificam a coisa. Pare aí.
- Do fundo para a frente: o que é desenhado depois cobre o anterior.
- Uma luz só. Sombra é a mesma cor mais escura, do lado oposto da luz, sempre do mesmo lado.
- Linha de fora espessura 3, detalhes 1.5. rugosidade 1 para mão livre, 0 para objeto técnico.
- arredondado: true faz a linha passar em curva pelos pontos: alça, fumaça, folha, cabelo. Sem ele, os cantos são retos.
- Forma fechada com curva pede uns 12 pontos. Prefira elipse e retangulo quando a forma é essa.
- Profundidade: longe é menor, mais alto no quadro e mais claro.
- Perspectiva de um ponto: escolha o ponto de fuga e leve até ele toda linha que entra na cena.
- Hachura de arquiteto: preenchimento "hachura" com a cor do traço.
- Junte as peças de cada objeto com o mesmo grupo, para a pessoa mover inteiro.`,
    exemplo: ["desenhar", {
      adicionar: [
        { tipo: "elipse", grupo: "xicara", x: -20, y: 128, largura: 220, altura: 34, fundo: "#e9ecef", preenchimento: "solido" },
        { tipo: "linha", grupo: "xicara", pontos: [[20, 40], [23, 72], [31, 102], [44, 126], [64, 142], [116, 142], [136, 126], [149, 102], [157, 72], [160, 40], [20, 40]], fundo: "#ffffff", preenchimento: "solido", espessura: 3 },
        { tipo: "elipse", grupo: "xicara", x: 20, y: 26, largura: 140, altura: 30, fundo: "#8d5a35", preenchimento: "solido", espessura: 3 },
        { tipo: "linha", grupo: "xicara", pontos: [[157, 60], [188, 56], [200, 78], [182, 104], [147, 108]], arredondado: true, espessura: 3 },
        { tipo: "linha", grupo: "xicara", pontos: [[72, 8], [64, -12], [76, -30], [68, -50]], arredondado: true, cor: "#adb5bd" },
        { tipo: "linha", grupo: "xicara", pontos: [[106, 6], [98, -16], [110, -36]], arredondado: true, cor: "#adb5bd" },
      ],
    }],
  },
  letras: {
    para: "título bonito, convite, frase de destaque, cartaz",
    texto: `- cursiva escreve com traço de caneta: título, assinatura, frase de até 5 palavras. Tamanho 80 a 160. Não é texto editável.
- Uma cursiva por quadro. O resto em letra normal, bem menor, para dar contraste.
- Texto longo fica em tipo texto, tamanho 18 a 22, com no máximo 45 letras por linha.
- Fontes de desenhar: mao (conversa), titulo (cartaz), codigo (comandos), normal (texto sério). Use no máximo duas.`,
    exemplo: ["desenhar", {
      adicionar: [
        { tipo: "cursiva", x: 0, y: 0, texto: "Feira de sábado", tamanho_fonte: 120 },
        { tipo: "texto", x: 40, y: 210, texto: "das 8 às 13, na praça da igreja\nleve sacola", tamanho_fonte: 22, cor: "#495057" },
      ],
    }],
  },
  planta: {
    para: "planta baixa, layout de sala, quarto, escritório ou loja",
    texto: `Use planta, sempre em metros. Ela recusa móvel que não cabe, porta que não abre e passagem com menos de 50 cm.
- Pergunte ou estime as medidas do cômodo; sala comum 4 x 5, quarto 3 x 3.5, banheiro 1.5 x 2.4.
- Prefira encostado a x e y. Sofá e cama encostam; mesa de centro fica solta com x e y.
- Deixe 80 cm onde as pessoas passam e 60 cm atrás de cadeira.
- Porta perto do canto; janela na parede oposta ou ao lado.
- Voltou com problemas? Corrija só o que foi citado e chame de novo.`,
    exemplo: ["planta", {
      titulo: "Quarto",
      comodos: [{ nome: "Quarto", largura: 3.6, profundidade: 3.4 }],
      portas: [{ parede: "baixo", posicao: 0.2 }],
      janelas: [{ parede: "cima", posicao: 1.1, largura: 1.4 }],
      moveis: [{ tipo: "cama_casal", encostado: "direita" }, { tipo: "armario", nome: "Guarda-roupa", encostado: "esquerda", posicao: 0.1, largura: 1.5 }],
    }],
  },
  telas: {
    para: "wireframe de aplicativo ou site",
    texto: `Use wireframe: você descreve os blocos de cima para baixo e ela desenha.
- Um objetivo e um botão principal por tela. Os outros são secundario.
- Textos reais do produto, nunca "Lorem ipsum" nem "Título aqui".
- Celular: 4 a 8 blocos. Mais do que isso é outra tela.
- fluxo diz qual botão leva a qual tela.
- Mostre também o que quase sempre esquecem: a lista vazia e o erro.`,
    exemplo: ["wireframe", {
      telas: [
        { nome: "Carrinho", aparelho: "celular", blocos: [{ tipo: "titulo", texto: "Seu carrinho" }, { tipo: "lista", itens: ["Camiseta Gato\nR$ 79"], com_imagem: true }, { tipo: "botao", texto: "Pagar R$ 79" }] },
        { nome: "Pronto", aparelho: "celular", blocos: [{ tipo: "titulo", texto: "Pedido feito" }, { tipo: "texto", texto: "Chega até sexta." }] },
      ],
      fluxo: [{ de: "Carrinho", para: "Pronto", botao: "Pagar R$ 79" }],
    }],
  },
  arrumar: {
    para: "quadro bagunçado, brainstorm cheio de notas",
    texto: `1. ler_quadro e ver_quadro.
2. Junte pelo sentido, não pela cor nem pela posição. De 3 a 6 grupos. O título é uma conclusão curta ("Frete assusta"), não uma categoria ("Problemas").
3. arrumar com simular=true. importancia 3 em um grupo só.
4. Sobrou em "Sem grupo"? Leia de novo: talvez falte um grupo, talvez deva mesmo ficar solto.
As notas continuam sendo as da pessoa: nunca reescreva nem apague.`,
  },
  papel: {
    para: "foto de caderno, lousa ou guardanapo, e diagrama que precisa manter a mesma disposição",
    texto: `Use transcrever. Olhe a foto e, para cada texto, dê a posição do canto superior esquerdo e o tamanho em frações da foto, de 0 a 1.
- Mesmas palavras e mesma disposição. Não corrija, não complete.
- O que não dá para ler, pergunte (ou deixe de fora e diga).
- Seta no papel vira ligação. O que estava circulado vira elipse.`,
    exemplo: ["transcrever", {
      proporcao: 1.4,
      blocos: [{ id: "a", tipo: "texto", texto: "Semana que vem", x: 0.1, y: 0.05, largura: 0.5, altura: 0.12, tamanho: "titulo" }, { id: "b", tipo: "retangulo", texto: "ligar para a gráfica", x: 0.1, y: 0.35, largura: 0.35, altura: 0.18 }, { id: "c", tipo: "elipse", texto: "pagar!", x: 0.65, y: 0.6, largura: 0.22, altura: 0.18 }],
      ligacoes: [{ de: "b", para: "c" }],
    }],
  },
  kanban: {
    para: "tarefas, plano de trabalho, sprint",
    texto: `- Já existe um? listar_kanbans antes de criar. Um Kanban é o mesmo no quadro e na página Kanban.
- Cartão é uma tarefa que alguém termina em até dois dias: verbo no começo, uma ideia só. "Fotografar as três estampas", não "Fotos".
- Detalhe vai em descricao. prazo e pessoa só se alguém disse. pessoa pode ser o nome; ler_kanban mostra quem existe.
- Três colunas bastam. Crie outra só se o trabalho para nela.
- De brainstorm para tarefas: ler_como_texto, separe decisão de dúvida, e só a decisão vira cartão.
- Para mudar: ler_kanban e depois mudar_kanban com tudo de uma vez. Só apague o que foi pedido.`,
    exemplo: ["criar_kanban", { titulo: "Lançamento", colunas: [{ nome: "A fazer", cartoes: [{ titulo: "Fotografar as três estampas", descricao: "De manhã, perto da janela" }] }, { nome: "Fazendo" }, { nome: "Pronto" }] }],
  },
  documento: {
    para: "texto corrido ao lado do desenho: decisão, resumo, ata, especificação",
    texto: `- ler_documento antes. escrever_documento acrescenta no fim; mudar_documento troca, insere, marca ou apaga um bloco pelo id.
- Aceita tabela, > [!nota] aviso, listas dentro de listas, links e \`\`\`diagrama com "Cliente > Site", que vira desenho.
- Comece pela conclusão, em uma frase. Depois o porquê. Depois os detalhes.
- Títulos que dizem algo ("O frete fica com o cliente"), não rótulos ("Frete").
- Lista só para itens de verdade; tarefas com "- [ ] ".
- O desenho mostra a relação, o documento explica o motivo. Não repita um no outro.`,
    exemplo: ["escrever_documento", { texto: "## O pagamento espera na fila\n\nSe o Stripe cair, o pedido **não se perde**: fica guardado por um dia.\n\n- [ ] Testar com o Stripe desligado" }],
  },
  fotos: {
    para: "mural de referências, moodboard, quadro com imagens",
    texto: `- buscar_imagens acha fotos livres, com crédito; colocar_imagens põe no quadro até 20 de uma vez. Também aceita arquivo do computador.
- Busque em inglês e com palavras concretas: "linen shirt window light" em vez de "roupa bonita".
- Uma foto manda: largura 520. As outras entre 200 e 380, em alturas diferentes, com 20 a 40 de espaço.
- Olhe as miniaturas e descarte o que destoa na luz ou na cor.
- Ao lado, em texto solto, o que se tira de cada uma: "esta luz", "este azul".`,
  },
};

export const LISTA_DE_GUIAS = Object.entries(GUIAS)
  .map(([nome, { para }]) => `${nome}: ${para}`)
  .join("\n");

export function lerGuia(nome) {
  const { texto, exemplo } = GUIAS[nome];
  return { como_fazer: texto, ...(exemplo && { exemplo: { ferramenta: exemplo[0], argumentos: { quadro: "id do quadro", ...exemplo[1] } } }) };
}
