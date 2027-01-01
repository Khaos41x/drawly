import { existsSync, readFileSync } from "node:fs";

// No repositório as listas são as mesmas do site; no pacote do npm elas vão junto.
const ler = (nome) => JSON.parse(readFileSync([new URL(`./${nome}`, import.meta.url), new URL(`../src/lib/${nome}`, import.meta.url)].find((u) => existsSync(u)), "utf8"));
const icones = [...ler("icons.json"), ...ler("icons-mais.json")];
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

/** Pelo id, pelo nome ou por um começo bem parecido: "redis", "Amazon S3", "celular". */
export function achar(nome) {
  if (porId.has(nome)) return nome;
  const alvo = simples(nome);
  const nomes = (i) => [i.id, i.nome, ...i.apelidos].map(simples);
  return (icones.find((i) => nomes(i).includes(alvo)) ?? (alvo.length > 3 && icones.find((i) => nomes(i).some((n) => n.startsWith(alvo)))) ?? undefined)?.id;
}

/** Logo de verdade, e não um desenho genérico de servidor ou escudo. */
export const ehMarca = (id) => Boolean(porId.get(id)?.d);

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
