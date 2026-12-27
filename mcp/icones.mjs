import { existsSync, readFileSync } from "node:fs";

// No repositório a lista é a mesma do site; no pacote do npm ela vai junto.
const lista = [new URL("./icones.json", import.meta.url), new URL("../src/lib/icons.json", import.meta.url)].find((u) => existsSync(u));
const icones = JSON.parse(readFileSync(lista, "utf8"));
const porId = new Map(icones.map((i) => [i.id, i]));
const simples = (texto) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function buscarIcones(termo) {
  const alvo = simples(termo);
  const nota = ({ nome, apelidos }) => {
    const nomes = [nome, ...apelidos].map(simples);
    if (nomes.includes(alvo)) return 0;
    return nomes.some((n) => n.startsWith(alvo)) ? 1 : nomes.some((n) => n.includes(alvo)) ? 2 : 3;
  };
  return icones
    .map((i) => [nota(i), i])
    .filter(([n]) => n < 3)
    .sort((a, b) => a[0] - b[0])
    .slice(0, 12)
    .map(([, { id, nome, grupo }]) => ({ id, nome, grupo }));
}

/** Os mesmos bytes de src/lib/icons.ts: o mesmo ícone é um arquivo só no quadro. */
export function arquivoDoIcone(id) {
  const icone = porId.get(id);
  if (!icone) throw new Error(`Não existe o ícone "${id}". Use buscar_icones para achar o id.`);
  const raiz = 'xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24"';
  const svg = icone.d
    ? `<svg ${raiz} fill="${icone.cor}"><path d="${icone.d}"/></svg>`
    : `<svg ${raiz} fill="none" stroke="#1e1e1e" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${icone.svg}</svg>`;
  return { id: `icone-${id}`, tipo: "image/svg+xml", base64: Buffer.from(svg).toString("base64"), criado: 1 };
}
