import { existsSync, readFileSync } from "node:fs";

// No repositório os desenhos são os do site; no pacote do npm eles vão junto.
const pasta = [new URL("./identidade/", import.meta.url), new URL("../public/identidade/", import.meta.url)].find((u) => existsSync(u));
export const AZUL = "#2b6cff";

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

// Traços de caneta em frações da área pedida, tirados da marca.
const TRACOS = {
  sublinhado: [[[0, 0.42], [0.09, 0.3], [0.2, 0.36], [0.31, 0.55], [0.4, 0.72], [0.455, 0.62], [0.45, 0.3], [0.415, 0.24], [0.395, 0.45], [0.43, 0.74], [0.52, 0.66], [0.66, 0.46], [0.82, 0.36], [1, 0.44]]],
  circulo: [[[0.62, 0.03], [0.4, 0], [0.18, 0.1], [0.03, 0.34], [0.02, 0.62], [0.16, 0.87], [0.42, 1], [0.7, 0.96], [0.92, 0.78], [1, 0.5], [0.93, 0.24], [0.74, 0.07], [0.5, 0.02], [0.36, 0.05]]],
  seta: [
    [[0, 0.1], [0.16, 0.42], [0.36, 0.62], [0.52, 0.56], [0.52, 0.32], [0.4, 0.26], [0.36, 0.48], [0.52, 0.76], [0.76, 0.9], [1, 0.92]],
    [[0.86, 0.72], [1, 0.92], [0.83, 1.08]],
  ],
  visto: [[[0, 0.55], [0.16, 0.7], [0.34, 1], [0.52, 0.6], [0.76, 0.22], [1, 0]]],
};
export const MARCAS = Object.keys(TRACOS);
export function marcar({ marca, x, y, largura, altura = marca === "sublinhado" ? Math.max(18, Math.min(60, largura * 0.2)) : largura, cor = AZUL, espessura = largura > 150 ? 6 : 4, ...resto }, indice) {
  return TRACOS[marca].map((traco) => ({
    ...resto,
    tipo: "linha",
    grupo: resto.grupo ?? `marca-${indice}`,
    pontos: traco.map(([px, py]) => [Math.round((x + px * largura) * 10) / 10, Math.round((y + py * altura) * 10) / 10]),
    arredondado: true,
    cor,
    espessura,
    rugosidade: 0,
  }));
}
