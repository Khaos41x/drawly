import assert from "node:assert/strict";
import { test } from "node:test";
import { dependencias, leitor } from "./repositorio.mjs";

test("lê a versão travada em cada tipo de projeto", () => {
  const npm = JSON.stringify({ packages: { "": { version: "1.0.0" }, "node_modules/a": { version: "1.2.3" }, "node_modules/a/node_modules/@x/b": { version: "2.0.0" }, "node_modules/local": { link: true } } });
  assert.deepEqual(dependencias("app/package-lock.json", npm), [["npm", "a", "1.2.3"], ["npm", "@x/b", "2.0.0"]]);
  assert.deepEqual(dependencias("pnpm-lock.yaml", "packages:\n\n  '@x/b@2.0.0':\n  lodash@4.17.20(react@19):\n"), [["npm", "@x/b", "2.0.0"], ["npm", "lodash", "4.17.20"]]);
  assert.deepEqual(dependencias("yarn.lock", '"@x/b@^2.0.0":\n  version "2.0.1"\n\nlodash@^4:\n  version "4.17.20"\n'), [["npm", "@x/b", "2.0.1"], ["npm", "lodash", "4.17.20"]]);
  assert.deepEqual(dependencias("requirements.txt", "django==3.2.1\nrequests>=2\nuvicorn[standard]==0.1"), [["PyPI", "django", "3.2.1"], ["PyPI", "uvicorn", "0.1"]]);
  assert.deepEqual(dependencias("go.mod", "require (\n\tgithub.com/gin-gonic/gin v1.7.0\n)"), [["Go", "github.com/gin-gonic/gin", "1.7.0"]]);
  assert.deepEqual(dependencias("Cargo.lock", '[[package]]\nname = "time"\nversion = "0.1.43"\n'), [["crates.io", "time", "0.1.43"]]);
});

test("junta o repositório e as falhas conhecidas sem sair do que existe", async () => {
  const pedidos = [];
  const pegar = async (caminho, cru) => {
    pedidos.push(caminho);
    if (cru) return caminho.includes("package-lock") ? JSON.stringify({ packages: { "node_modules/velho": { version: "1.0.0" } } }) : "# Loja";
    if (caminho === "ana/loja") return { default_branch: "main", description: "Loja", private: true };
    if (caminho.includes("/git/trees/")) return { tree: ["README.md", "package-lock.json", "src/a.ts", "node_modules/x/package.json"].map((path) => ({ type: "blob", path })) };
    if (caminho.includes("/issues")) return [{ number: 1, title: "Trava", labels: [], html_url: "u" }, { number: 2, title: "PR", labels: [], pull_request: {} }];
    throw new Error("sem acesso");
  };
  const buscar = async (url) => ({
    ok: true,
    json: async () =>
      url.endsWith("querybatch")
        ? { results: [{ vulns: [{ id: "GHSA-1" }] }] }
        : { summary: "Falha", database_specific: { severity: "HIGH" }, affected: [{ ranges: [{ events: [{ introduced: "0" }, { fixed: "1.0.1" }] }] }] },
  });
  const repo = leitor(pegar, "ana/loja", buscar);
  const resumo = await repo.resumo();
  assert.deepEqual(resumo.arquivos, ["package-lock.json", "README.md", "src/a.ts"]);
  assert.deepEqual(resumo.issues.map((i) => i.numero), [1]);
  assert.deepEqual(resumo.ultimos_commits, []);
  const falhas = await repo.falhas();
  assert.deepEqual([falhas.total, falhas.falhas[0].pacotes, falhas.falhas[0].gravidade, falhas.falhas[0].corrigida_em], [1, ["velho@1.0.0"], "HIGH", ["1.0.1"]]);
  assert.equal(pedidos.filter((p) => p === "ana/loja").length, 1);
});
