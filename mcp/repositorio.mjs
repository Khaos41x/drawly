// Lê um repositório do GitHub em palavras. Serve ao site (com a chave da pessoa) e ao computador.
const importantes =
  /(^|\/)(package\.json|requirements\.txt|pyproject\.toml|go\.mod|Cargo\.toml|composer\.json|Gemfile|pom\.xml|build\.gradle(\.kts)?|Dockerfile|(docker-)?compose\.ya?ml|vercel\.json|fly\.toml|render\.yaml|schema\.prisma|wrangler\.toml|tsconfig\.json|AGENTS\.md|CLAUDE\.md)$|^\.github\/workflows\/[^/]+\.ya?ml$/;
const travas = /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|requirements\.txt|go\.mod|Cargo\.lock|poetry\.lock|uv\.lock)$/;
const deFora = /(^|\/)(node_modules|vendor|dist|build|\.next|target)\//;
const raso = (a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b);

/** Um arquivo de dependências vira [ecossistema, nome, versão]. */
export function dependencias(caminho, texto) {
  const nome = caminho.split("/").at(-1);
  const achar = (ecossistema, padrao) => [...texto.matchAll(padrao)].map(([, n, v]) => [ecossistema, n, v]);
  if (nome === "package-lock.json")
    return Object.entries(JSON.parse(texto).packages ?? {})
      .filter(([p, d]) => p.includes("node_modules/") && d.version && !d.link)
      .map(([p, d]) => ["npm", p.slice(p.lastIndexOf("node_modules/") + 13), d.version]);
  if (nome === "pnpm-lock.yaml") return achar("npm", /^ {2}['"]?\/?((?:@[^/\s]+\/)?[^@\s'"]+)@(\d[^(:'"\s]*)/gm);
  if (nome === "yarn.lock") return achar("npm", /^"?((?:@[^/\s]+\/)?[^@\s"]+)@[^\n]+:\n {2}version:? "?([^"\n]+)/gm);
  if (nome === "requirements.txt") return achar("PyPI", /^\s*([\w.-]+)(?:\[[^\]]*\])?\s*==\s*([\w.]+)/gm);
  if (nome === "go.mod") return achar("Go", /^\s*(?:require\s+)?([\w.-]+\.[\w-]+\/\S+)\s+v(\S+)/gm);
  return achar(nome === "Cargo.lock" ? "crates.io" : "PyPI", /\[\[package\]\]\s*\nname = "([^"]+)"\s*\nversion = "([^"]+)"/g);
}

/** Falhas conhecidas das versões usadas, pela base pública OSV. */
export async function vulnerabilidades(pacotes, buscar = fetch) {
  const unicos = [...new Map(pacotes.map((p) => [p.join("@"), p])).values()];
  const achadas = new Map();
  for (let i = 0; i < unicos.length; i += 1000) {
    const lote = unicos.slice(i, i + 1000);
    const resposta = await buscar("https://api.osv.dev/v1/querybatch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ queries: lote.map(([ecosystem, name, version]) => ({ package: { ecosystem, name }, version })) }),
    });
    if (!resposta.ok) throw new Error("A base de vulnerabilidades não respondeu.");
    const { results = [] } = await resposta.json();
    results.forEach((r, n) => r.vulns?.forEach(({ id }) => achadas.set(id, [...(achadas.get(id) ?? []), `${lote[n][1]}@${lote[n][2]}`])));
  }
  // shortcut: detalha as 40 primeiras, rever se alguém tiver mais que isso de uma vez.
  const detalhes = await Promise.all(
    [...achadas].slice(0, 40).map(async ([id, onde]) => {
      const falha = await buscar(`https://api.osv.dev/v1/vulns/${encodeURIComponent(id)}`)
        .then((r) => (r.ok ? r.json() : {}))
        .catch(() => ({}));
      return {
        id,
        pacotes: onde,
        gravidade: falha.database_specific?.severity ?? "não informada",
        resumo: falha.summary ?? "",
        corrigida_em: [...new Set((falha.affected ?? []).flatMap((a) => (a.ranges ?? []).flatMap((r) => r.events.flatMap((e) => e.fixed ?? []))))].slice(0, 4),
        link: `https://osv.dev/vulnerability/${id}`,
      };
    }),
  );
  const peso = ["CRITICAL", "HIGH", "MODERATE", "LOW"];
  const ordem = (f) => (peso.indexOf(f.gravidade) + 1 || 9);
  return { pacotes_conferidos: unicos.length, total: achadas.size, falhas: detalhes.sort((a, b) => ordem(a) - ordem(b)) };
}

