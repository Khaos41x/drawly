// Gera outputs/drawly-mcp, a pasta pronta para `npm publish`.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { empacotar } from "../mcp/editor.mjs";
import { VERSAO } from "../mcp/servidor.mjs";

const destino = "outputs/drawly-mcp";
const sdk = "node_modules/@excalidraw/excalidraw";
const instalada = (nome) => JSON.parse(readFileSync(`node_modules/${nome}/package.json`, "utf8")).version;

rmSync(destino, { recursive: true, force: true });
mkdirSync(destino, { recursive: true });
cpSync("mcp", `${destino}/mcp`, {
  recursive: true,
  filter: (arquivo) => !/(teste[\w-]*\.mjs|pagina\.js|pintura\.mjs|README\.md)$/.test(arquivo),
});
writeFileSync(`${destino}/mcp/pagina.pronta.js`, await empacotar());
for (const lista of ["icons.json", "icons-mais.json"]) cpSync(`src/lib/${lista}`, `${destino}/mcp/${lista}`);
for (const parte of ["rostos/grandes", "ia/grande", "artes/quadro"]) cpSync(`public/identidade/${parte}`, `${destino}/mcp/identidade/${parte}`, { recursive: true });
// Xiaolai tem 13 MB e só serve para chinês.
cpSync(`${sdk}/dist/prod/fonts`, `${destino}/mcp/fontes`, { recursive: true, filter: (a) => !a.includes("Xiaolai") });
cpSync(".env.vercel", `${destino}/.env.vercel`);
cpSync("LICENSE-EXCALIDRAW", `${destino}/LICENSE-EXCALIDRAW`);
cpSync("public/FONT-NOTICES.txt", `${destino}/FONT-NOTICES.txt`);
writeFileSync(
  `${destino}/package.json`,
  JSON.stringify(
    {
      name: "drawly-mcp",
      version: VERSAO,
      description: "MCP do Drawly: a IA lê, desenha e pinta nos seus quadros.",
      type: "module",
      license: "UNLICENSED",
      repository: { type: "git", url: "git+https://github.com/Khaos41x/drawly.git" },
      bin: { "drawly-mcp": "mcp/bin.mjs" },
      files: ["mcp", ".env.vercel", "LICENSE-EXCALIDRAW", "FONT-NOTICES.txt"],
      engines: { node: ">=22.12.0" },
      dependencies: Object.fromEntries(
        ["@dagrejs/dagre", "@modelcontextprotocol/sdk", "@supabase/supabase-js", "playwright-core", "web-push", "yjs", "zod"].map((n) => [n, instalada(n)]),
      ),
    },
    null,
    2,
  ),
);
writeFileSync(
  `${destino}/README.md`,
  `# drawly-mcp

A IA lê, desenha e pinta nos seus quadros do [Drawly](https://usedrawly.vercel.app/): diagramas, tabelas, esquemas elétricos, desenhos técnicos, plantas, telas, cópias de fotos, rostos e cenas da identidade do Drawly, documento, Kanban e comentários.

Requer Node 22.12 ou mais novo e Chrome ou Edge.

## Sua IA dentro do Drawly

\`\`\`
npx -y drawly-mcp@latest conectar
\`\`\`

Deixe a janela aberta. O que você pedir ao **Otto**, a IA do site, é atendido pelo Claude Code, pelo Codex ou pelo opencode deste computador, com a sua conta. Escolha o modelo e o esforço no site; a busca na web também usa a sua assinatura. O que ele escreve e desenha aparece no seu quadro na hora, e um clique desfaz.

## Como ferramenta no Claude Code

\`\`\`
npx -y drawly-mcp@latest entrar
claude mcp add drawly --scope user -- npx -y drawly-mcp@latest
\`\`\`

## Como ferramenta no Claude Desktop

Em Configurações > Desenvolvedor > Editar configuração:

\`\`\`json
{ "mcpServers": { "drawly": { "command": "npx", "args": ["-y", "drawly-mcp@latest"] } } }
\`\`\`

No Windows, use \`"command": "cmd"\` e \`"args": ["/c", "npx", "-y", "drawly-mcp@latest"]\`.

Com \`@latest\`, reiniciar o aplicativo já traz a versão nova. Sem ele, o npx fica na primeira que baixou.

Cada pessoa entra com a própria conta. A sessão fica em \`~/.drawly-mcp\`; não compartilhe essa pasta.
`,
);
console.log(destino);
