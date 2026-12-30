import type { DocumentEditor } from "../documentBlocks";
import { blocosDe, trocaDe, type Bloco } from "../../mcp/markdown.mjs";
import type { Proposal, TextEdit } from "./ai";
import { neat } from "./live";

type Partial = Parameters<DocumentEditor["insertBlocks"]>[0][number];
type Block = DocumentEditor["document"][number];
type Edit = { id: string; bloco?: string; feito?: boolean } & {
  acao: TextEdit["acao"] | "fim";
};
/** One stretch Otto writes or changes, and what is needed to undo it. */
export interface Run {
  edit: Edit;
  target: string;
  shown: number;
  /** Blocks as they were last asked for, not as someone may have left them. */
  made: Bloco[];
  whole: boolean;
  before?: { block: Block; after?: string };
}
const pace = 40;
const partial = (block: object) => block as Partial;

/** Types into the document what Otto is still writing, block by block. */
export class DocWriter {
  private editor: DocumentEditor | null = null;
  private onMove: (block: string | null) => void = () => {};
  private timer: ReturnType<typeof setInterval> | undefined;
  private ending = false;
  private waiting: (() => void)[] = [];
  private arrived: (() => void)[] = [];
  constructor(readonly runs: Run[] = []) {}

  /** The document opened: from here on the words have where to go. */
  attach(editor: DocumentEditor, onMove: (block: string | null) => void) {
    this.editor = editor;
    this.onMove = onMove;
    this.arrived.splice(0).forEach((fn) => fn());
    this.start();
    return () => {
      clearInterval(this.timer);
      this.timer = undefined;
      this.editor = null;
    };
  }
  write(id: string, { documento, blocos = [] }: Proposal) {
    const wanted: [Edit, string][] = [
      ...(documento
        ? [[{ id, acao: "fim" }, documento] as [Edit, string]]
        : []),
      ...blocos.map((edit): [Edit, string] => [
        edit,
        "texto" in edit ? edit.texto : "",
      ]),
    ];
    for (const [edit, target] of wanted) {
      const run = this.runs.find((item) => item.edit.id === edit.id);
      if (!run)
        this.runs.push({ edit, target, shown: 0, made: [], whole: false });
      else if (run.target !== target) {
        if (!target.startsWith(run.target.slice(0, run.shown)))
          run.shown = Math.min(run.shown, target.length);
        run.target = target;
        run.whole = false;
      }
    }
    // What was announced and did not happen goes away.
    for (const run of this.runs)
      if (run.target && !wanted.some(([edit]) => edit.id === run.edit.id)) {
        run.target = "";
        run.shown = 0;
        run.whole = false;
      }
    this.start();
  }
  /** Resolves when everything is on the page. */
  finish() {
    this.ending = true;
    for (const run of this.runs) if (run.target) run.whole = false;
    this.start();
    return new Promise<void>((resolve) => {
      this.waiting.push(resolve);
      if (this.editor) this.tick();
    });
  }
  private start() {
    if (this.editor) this.timer ??= setInterval(() => this.tick(), pace);
  }
  private tick() {
    const editor = this.editor;
    if (!editor) return;
    const run = this.runs.find((item) => !item.whole);
    if (!run) {
      clearInterval(this.timer);
      this.timer = undefined;
      if (!this.ending) return;
      this.waiting.splice(0).forEach((fn) => fn());
      return;
    }
    if (run.edit.acao === "apagar" || run.edit.acao === "marcar") {
      this.change(editor, run);
      run.whole = true;
      return;
    }
    // The page was reloaded: what is already there is not typed again.
    if (!run.shown && editor.getBlock(`${run.edit.id}-0`))
      run.shown = run.target.length;
    const left = run.target.length - run.shown;
    run.shown += Math.min(
      left,
      Math.max(2, Math.ceil(left / (this.ending ? 14 : 24))),
    );
    // Half of an emoji is not a letter.
    if (/[\uD800-\uDBFF]$/.test(run.target.slice(0, run.shown))) run.shown++;
    const all = run.shown >= run.target.length;
    // The last words may still grow: they only close at the end.
    const text = run.target.slice(0, run.shown);
    this.put(
      editor,
      run,
      blocosDe(all && this.ending ? text : neat(text), run.edit.id),
    );
    run.whole = all;
  }

