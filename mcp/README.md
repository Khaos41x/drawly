# MCP do Drawly

Servidor MCP local (stdio) para uma IA ler e desenhar nos quadros. Entra com a conta da própria pessoa e usa as mesmas RPCs do site, sob RLS. Não há backend novo nem chave administrativa.

## Usar

Requer Node 22.12+ e Chrome ou Edge instalado.

```
npm ci
npm run mcp:entrar
claude mcp add drawly --scope user -- node CAMINHO/DO/PROJETO/mcp/servidor.mjs
```

O login abre em `http://127.0.0.1:5173/`, endereço já autorizado no Supabase; feche o `npm run dev` antes. A sessão fica em `~/.drawly-mcp/sessao.json`. Quem lê esse arquivo entra na conta: não compartilhe. Para desconectar, apague-o.

## Ferramentas

| Nome | Função |
|---|---|
| `guia` | Técnica, regras e uma chamada pronta para cada assunto |
| `entrar` | Abre a página local de login |
| `listar_quadros`, `criar_quadro`, `organizar_quadro` | Encontrar, criar, renomear e mover |
| `ler_quadro` | Elementos com ids, posições, textos e ligações |
| `ver_quadro` | Imagem do quadro ou de uma região |
| `desenhar` | Adiciona, edita e apaga de uma vez; `simular` mostra sem gravar |
| `pintar` | Reproduz uma foto do computador com peças de cor editáveis; aceita `foco`, `recorte` e `claridade` |
| `arrumar` | Move o que já existe para grupos com título, sem sobrepor |
| `diagrama` | Fluxo, arquitetura, ideias ou resumo na cara do Drawly: nós e ligações com posição calculada, cilindro para banco, casas para fila, notas com setinha; repetir o `nome` atualiza sem desfazer o que a pessoa moveu |
| `transcrever` | Passa a limpo foto de caderno ou lousa |
| `planta` | Planta baixa em metros; não grava se móvel bater, porta não abrir ou faltar passagem |
| `wireframe` | Telas de app ou site a partir de blocos, com fluxo entre elas |
| `ler_como_texto` | Quadro como texto, para virar tarefas ou documento |
| `estudar_estilo` | Aprende cor, fonte e traço da pessoa e usa como padrão |
| `apresentar` | Molduras 16:9 numeradas e PDF |
| `buscar_imagens`, `colocar_imagens` | Imagens livres do Openverse ou do computador, com crédito |
| `buscar_icones` | Logos, ícones, 30 rostos, 18 cenas e o personagem da IA, usados em `desenhar` com tipo `icone` |
| `listar_kanbans`, `ler_kanban`, `criar_kanban`, `mudar_kanban` | Kanban, o mesmo do quadro e da página Kanban |
| `ler_documento`, `escrever_documento`, `mudar_documento` | Documento ao lado do quadro: acrescentar no fim, ou trocar, inserir, marcar e apagar um bloco pelo id |
| `ler_comentarios`, `comentar` | Conversas presas ao quadro |
| `buscar` | Palavras em quadros, documentos, Kanbans e comentários |
| `ler_github` | Repositório: resumo, arquivos e vulnerabilidades conhecidas das dependências (OSV). Privado usa GITHUB_TOKEN ou o `gh` deste computador |
| `ver_foto`, `separar_foto` | Só em pedidos do site: papel fotografado e foto em camadas |
| `desfazer` | Volta até cinco desenhos feitos pelo MCP, se ninguém mudou o quadro depois |

## Sua IA dentro do site

`node mcp/bin.mjs conectar` (ou `npx -y drawly-mcp@latest conectar`) deixa este computador atender o Otto, a IA do site, com o Claude Code ou o Codex já instalados. Cada pedido abre o MCP em modo proposta: só o quadro do pedido, sem arquivos do computador, e nada é gravado antes de a pessoa aceitar.

## Como funciona

- `pagina.js` roda o SDK oficial em um navegador invisível e sem internet. Ele mede o texto e gera as imagens. Fecha após cinco minutos parado.
- `revisao.mjs` avisa sobre sobreposições, setas que atravessam blocos e composição mecânica (caixas iguais, grade, todo texto em caixa). São avisos, não bloqueios. O essencial para a IA está em `INSTRUCOES`, em `servidor.mjs`; as técnicas ficam em `guia.mjs`, e o teste roda cada exemplo dele.
- Em conflito de revisão, o desenho é recomposto sobre a cena nova, até três tentativas.
- Quadro compartilhado atualiza ao vivo. Quadro pessoal aberto no navegador busca a novidade em até cinco segundos e junta com o que a pessoa ainda não salvou.
- `identidade.mjs` traz os desenhos de `public/identidade` e o risco azul da marca (tipo `marca`). As regras de uso estão em `guia` identidade e nas instruções do servidor.
- `cursiva.mjs` escreve letra cursiva com traços de caneta (EMS Allure, SIL OFL). O resultado é desenho, não texto editável.

- `pintura.mjs` alisa a textura da foto e une regiões vizinhas até sobrar o número de peças pedido (padrão 1.200). Cada peça é uma linha fechada do editor, empilhada da maior para a menor. A foto não é enviada nem guardada; só o desenho vai para o quadro.
- `luz.mjs` faz lâmpadas e fitas de LED com camadas quase transparentes.
- `cores.mjs` compensa a inversão do tema escuro. Um desenho feito com `tema: "escuro"` aparece com cores trocadas no tema claro, e vice-versa.

## Limites

Pinturas são ilustrações: texto pequeno, rostos distantes e fios muito finos se perdem. Uma pintura de 1.400 peças ocupa cerca de 1,3 MiB dos 5 MiB de um quadro. Não exclui quadros e não refaz setas em cotovelo ou com mais de três pontos quando a forma ligada se move.

## Testes

`npm run test:mcp` usa cliente MCP, SDK no navegador e as migrations reais em PostgreSQL local (PGlite). Login e Realtime do Supabase ficam de fora; Storage e Openverse são simulados.
