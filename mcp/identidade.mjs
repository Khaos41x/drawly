import { existsSync, readFileSync } from "node:fs";

// No repositório os desenhos são os do site; no pacote do npm eles vão junto.
const pasta = [new URL("./identidade/", import.meta.url), new URL("../public/identidade/", import.meta.url)].find((u) => existsSync(u));
export { AZUL, MARCAS, marcar } from "./marcas.mjs";

const ROSTOS = "amina andre bento bia caio clara davi duda enzo gil heitor iara ivo june kofi leo lia maya mei nina noemi otto ravi rosa samir teo tom val yuki zuri".split(" ");
const CENAS = {
  apresentar: "mostrar para um grupo, slides, aula",
  comentario: "conversa, dúvida, opinião de cliente",
  conexao: "sem internet, algo desligado, falha de ligação",
  convite: "convidar, entrar no time, boas-vindas",
  documento: "texto, contrato, especificação",
  dormindo: "parado, em espera, fora do horário",
  estudar: "estudo, foco, tempo",
  falar: "voz, ligação, entrevista",
  foto: "foto, câmera, referência visual",
  github: "código, deploy, repositório",
  historico: "passado, versões, linha do tempo",
  junto: "trabalho em dupla, colaboração",
  kanban: "tarefas, organização",
  nada: "vazio, nada encontrado",
  pedir: "pedir algo à IA, atendimento",
  primeiro: "começo, primeiro passo, ideia nova",
  ranking: "vencer, meta batida, competição",
  salvo: "pronto, guardado, entregue",
};
const IA = { parada: "esperando", pensando: "pensando", desenhando: "trabalhando", pronta: "terminou", erro: "deu errado" };

const desenhos = [
  ...ROSTOS.map((nome) => ({ id: `rosto-${nome}`, nome, grupo: "rosto de pessoa", busca: "rosto pessoa cliente usuario avatar time gente" })),
  ...Object.entries(CENAS).map(([nome, uso]) => ({ id: `arte-${nome}`, nome, grupo: "cena", uso, busca: `cena ilustracao ${uso}` })),
  ...Object.entries(IA).map(([nome, uso]) => ({ id: `ia-${nome}`, nome, grupo: "personagem da IA", uso, busca: `ia robo inteligencia artificial assistente ${uso}` })),
];
const porId = new Map(desenhos.map((d) => [d.id, d]));
const simples = (texto) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function buscarDesenhos(termo) {
  const palavras = simples(termo).split(/\s+/);
  return desenhos
    .filter((d) => palavras.every((p) => simples(`${d.nome} ${d.busca}`).split(/[\s,]+/).some((outra) => outra.startsWith(p))))
    .slice(0, 12)
    .map(({ id, nome, grupo, uso }) => ({ id, nome, grupo, ...(uso && { uso }) }));
}
export const ehDesenho = (id) => porId.has(id);
/** Cena tem fundo solto e muda com o tema; rosto e IA são círculos iguais nos dois. */
export const alturaDe = (id, largura) => (id.startsWith("arte-") ? Math.round((largura * 260) / 320) : largura);

export function arquivoDoDesenho(id) {
  const [tipo, nome] = [id.slice(0, id.indexOf("-")), id.slice(id.indexOf("-") + 1)];
  const caminho = { rosto: `rostos/grandes/${nome}.webp`, ia: `ia/grande/${nome}.webp`, arte: `artes/quadro/${nome}.svg` }[tipo];
  return { id, tipo: tipo === "arte" ? "image/svg+xml" : "image/webp", base64: readFileSync(new URL(caminho, pasta), "base64"), criado: 1 };
}
