import { randomUUID } from "node:crypto";

export const novasColunas = (colunas) =>
  colunas.map(({ nome, cartoes = [] }) => ({
    id: randomUUID(),
    nome,
    cartoes: cartoes.map((c) => ({ id: randomUUID(), ...c })),
  }));

/** Nome ou id de alguém que abre o Kanban vira o id; vazio tira a pessoa do cartão. */
export function comPessoas(itens, pessoas) {
  return itens.map((item) => {
    if (!item.pessoa) return item;
    const alvo = item.pessoa.toLowerCase();
    const achadas = pessoas.filter((p) => p.id === item.pessoa || p.nome.toLowerCase() === alvo);
    const uma = achadas.length ? achadas : pessoas.filter((p) => p.nome.toLowerCase().startsWith(alvo));
    if (uma.length !== 1) throw new Error(`Não sei quem é "${item.pessoa}". Aqui estão: ${pessoas.map((p) => p.nome).join(", ")}.`);
    return { ...item, pessoa: uma[0].id };
  });
}

/** Troca nomes por ids e confere se tudo existe, antes de qualquer gravação. */
export function prepararMudancas(colunas, mudancas) {
  const conhecidas = colunas.map(({ id, nome }) => ({ id, nome }));
  const cartoes = new Set(colunas.flatMap((c) => c.cartoes.map((k) => k.id)));
  return mudancas.map((mudanca) => {
    const m = { ...mudanca };
    if (m.acao === "criar_coluna") {
      m.id = randomUUID();
      conhecidas.push({ id: m.id, nome: m.nome });
      return m;
    }
    if (m.cartao && !cartoes.has(m.cartao)) throw new Error(`Não existe o cartão "${m.cartao}" neste Kanban.`);
    if (m.coluna !== undefined) {
      const alvo = conhecidas.find((c) => c.id === m.coluna || c.nome.toLowerCase() === m.coluna.toLowerCase());
      if (!alvo) throw new Error(`Não existe a coluna "${m.coluna}". Há: ${conhecidas.map((c) => c.nome).join(", ")}.`);
      m.coluna = alvo.id;
    }
    if (m.acao === "criar") {
      m.id = randomUUID();
      cartoes.add(m.id);
    }
    return m;
  });
}

/** O mesmo significado de applyKanban em src/lib/ai.ts. */
export function aplicarMudancas(colunas, mudancas) {
  const nova = structuredClone(colunas);
  const achar = (id) => {
    for (const coluna of nova) {
      const i = coluna.cartoes.findIndex((c) => c.id === id);
      if (i >= 0) return { coluna, i };
    }
  };
  for (const { acao, id, cartao, coluna, nome, ...dados } of mudancas) {
    const destino = nova.find((c) => c.id === coluna);
    if (acao === "renomear_coluna") {
      if (destino) destino.nome = nome;
    } else if (acao === "criar_coluna") nova.push({ id, nome, cartoes: [] });
    else if (acao === "criar") destino?.cartoes.push({ id, ...dados });
    else {
      const achado = achar(cartao);
      if (!achado) continue;
      const [atual] = achado.coluna.cartoes.splice(achado.i, acao === "editar" ? 0 : 1);
      if (acao === "editar") Object.assign(achado.coluna.cartoes[achado.i], dados);
      if (acao === "mover") (destino ?? achado.coluna).cartoes.push(atual);
    }
  }
  return nova;
}
