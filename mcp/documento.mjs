import { randomUUID } from "node:crypto";
import * as Y from "yjs";

const MARCAS = /\*\*(.+?)\*\*|`(.+?)`|(?<![*\w])\*(.+?)\*(?!\w)/g;
function trechos(texto) {
  const saida = [];
  let fim = 0;
  for (const m of texto.matchAll(MARCAS)) {
    if (m.index > fim) saida.push({ type: "text", text: texto.slice(fim, m.index), styles: {} });
    const estilo = m[1] ? "bold" : m[2] ? "code" : "italic";
    saida.push({ type: "text", text: m[1] ?? m[2] ?? m[3], styles: { [estilo]: true } });
    fim = m.index + m[0].length;
  }
  if (fim < texto.length) saida.push({ type: "text", text: texto.slice(fim), styles: {} });
  return saida;
}

/** Markdown simples: títulos, listas, tarefas, citação, código e parágrafos. */
export function blocosDe(markdown) {
  const blocos = [];
  const por = (type, texto, props = {}) =>
    blocos.push({ id: randomUUID(), type, props, content: type === "codeBlock" ? [{ type: "text", text: texto, styles: {} }] : trechos(texto), children: [] });
  let codigo;
  for (const linha of markdown.replace(/\r/g, "").split("\n")) {
    if (/^```/.test(linha)) {
      if (codigo) por("codeBlock", codigo.linhas.join("\n"), { language: codigo.lingua });
      codigo = codigo ? undefined : { lingua: linha.slice(3).trim() || "text", linhas: [] };
      continue;
    }
    if (codigo) {
      codigo.linhas.push(linha);
      continue;
    }
    let m;
    if (!linha.trim()) continue;
    else if ((m = linha.match(/^(#{1,3})\s+(.+)/))) por("heading", m[2], { level: m[1].length });
    else if ((m = linha.match(/^\s*[-*]\s+\[( |x)\]\s+(.+)/i))) por("checkListItem", m[2], { checked: m[1] !== " " });
    else if ((m = linha.match(/^\s*[-*•]\s+(.+)/))) por("bulletListItem", m[1]);
    else if ((m = linha.match(/^\s*\d+[.)]\s+(.+)/))) por("numberedListItem", m[1]);
    else if ((m = linha.match(/^>\s?(.+)/))) por("quote", m[1]);
    else por("paragraph", linha.trim());
  }
  if (codigo) por("codeBlock", codigo.linhas.join("\n"), { language: codigo.lingua });
  return blocos;
}

/** Acrescenta ao fim do documento sem tocar no que já está escrito. */
export function acrescentar(estado, blocos) {
  const doc = new Y.Doc();
  if (estado) Y.applyUpdate(doc, Buffer.from(estado, "base64"));
  const raiz = doc.getXmlFragment("documento");
  doc.transact(() => {
    if (!raiz.length) raiz.insert(0, [new Y.XmlElement("blockGroup")]);
    const grupo = raiz.get(0);
    // Depois de tudo, mas antes da linha vazia que o editor deixa no fim.
    const ultimo = grupo.length && grupo.get(grupo.length - 1);
    const vazio = ultimo && ultimo.length === 1 && ultimo.get(0).nodeName === "paragraph" && !ultimo.get(0).toString().replace(/<[^>]+>/g, "");
    grupo.insert(
      vazio ? grupo.length - 1 : grupo.length,
      blocos.map((bloco) => {
        const caixa = new Y.XmlElement("blockContainer");
        caixa.setAttribute("id", bloco.id);
        const corpo = new Y.XmlElement(bloco.type);
        for (const [nome, valor] of Object.entries(bloco.props)) corpo.setAttribute(nome, valor);
        const texto = new Y.XmlText();
        let i = 0;
        for (const { text, styles } of bloco.content) {
          texto.insert(i, text, Object.fromEntries(Object.keys(styles).map((s) => [s, {}])));
          i += text.length;
        }
        corpo.insert(0, [texto]);
        caixa.insert(0, [corpo]);
        return caixa;
      }),
    );
  });
  return Buffer.from(Y.encodeStateAsUpdate(doc)).toString("base64");
}
export const textoDe = (blocos) => blocos.map((b) => b.content.map((c) => c.text).join("")).join("\n");