  private change(editor: DocumentEditor, run: Run) {
    const block = editor.getBlock(run.edit.bloco!);
    if (!block || run.before) return;
    run.before = {
      block: structuredClone(block),
      after: editor.getPrevBlock(block)?.id,
    };
    if (run.edit.acao === "marcar")
      editor.updateBlock(
        block,
        partial({ props: { checked: run.edit.feito } }),
      );
    else this.remove(editor, [block.id]);
    this.onMove(run.edit.acao === "marcar" ? block.id : null);
  }
  private remove(editor: DocumentEditor, ids: string[]) {
    const found = ids.filter((id) => editor.getBlock(id));
    if (!found.length) return;
    // The editor always keeps one block.
    const all = editor.document.every((block) => found.includes(block.id));
    if (all) editor.replaceBlocks(found, [{ type: "paragraph" }]);
    else editor.removeBlocks(found);
  }

  private put(editor: DocumentEditor, run: Run, blocks: Bloco[]) {
    const { acao, bloco } = run.edit;
    if (acao !== "fim" && !editor.getBlock(bloco!)) return;
    let last = acao === "inserir_depois" ? bloco! : "";
    let wanted = blocks;
    if (acao === "trocar") {
      last = bloco!;
      const target = editor.getBlock(bloco!)!;
      if (!blocks.length) {
        if (run.before) this.restore(editor, run);
        wanted = [];
      } else {
        run.before ??= { block: structuredClone(target) };
        const { primeiro, resto } = trocaDe(blocks);
        const { type, props, content } = primeiro;
        const next = JSON.stringify([type, props, content]);
        const { type: was, props: had, content: held } = run.made[0] ?? {};
        if (next !== JSON.stringify([was, had, held]))
          editor.updateBlock(target, partial({ type, props, content }));
        wanted = resto;
      }
    }
    const known = new Map(run.made.map((block) => [block.id, block]));
    for (const block of wanted) {
      const old = known.get(block.id);
      const here = editor.getBlock(block.id);
      if (here) {
        if (!old || JSON.stringify(old) !== JSON.stringify(block)) {
          const { children, type, props, content } = block;
          const own = { type, props, content };
          const nested =
            JSON.stringify(old?.children ?? []) !== JSON.stringify(children);
          editor.updateBlock(
            here,
            partial(nested ? { ...own, children } : own),
          );
        }
      } else if (old)
        continue; // Someone erased it while Otto was writing.
      else if (last && editor.getBlock(last))
        editor.insertBlocks([partial(block)], last, "after");
      else if (acao === "inserir_antes")
        editor.insertBlocks([partial(block)], bloco!, "before");
      else {
        const end = editor.document.at(-1)!;
        const empty =
          end.type === "paragraph" && !(end.content as unknown[]).length;
        editor.insertBlocks([partial(block)], end, empty ? "before" : "after");
      }
      last = block.id;
    }
    const stays = new Set(wanted.map((block) => block.id));
    this.remove(
      editor,
      run.made.flatMap(({ id }) => (stays.has(id) || id === bloco ? [] : [id])),
    );
    run.made =
      acao === "trocar" && blocks.length
        ? [{ ...trocaDe(blocks).primeiro, id: bloco!, children: [] }, ...wanted]
        : wanted;
    if (blocks.length) this.onMove(last);
  }
  private restore(editor: DocumentEditor, run: Run) {
    const { type, props, content } = run.before!.block;
    if (editor.getBlock(run.edit.bloco!))
      editor.updateBlock(run.edit.bloco!, partial({ type, props, content }));
  }

  /** Takes back everything, in the opposite order. */
  async undo() {
    if (!this.editor)
      await new Promise<void>((resolve) => this.arrived.push(resolve));
    const editor = this.editor!;
    clearInterval(this.timer);
    this.timer = undefined;
    for (const run of this.runs.toReversed()) {
      const { acao, bloco } = run.edit;
      if (acao === "apagar" && run.before && !editor.getBlock(bloco!)) {
        const { block, after } = run.before;
        if (after && editor.getBlock(after))
          editor.insertBlocks([block as Partial], after, "after");
        else
          editor.insertBlocks([block as Partial], editor.document[0], "before");
      } else if (run.before && acao !== "apagar") this.restore(editor, run);
      this.remove(
        editor,
        run.made.flatMap(({ id }) => (id === bloco ? [] : [id])),
      );
    }
    this.onMove(null);
  }
}
