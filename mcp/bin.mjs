#!/usr/bin/env node
const [comando] = process.argv.slice(2);
if (comando === "entrar") await (await import("./entrar.mjs")).entrarPeloTerminal();
else if (comando === "conectar") await (await import("./conectar.mjs")).conectar();
else if (!comando) await (await import("./servidor.mjs")).iniciar();
else {
  console.error("Uso: drawly-mcp [entrar | conectar]");
  process.exit(1);
}
