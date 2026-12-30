import * as Y from "yjs";
import { blocosDe, trocaDe } from "./markdown.mjs";

export { blocosDe };

function escrito(partes) {
  const texto = new Y.XmlText();
  let i = 0;
  const por = (text, marcas) => {
    texto.insert(i, text, marcas);
    i += text.length;
  };
  for (const parte of partes) {
    if (parte.type === "link") for (const { text } of parte.content) por(text, { link: { href: parte.href } });
    else por(parte.text, Object.fromEntries(Object.keys(parte.styles).map((s) => [s, {}])));
  }
  return texto;
}
function no(nome, atributos, filhos = []) {
  const elemento = new Y.XmlElement(nome);
  for (const [chave, valor] of Object.entries(atributos)) elemento.setAttribute(chave, valor);
  if (filhos.length) elemento.insert(0, filhos);
  return elemento;
}
const CELULA = { textColor: "default", backgroundColor: "default", textAlignment: "left", colspan: 1, rowspan: 1 };
const corpoDe = ({ type, props, content }) =>
  type === "table"
    ? no("table", props, content.rows.map(({ cells }, i) =>
        no("tableRow", {}, cells.map((c) => no(i < content.headerRows ? "tableHeader" : "tableCell", CELULA, [no("tableParagraph", {}, [escrito(c)])])))))
    : no(type, props, content ? [escrito(content)] : []);
const caixaDo = (bloco) =>
  no("blockContainer", { id: bloco.id }, [corpoDe(bloco), ...(bloco.children.length ? [no("blockGroup", {}, bloco.children.map(caixaDo))] : [])]);

function abrir(estado) {
  const doc = new Y.Doc();
  if (estado) Y.applyUpdate(doc, Buffer.from(estado, "base64"));
  return { doc, raiz: doc.getXmlFragment("documento") };
}
const fechar = (doc) => Buffer.from(Y.encodeStateAsUpdate(doc)).toString("base64");

/** Acrescenta ao fim do documento sem tocar no que já está escrito. */
export function acrescentar(estado, blocos) {
  const { doc, raiz } = abrir(estado);
  doc.transact(() => {
    if (!raiz.length) raiz.insert(0, [new Y.XmlElement("blockGroup")]);
    const grupo = raiz.get(0);
    // Depois de tudo, mas antes da linha vazia que o editor deixa no fim.
    const ultimo = grupo.length && grupo.get(grupo.length - 1);
    const vazio = ultimo && ultimo.length === 1 && ultimo.get(0).nodeName === "paragraph" && !ultimo.get(0).toString().replace(/<[^>]+>/g, "");
    grupo.insert(vazio ? grupo.length - 1 : grupo.length, blocos.map(caixaDo));
  });
  return fechar(doc);
}

/**
 * Muda só os blocos pedidos: o resto do documento, e o que alguém escreve nele agora, fica como está.
 * Devolve o estado e os blocos novos.
 */
export function mudarBlocos(estado, blocos, mudancas) {
  const { doc, raiz } = abrir(estado);
  const lista = structuredClone(blocos);
  const naLista = (id, irmaos = lista) => {
    const i = irmaos.findIndex((b) => b.id === id);
    if (i >= 0) return { irmaos, i };
    for (const b of irmaos) {
      const achado = naLista(id, b.children ?? []);
      if (achado) return achado;
    }
  };
  const naArvore = (id, grupo = raiz.get(0)) => {
    for (let i = 0; i < (grupo?.length ?? 0); i++) {
      const caixa = grupo.get(i);
      if (caixa.getAttribute("id") === id) return { grupo, i, caixa };
      const achado = caixa.length > 1 && naArvore(id, caixa.get(1));
      if (achado) return achado;
    }
  };
  doc.transact(() => {
    for (const { acao, bloco, texto, feito, id } of mudancas) {
      const a = naLista(bloco), b = naArvore(bloco);
      if (!a || !b) throw new Error(`Não existe o bloco "${bloco}" neste documento. Leia de novo com ler_documento.`);
      const atual = a.irmaos[a.i];
      if (acao === "apagar") {
        a.irmaos.splice(a.i, 1);
        b.grupo.delete(b.i, 1);
        // O editor não abre um grupo sem nenhum bloco.
        if (!b.grupo.length) {
          if (b.grupo === raiz.get(0)) {
            const linha = { id: crypto.randomUUID(), type: "paragraph", props: {}, content: [], children: [] };
            lista.push(linha);
            b.grupo.insert(0, [caixaDo(linha)]);
          } else b.grupo.parent.delete(1, 1);
        }
        continue;
      }
      if (acao === "marcar") {
        if (atual.type !== "checkListItem") throw new Error(`O bloco "${bloco}" não é uma tarefa.`);
        atual.props = { ...atual.props, checked: feito };
        b.caixa.get(0).setAttribute("checked", feito);
        continue;
      }
      let novos = blocosDe(texto, id);
      if (!novos.length) throw new Error("Escreva o texto novo, ou use apagar.");
      if (acao === "trocar") {
        const { primeiro, resto } = trocaDe(novos);
        novos = resto;
        // O mesmo id mantém os comentários presos e os itens de dentro.
        a.irmaos[a.i] = { ...primeiro, id: atual.id, children: atual.children ?? [] };
        b.caixa.delete(0, 1);
        b.caixa.insert(0, [corpoDe(primeiro)]);
      }
      const onde = acao === "inserir_antes" ? 0 : 1;
      a.irmaos.splice(a.i + onde, 0, ...novos);
      if (novos.length) b.grupo.insert(b.i + onde, novos.map(caixaDo));
    }
  });
  return { estado: fechar(doc), blocos: lista };
}

const emLinha = (partes) =>
  typeof partes === "string" ? partes : (Array.isArray(partes) ? partes : (partes?.content ?? [])).map((c) => c.text ?? emLinha(c.content)).join("");
const proprio = (b) =>
  b.content?.rows ? b.content.rows.map((r) => r.cells.map(emLinha).join(" · ")).join("\n") : emLinha(b.content ?? []);
export const textoDe = (blocos) => blocos.flatMap((b) => [proprio(b), textoDe(b.children ?? [])]).filter(Boolean).join("\n");
/** O documento com o id de cada bloco, para mudar um pedaço. */
export const roteiro = (blocos, nivel = 0) =>
  blocos.flatMap((b) => [
    { id: b.id, tipo: b.type, ...(nivel && { nivel }), texto: proprio(b) || b.props?.texto || "", ...(b.type === "checkListItem" && { feito: Boolean(b.props?.checked) }), ...(b.type === "heading" && { titulo: b.props?.level }) },
    ...roteiro(b.children ?? [], nivel + 1),
  ]);
