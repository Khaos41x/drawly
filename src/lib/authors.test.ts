import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import { Authors } from "./authors";

/** Two people with the same document, always in sync. */
function pair() {
  const open = (person: string) => {
    const doc = new Y.Doc();
    const fragment = doc.getXmlFragment("documento");
    return { doc, fragment, authors: new Authors(doc, fragment, person) };
  };
  const ana = open("ana");
  const bia = open("bia");
  for (const [from, to] of [
    [ana, bia],
    [bia, ana],
  ])
    from.doc.on("update", (update: Uint8Array, origin: unknown) => {
      if (origin !== "remote") Y.applyUpdate(to.doc, update, "remote");
    });
  return { ana, bia };
}
type Side = ReturnType<typeof pair>["ana"];
const add = ({ fragment }: Side, text: string, name = "paragraph") => {
  const block = new Y.XmlElement(name);
  block.insert(0, [new Y.XmlText(text)]);
  fragment.push([block]);
};
const textAt = ({ fragment }: Side, index: number) =>
  (fragment.get(index) as Y.XmlElement).get(0) as Y.XmlText;
const read = (side: Side) => {
  const letters = side.fragment
    .toArray()
    .map((block) => ` ${(block as Y.XmlElement).get(0).toString()} `)
    .join("");
  return side.authors
    .runs(() => false)
    .map((run) => `${run.person ?? "?"}:${letters.slice(run.from, run.to)}`);
};

describe("quem escreveu", () => {
  it("cada um fica com o seu, dos dois lados", () => {
    const { ana, bia } = pair();
    add(ana, "Camiseta boa");
    textAt(bia, 0).insert(8, " muito");
    for (const side of [ana, bia])
      expect(read(side)).toEqual(["ana:Camiseta", "bia: muito", "ana: boa"]);
  });
  it("dividir o parágrafo de outra pessoa não muda o autor", () => {
    const { ana, bia } = pair();
    add(ana, "Primeira segunda");
    bia.doc.transact(() => {
      textAt(bia, 0).delete(8, 8);
      add(bia, " segunda");
    });
    for (const side of [ana, bia])
      expect(read(side)).toEqual(["ana:Primeira", "ana: segunda"]);
    // E continua valendo quando uma terceira mudança passa por cima.
    ana.doc.transact(() => {
      ana.fragment.delete(1, 1);
      add(ana, " segunda", "heading");
    });
    expect(read(bia)).toEqual(["ana:Primeira", "ana: segunda"]);
  });
  it("mover um trecho de dois autores mantém os dois", () => {
    const { ana, bia } = pair();
    add(ana, "um dois");
    textAt(bia, 0).insert(2, " e meio");
    bia.doc.transact(() => {
      bia.fragment.delete(0, 1);
      add(bia, "um e meio dois");
    });
    expect(read(ana)).toEqual(["ana:um", "bia: e meio", "ana: dois"]);
  });
  it("desfazer devolve o texto ao dono", () => {
    const { ana, bia } = pair();
    add(ana, "Da Ana");
    const undo = new Y.UndoManager(bia.fragment, {
      trackedOrigins: new Set(["editor"]),
    });
    bia.doc.transact(() => bia.fragment.delete(0, 1), "editor");
    expect(read(ana)).toEqual([]);
    undo.undo();
    for (const side of [ana, bia]) expect(read(side)).toEqual(["ana:Da Ana"]);
  });
  it("texto antigo fica sem autor, e abrir não escreve nada", () => {
    const old = new Y.Doc();
    const block = new Y.XmlElement("paragraph");
    block.insert(0, [new Y.XmlText("Antigo")]);
    old.getXmlFragment("documento").push([block]);
    const { ana } = pair();
    let writes = 0;
    ana.doc.on("update", (_, origin) => {
      if (origin !== "remote") writes++;
    });
    Y.applyUpdate(ana.doc, Y.encodeStateAsUpdate(old), "remote");
    expect(read(ana)).toEqual(["?:Antigo"]);
    expect(writes).toBe(0);
    ana.doc.transact(() => {
      ana.fragment.delete(0, 1);
      add(ana, "Antigo", "heading");
    });
    expect(read(ana)).toEqual(["?:Antigo"]);
  });
  it("a autoria sobrevive a salvar e abrir de novo", () => {
    const { ana, bia } = pair();
    add(ana, "Oi");
    textAt(bia, 0).insert(2, " Ana");
    const doc = new Y.Doc();
    const fragment = doc.getXmlFragment("documento");
    Y.applyUpdate(doc, Y.encodeStateAsUpdate(ana.doc), "remote");
    expect(
      read({ doc, fragment, authors: new Authors(doc, fragment, "caio") }),
    ).toEqual(["ana:Oi", "bia: Ana"]);
  });
});