/** `pegar(caminho, cru)` fala com api.github.com/repos/ e devolve JSON ou, com cru, o texto. */
export function leitor(pegar, repositorio, buscar = fetch) {
  let base;
  const inicio = () =>
    (base ??= (async () => {
      const dados = await pegar(repositorio);
      const { tree } = await pegar(`${repositorio}/git/trees/${encodeURIComponent(dados.default_branch)}?recursive=1`);
      return { dados, arquivos: tree.filter((i) => i.type === "blob" && !deFora.test(i.path)).map((i) => i.path) };
    })());
  const ler = async (caminho) => {
    const { dados } = await inicio();
    return pegar(`${repositorio}/contents/${caminho.split("/").map(encodeURIComponent).join("/")}?ref=${encodeURIComponent(dados.default_branch)}`, true);
  };
  const lerVarios = (caminhos, limite) =>
    Promise.all(
      caminhos.map(async (caminho) => {
        const texto = await ler(caminho).catch((falha) => `(não deu para ler: ${falha.message})`);
        return { caminho, texto: texto.length > limite ? `${texto.slice(0, limite)}\n…(cortado, o arquivo tem ${texto.length} letras)` : texto };
      }),
    );
  return {
    async resumo() {
      const { dados, arquivos } = await inicio();
      const calmo = (caminho) => pegar(`${repositorio}/${caminho}`).catch(() => []);
      const leiame = arquivos.filter((a) => /^readme(\.\w+)?$/i.test(a)).slice(0, 1);
      const [issues, pedidos, commits, linguagens, chaves] = await Promise.all([
        calmo("issues?state=open&per_page=40"),
        calmo("pulls?state=open&per_page=20"),
        calmo("commits?per_page=15"),
        pegar(`${repositorio}/languages`).catch(() => ({})),
        lerVarios([...leiame, ...arquivos.filter((a) => importantes.test(a)).sort(raso).slice(0, 12)], 7000),
      ]);
      const lista = [...arquivos].sort(raso);
      return {
        repositorio,
        descricao: dados.description,
        privado: dados.private,
        ramo: dados.default_branch,
        linguagens,
        total_de_arquivos: arquivos.length,
        arquivos: lista.slice(0, 900),
        ...(lista.length > 900 && { aviso: "A lista mostra os 900 arquivos mais perto da raiz." }),
        conteudo: chaves,
        issues: issues.filter((i) => !i.pull_request).map((i) => ({ numero: i.number, titulo: i.title, etiquetas: i.labels.map((l) => l.name), texto: (i.body ?? "").slice(0, 400), link: i.html_url })),
        pedidos_de_mudanca: pedidos.map((p) => ({ numero: p.number, titulo: p.title, autor: p.user?.login, link: p.html_url })),
        ultimos_commits: commits.map((c) => ({ mensagem: c.commit.message.split("\n")[0], autor: c.commit.author?.name, data: c.commit.author?.date })),
      };
    },
    async arquivos(caminhos) {
      return { arquivos: await lerVarios(caminhos.slice(0, 12), 30_000) };
    },
    async falhas() {
      const { arquivos } = await inicio();
      const escolhidos = arquivos.filter((a) => travas.test(a)).sort(raso).slice(0, 6);
      if (!escolhidos.length) return { aviso: "Este repositório não tem arquivo que trave versões, então não dá para conferir falhas conhecidas." };
      const pacotes = (await Promise.all(escolhidos.map(async (a) => dependencias(a, await ler(a))))).flat();
      return { lido: escolhidos, ...(await vulnerabilidades(pacotes, buscar)) };
    },
  };
}
