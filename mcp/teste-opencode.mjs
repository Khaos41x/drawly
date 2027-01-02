import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

const pasta = mkdtempSync(path.join(tmpdir(), "drawly-opencode-"));
process.env.DRAWLY_MCP_PASTA = pasta;
mkdirSync(path.join(pasta, "propostas"), { recursive: true });
const { atender, erroClaro, lerModelosDoOpencode, passoDe } = await import("./conectar.mjs");

/** Faz o papel do opencode: confere a configuração da pasta e escreve os eventos no formato da versão 2. */
function falso(eventos) {
  const js = path.join(pasta, `${crypto.randomUUID()}.mjs`);
  writeFileSync(
    js,
    `import { readFileSync } from "node:fs"; import { text } from "node:stream/consumers";
const c = JSON.parse(readFileSync("opencode.json", "utf8")); const pedido = await text(process.stdin);
console.log(JSON.stringify({ type: "text", part: { text: JSON.stringify({ args: process.argv.slice(2), permissoes: c.agents.otto.permissions, servidor: c.mcp.servers.drawly, sistema: c.agents.otto.system.slice(0, 15), pedido }) } }));
for (const e of ${JSON.stringify(eventos)}) console.log(JSON.stringify(e));`,
  );
  const programa = `${js}.${process.platform === "win32" ? "cmd" : "sh"}`;
  writeFileSync(programa, process.platform === "win32" ? `@"${process.execPath}" "${js}" %*\r\n` : `#!/bin/sh\nexec "${process.execPath}" "${js}" "$@"\n`, { mode: 0o755 });
  return programa;
}
const pedido = (contexto = {}) => ({ id: crypto.randomUUID(), quadro_id: "q1", agente: "opencode", texto: "Desenhe a loja", contexto });
const avisar = async () => true;

test("opencode: configura só o Otto, conta os passos e fica com a última resposta", async () => {
  const eventos = [
    { type: "step_start", part: {} },
    { type: "text", part: { text: "Vou ler. " } },
    { type: "tool_use", part: { tool: "drawly_ler_quadro", state: { status: "completed", input: {} } } },
    { type: "tool_use", part: { tool: "websearch", state: { input: { query: "loja" } } } },
    { type: "step_finish", part: { reason: "tool-calls" } },
    { type: "step_start", part: {} },
    { type: "text", part: { text: "Desenhei a loja." } },
    { type: "step_finish", part: { reason: "stop" } },
  ];
  const { resposta, passos, erro } = await atender(pedido({ modelo: "openai/gpt-5" }), falso(eventos), avisar);
  assert.equal(erro, "");
  assert.equal(resposta, "Desenhei a loja.");
  assert.deepEqual(passos, ["Leu o quadro", "Pesquisou “loja”"]);

  const visto = JSON.parse((await atender(pedido({ modelo: "openai/gpt-5", web: false }), falso([{ type: "step_finish", part: { reason: "stop" } }]), avisar)).resposta);
  assert.equal(visto.args[visto.args.indexOf("--model") + 1], "openai/gpt-5");
  assert.equal(visto.args[visto.args.indexOf("--agent") + 1], "otto");
  assert.deepEqual(visto.permissoes.map((p) => `${p.action} ${p.effect}`), ["* deny", "drawly_* allow"]);
  assert.equal(visto.servidor.environment.DRAWLY_QUADRO, "q1");
  assert.equal(visto.sistema, "Você é o Otto, ");
  assert.match(visto.pedido, /Pedido: Desenhe a loja/);
});

test("opencode: sem modelo escolhido, vale o padrão da pessoa; nome estranho não chega à linha de comando", async () => {
  for (const modelo of [undefined, "", 'x" & calc']) {
    const { resposta } = await atender(pedido({ modelo }), falso([{ type: "step_finish", part: { reason: "stop" } }]), avisar);
    assert.ok(!JSON.parse(resposta).args.includes("--model"));
  }
});

test("opencode: o limite grátis vira um aviso que dá para entender", async () => {
  const { erro, resposta } = await atender(pedido(), falso([{ type: "step_start", part: {} }, { type: "error", error: { type: "provider.free-limit", message: "Free usage limit reached. Connect a provider" } }]), avisar);
  assert.equal(resposta, "");
  assert.match(erro, /modelos gratuitos/);
  assert.match(erroClaro("claude", "Claude AI usage limit reached|1799"), /limite de uso/);
  assert.match(erroClaro("codex", "401 Unauthorized"), /entrar na conta/);
  assert.equal(erroClaro("claude", "outra coisa"), "outra coisa");
});

test("opencode: lê a lista de modelos e ignora o resto", () => {
  assert.deepEqual(lerModelosDoOpencode("aviso: nada\r\nopencode/deepseek-v4.1-flash-free\nopenai/gpt-5\n\n"), [
    { id: "", nome: "Padrão do opencode" },
    { id: "opencode/deepseek-v4.1-flash-free", nome: "Deepseek v4.1 Flash, grátis" },
    { id: "openai/gpt-5", nome: "GPT 5" },
  ]);
  assert.equal(passoDe("drawly_diagrama"), "Montou o diagrama");
});
