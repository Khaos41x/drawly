// Faz o papel do Claude Code nos testes: lê o pedido, usa o MCP de verdade e escreve na saída como ele.
import { readFileSync } from "node:fs";
import { text } from "node:stream/consumers";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const { command, args, env } = JSON.parse(readFileSync(process.argv[process.argv.indexOf("--mcp-config") + 1], "utf8")).mcpServers.drawly;
const pedido = await text(process.stdin);
const quadro = pedido.match(/^Quadro: (\S+)/)[1];
const escrever = (evento) => console.log(JSON.stringify(evento));
const mcp = new Client({ name: "falso", version: "1" });
await mcp.connect(new StdioClientTransport({ command, args, env: { ...process.env, ...env }, stderr: "inherit" }));
const parte = (event) => escrever({ type: "stream_event", event });
const usar = async (nome, input) => {
  // Como o de verdade, os argumentos saem aos pedaços antes de a ferramenta rodar.
  parte({ type: "message_start" });
  parte({ type: "content_block_start", content_block: { type: "tool_use", name: `mcp__drawly__${nome}` } });
  for (const partial_json of JSON.stringify(input).match(/[^]{1,24}/g)) {
    parte({ type: "content_block_delta", delta: { type: "input_json_delta", partial_json } });
    await new Promise((r) => setTimeout(r, 12));
  }
  parte({ type: "content_block_stop" });
  escrever({ type: "assistant", message: { content: [{ type: "tool_use", name: `mcp__drawly__${nome}`, input }] } });
  const { content, isError } = await mcp.callTool({ name: nome, arguments: input });
  if (isError) throw new Error(`${nome}: ${content[0].text}`);
  return JSON.parse(content[0].text);
};
const pedir = pedido.slice(pedido.lastIndexOf("Pedido:"));
const { elementos } = await usar("ler_quadro", { quadro });
let result = "O quadro mostra uma loja de camisetas.";
if (/demora/.test(pedir)) await new Promise((r) => setTimeout(r, 60_000));
if (/cache/.test(pedir)) {
  const api = elementos.find((e) => e.texto === "API da loja");
  await usar("buscar_icones", { termo: "redis" });
  await usar("desenhar", {
    quadro,
    adicionar: [
      { tipo: "retangulo", ref: "r", grupo: "g", x: api.x + 280, y: api.y - 130, largura: 170, altura: 70, texto: "Redis" },
      { tipo: "icone", icone: "redis", grupo: "g", x: api.x + 290, y: api.y - 112, tamanho: 32 },
      ...(/só/.test(pedir) ? [] : [{ tipo: "icone", icone: "rosto-nina", grupo: "g", x: api.x + 470, y: api.y - 134, tamanho: 80 }]),
      { tipo: "seta", de: api.id, para: "r", curva: 0.2 },
    ],
    ...(!/só/.test(pedir) && { editar: [{ id: elementos.find((e) => e.texto === "Stripe").id, texto: "Pagamento" }] }),
  });
  result = "Coloquei o **Redis** ao lado da API. O resto ficou onde você deixou.";
}
if (/system design/.test(pedir)) {
  await usar("organizar_quadro", { quadro, titulo: "X (Twitter) em alto tráfego" });
  await usar("diagrama", {
    quadro, nome: "x", titulo: "X (Twitter) em alto tráfego",
    nos: [
      { id: "u", texto: "Usuários", tipo: "pessoa" }, { id: "cdn", texto: "CDN e WAF", icone: "cloudflare", grupo: "Borda" }, { id: "lb", texto: "Load balancer", icone: "nginx", grupo: "Borda" },
      { id: "api", texto: "API sem estado", destaque: true, grupo: "Aplicação" }, { id: "w", texto: "Fan-out das timelines", grupo: "Aplicação" },
      { id: "r", texto: "Timelines prontas", tipo: "banco", icone: "redis", grupo: "Dados" }, { id: "k", texto: "Fila de posts", tipo: "fila", icone: "kafka", grupo: "Dados" }, { id: "pg", texto: "Posts e perfis", tipo: "banco", icone: "postgresql", grupo: "Dados" },
      { id: "s3", texto: "Fotos e vídeos", tipo: "externo", icone: "imagem" }, { id: "es", texto: "Busca e trends", icone: "elasticsearch", grupo: "Dados" }, { id: "push", texto: "Notificações", icone: "sino", tipo: "externo" },
    ],
    ligacoes: [{ de: "u", para: "cdn" }, { de: "cdn", para: "lb" }, { de: "lb", para: "api" }, { de: "api", para: "r", texto: "lê primeiro" }, { de: "api", para: "k", texto: "publica" }, { de: "k", para: "w", texto: "consome" }, { de: "w", para: "r", texto: "escreve" }, { de: "api", para: "pg" }, { de: "cdn", para: "s3", texto: "mídia", tracejada: true }, { de: "k", para: "es", texto: "indexa" }, { de: "w", para: "push", tracejada: true }],
    notas: [{ texto: "99% do tráfego é leitura: a timeline já está pronta quando a pessoa abre", perto_de: "r" }],
  });
  result = "Desenhei o X em alto tráfego.";
}
if (/ver_foto/.test(pedido) && /papel para o quadro/.test(pedir)) {
  escrever({ type: "assistant", message: { content: [{ type: "tool_use", name: "mcp__drawly__ver_foto", input: {} }] } });
  const { content } = await mcp.callTool({ name: "ver_foto", arguments: {} });
  const imagem = content.find((c) => c.type === "image");
  if (imagem?.mimeType !== "image/jpeg") throw new Error("a foto do papel não chegou");
  result = "Vi a foto. O papel está em branco.";
}
if (/Copie esta imagem/.test(pedir)) {
  await usar("pintar", { quadro, pecas: 2000 });
  result = "Copiei a imagem.";
}
if (/em camadas/.test(pedir)) {
  await usar("separar_foto", { objetos: [{ nome: "Bola", contorno: Array.from({ length: 24 }, (_, i) => [0.36 + 0.16 * Math.cos((i * Math.PI) / 12), 0.52 + 0.25 * Math.sin((i * Math.PI) / 12)]) }, { nome: "Quadrado", contorno: [[0.6, 0.42], [0.86, 0.42], [0.86, 0.82], [0.6, 0.82]] }] });
  result = "Separei a bola e o quadrado.";
}
if (/tarefa/.test(pedir)) {
  const { kanbans } = await usar("listar_kanbans", {});
  await usar("mudar_kanban", { kanban: kanbans.find((k) => k.quadro_id === quadro).id, mudancas: [{ acao: "criar", coluna: "A fazer", titulo: "Ligar o Redis na API" }] });
  await usar("escrever_documento", { quadro, texto: "## Cache\n\nO Redis guarda as páginas **mais vistas**.\n\n- Catálogo\n- Frete" });
  result = "Criei o cartão e escrevi a decisão no documento.";
}
if (/relatório/.test(pedir)) {
  await usar("organizar_quadro", { quadro, titulo: "Notícias de IA" });
  await usar("escrever_documento", { quadro, texto: `# O mercado hoje\n\nTrês fatos **importam** nesta semana, e o [Exemplo](https://example.com/a) conta o resto.\n\n${Array.from({ length: 6 }, (_, i) => `- Fato ${i + 1}, com uma frase inteira para dar tempo de ver a letra andar`).join("\n")}` });
  if (/com calma/.test(pedir)) await new Promise((r) => setTimeout(r, 60_000));
  await usar("escrever_documento", { quadro, texto: "## Preços\n\n| Plano | Preço |\n| --- | --- |\n| Um | 10 |\n| Dois | 20 |\n\nFim do relatório." });
  const { blocos } = await usar("ler_documento", { quadro });
  const de = (t) => blocos.find((b) => b.texto.startsWith(t)).id;
  await usar("mudar_documento", { quadro, mudancas: [{ acao: "trocar", bloco: de("Fato 2"), texto: "- Fato 2 **corrigido**" }, { acao: "apagar", bloco: de("Fato 6") }, ...(blocos.some((b) => b.texto === "linha da pessoa") ? [{ acao: "inserir_depois", bloco: de("linha da pessoa"), texto: "Nota do Otto" }] : [])] });
  result = "Pus o relatório no documento.";
}
escrever({ type: "result", is_error: false, result });
await mcp.close();
