import { gravarJson, Nuvem } from "./nuvem.mjs";

export const arquivoDaProposta = (pedido) => `propostas/${pedido}.json`;

/** Lê a conta de verdade, mas tudo que gravaria fica num arquivo para a pessoa decidir no site. */
export class NuvemProposta extends Nuvem {
  #base;
  #elementos;
  #revisao = 0;
  #kanban = [];
  #kanbans = [];
  #documento = "";
  #camadas;
  constructor(cliente, quadro, pedido) {
    super(cliente);
    this.quadro = quadro;
    this.pedido = pedido;
  }
  async abrir(id) {
    if (id !== this.quadro) throw new Error(`Este pedido é só sobre o quadro ${this.quadro}.`);
    this.#base ??= await super.abrir(id);
    this.#elementos ??= this.#base.conteudo.elements;
    return { ...this.#base, revisao: this.#revisao, conteudo: { ...this.#base.conteudo, elements: this.#elementos } };
  }
  async salvar(quadro, elementos) {
    this.#elementos = elementos;
    this.#guardar();
    return { ...quadro, revisao: ++this.#revisao };
  }
  async enviarImagem() {
    // Os únicos arquivos daqui são ícones, que o site já tem.
  }
  async kanbanMudar(kanban, mudancas) {
    this.#kanban.push({ kanban: kanban.id, titulo: kanban.titulo, mudancas });
    this.#guardar();
  }
  async kanbanCriar(titulo, colunas) {
    this.#kanbans.push({ titulo, colunas });
    this.#guardar();
    return { id: "será criado se a pessoa aceitar", titulo };
  }
  async documentoAcrescentar(_quadro, markdown) {
    this.#documento += `${this.#documento && "\n\n"}${markdown}`;
    this.#guardar();
  }
  separarFoto(foto, objetos) {
    this.#camadas = { foto, objetos };
    this.#guardar();
  }
  #guardar() {
    gravarJson(arquivoDaProposta(this.pedido), {
      ...diferenca(this.#base?.conteudo.elements ?? [], this.#elementos ?? []),
      kanban: this.#kanban,
      kanbans: this.#kanbans,
      documento: this.#documento,
      camadas: this.#camadas,
    });
  }
}

export function diferenca(antes, depois) {
  const base = new Map(antes.filter((e) => !e.isDeleted).map((e) => [e.id, e]));
  const vivos = new Map(depois.filter((e) => !e.isDeleted).map((e) => [e.id, e]));
  return {
    adicionar: [...vivos.values()].filter((e) => !base.has(e.id)),
    mudar: [...vivos.values()]
      .filter((e) => base.has(e.id) && base.get(e.id).version !== e.version)
      .map((elemento) => ({ antes: base.get(elemento.id), elemento })),
    apagar: [...base.keys()].filter((id) => !vivos.has(id)),
    apagados: [...base.values()].filter((e) => !vivos.has(e.id)),
  };
}
export const temProposta = (p) => Boolean(p && (p.adicionar.length || p.mudar.length || p.apagar.length || p.kanban.length || p.kanbans.length || p.documento || p.camadas));
