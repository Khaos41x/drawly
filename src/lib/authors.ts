import * as Y from "yjs";

/** Who opened a writing session, and when. */
type Session = { pessoa: string; em: number };
/** Text that changed place in someone's hands but was written by another. */
type Inherited = { tamanho: number; pessoa: string; em: number };
/** Without `person`, the text is older than this record. */
export type Author = { person?: string; at: number };
export type Run = Author & { from: number; to: number };

const unknown: Author = { at: 0 };
const same = (a: Author, b: Author) => a.person === b.person && a.at === b.at;

/**
 * Who wrote each letter. Yjs already keeps which session typed it; here we only
 * keep whose session it was, in a map beside the text. The text itself does not
 * change, and a version of the app that does not know the map ignores it.
 */
export class Authors {
  private readonly sessions: Y.Map<Session>;
  private readonly inherited: Y.Map<Inherited>;
  private index: Map<
    number,
    (Author & { clock: number; end: number })[]
  > | null = null;

  constructor(
    private readonly doc: Y.Doc,
    private readonly fragment: Y.XmlFragment,
    private readonly userId: string,
  ) {
    this.sessions = doc.getMap("autores");
    this.inherited = doc.getMap("autores-herdados");
    this.inherited.observe(() => (this.index = null));
    doc.on("afterTransaction", this.record);
  }

  private of(client: number, clock: number): Author {
    if (!this.index) {
      this.index = new Map();
      for (const [key, value] of this.inherited) {
        const [owner, start] = key.split(":").map(Number);
        const list = this.index.get(owner) ?? [];
        this.index.set(owner, list);
        list.push({
          clock: start,
          end: start + value.tamanho,
          person: value.pessoa || undefined,
          at: value.em,
        });
      }
    }
    const moved = this.index
      .get(client)
      ?.find((item) => clock >= item.clock && clock < item.end);
    if (moved) return moved;
    const session = this.sessions.get(String(client));
    return session ? { person: session.pessoa, at: session.em } : unknown;
  }
  private each(item: Y.Item): Author[] {
    return Array.from({ length: item.length }, (_, i) =>
      this.of(item.id.client, item.id.clock + i),
    );
  }

  /** Splitting, moving or changing the type of a block writes its text again.
   *  The words still belong to whoever wrote them. */
  private record = (transaction: Y.Transaction) => {
    const client = this.doc.clientID;
    const from = transaction.beforeState.get(client) ?? 0;
    const to = transaction.afterState.get(client) ?? 0;
    if (!transaction.local || transaction.origin === this || to <= from) return;
    const written = structs(this.doc, client, from, to).filter(isText);
    if (!written.length) return;

    const moved: [number, Author[]][] = [];
    if (transaction.origin instanceof Y.UndoManager)
      moved.push(...this.redone(client, from, to));
    else if (transaction.deleteSet.clients.size) {
      const lost = this.lost(transaction);
      for (const item of written) {
        const text = item.content.str;
        const source = lost.find(
          (old) =>
            old.text === text ||
            (text.trim().length > 1 && old.text.includes(text)),
        );
        if (!source) continue;
        const at = source.text.endsWith(text)
          ? source.text.length - text.length
          : source.text.indexOf(text);
        moved.push([item.id.clock, source.authors.slice(at, at + text.length)]);
      }
    }
    const known = this.sessions.has(String(client));
    const foreign = moved.flatMap(([clock, authors]) =>
      group(authors)
        .filter(([author]) => author.person !== this.userId)
        .map(([author, start, end]) => ({
          clock: clock + start,
          author,
          size: end - start,
        })),
    );
    if (known && !foreign.length) return;
    this.doc.transact(() => {
      if (!known)
        this.sessions.set(String(client), {
          pessoa: this.userId,
          em: Date.now(),
        });
      for (const { clock, author, size } of foreign)
        this.inherited.set(`${client}:${clock}`, {
          tamanho: size,
          pessoa: author.person ?? "",
          em: author.at,
        });
    }, this);
  };
  /** What this change erased, in reading order, with the author of each letter. */
  private lost(transaction: Y.Transaction) {
    const parents = new Set<Y.AbstractType<unknown>>();
    for (const [client, ranges] of transaction.deleteSet.clients)
      for (const { clock, len } of ranges)
        for (const item of structs(this.doc, client, clock, clock + len))
          if (isText(item)) parents.add(item.parent as Y.AbstractType<unknown>);
    return [...parents].map((parent) => {
      let text = "";
      const authors: Author[] = [];
      for (let item = parent._start; item; item = item.right)
        if (isText(item) && Y.isDeleted(transaction.deleteSet, item.id)) {
          text += item.content.str;
          authors.push(...this.each(item));
        }
      return { text, authors };
    });
  }
  /** Undo brings a deleted text back as a new one, linked to the old. */
  private redone(client: number, from: number, to: number) {
    const found: [number, Author[]][] = [];
    for (const list of this.doc.store.clients.values())
      for (const item of list)
        if (
          isText(item) &&
          item.redone?.client === client &&
          item.redone.clock >= from &&
          item.redone.clock < to
        )
          found.push([item.redone.clock, this.each(item)]);
    return found;
  }

  /** The written text, in positions of the editor. */
  runs(isLeaf: (name: string) => boolean): Run[] {
    const runs: Run[] = [];
    const walk = (parent: Y.XmlFragment | Y.XmlElement, start: number) => {
      let at = start;
      for (const child of parent.toArray()) {
        if (child instanceof Y.XmlElement)
          at = isLeaf(child.nodeName) ? at + 1 : walk(child, at + 1) + 1;
        else if (child instanceof Y.XmlText)
          for (let item = child._start; item; item = item.right) {
            if (item.deleted || !item.countable) continue;
            if (isText(item))
              for (const [author, from, to] of group(this.each(item))) {
                const last = runs.at(-1);
                if (last && last.to === at + from && same(last, author))
                  last.to = at + to;
                else
                  runs.push({
                    from: at + from,
                    to: at + to,
                    person: author.person,
                    at: author.at,
                  });
              }
            at += item.length;
          }
      }
      return at;
    };
    walk(this.fragment, 0);
    return runs;
  }
}

type TextItem = Y.Item & { content: Y.ContentString };
const isText = (item: Y.Item | Y.GC | Y.Skip): item is TextItem =>
  item instanceof Y.Item && item.content instanceof Y.ContentString;

function structs(doc: Y.Doc, client: number, from: number, to: number) {
  const list = doc.store.clients.get(client) ?? [];
  const found: (Y.Item | Y.GC)[] = [];
  if (!list.length || to <= from) return found;
  for (
    let i = Y.findIndexSS(list, from);
    i < list.length && list[i].id.clock < to;
    i++
  )
    found.push(list[i]);
  return found;
}
function group(authors: Author[]) {
  const groups: [Author, number, number][] = [];
  authors.forEach((author, index) => {
    const last = groups.at(-1);
    if (last && same(last[0], author)) last[2] = index + 1;
    else groups.push([author, index, index + 1]);
  });
  return groups;
}
