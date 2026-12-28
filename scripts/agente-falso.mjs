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
const usar = async (nome, input) => {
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
if (/ver_foto/.test(pedido) && /papel para o quadro/.test(pedir)) {
  escrever({ type: "assistant", message: { content: [{ type: "tool_use", name: "mcp__drawly__ver_foto", input: {} }] } });
  const { content } = await mcp.callTool({ name: "ver_foto", arguments: {} });
  const imagem = content.find((c) => c.type === "image");
  if (imagem?.mimeType !== "image/jpeg") throw new Error("a foto do papel não chegou");
  result = "Vi a foto. O papel está em branco.";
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
escrever({ type: "result", is_error: false, result });
await mcp.close();
