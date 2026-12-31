import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  insertOrUpdateBlockForSlashMenu,
  SideMenuExtension,
  SuggestionMenu,
} from "@blocknote/core/extensions";
import {
  BasicTextStyleButton,
  BlockColorsItem,
  BlockTypeSelect,
  ColorStyleButton,
  CreateLinkButton,
  DragHandleMenu,
  FileCaptionButton,
  FileDeleteButton,
  FileDownloadButton,
  FileRenameButton,
  FileReplaceButton,
  FormattingToolbar,
  RemoveBlockItem,
  SideMenu,
  TableCellMergeButton,
  TableColumnHeaderItem,
  TableRowHeaderItem,
  useBlockNoteEditor,
  useComponentsContext,
  useEditorDOMElement,
  useEditorState,
  useExtension,
  useExtensionState,
  usePortalElement,
  type SideMenuProps,
  type SuggestionMenuProps,
} from "@blocknote/react";
import {
  ChevronRight,
  Code,
  Copy,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  Image,
  Info,
  List,
  ListChecks,
  ListCollapse,
  ListOrdered,
  MessageCircle,
  Minus,
  Palette,
  Repeat2,
  Table,
  TextQuote,
  Trash2,
  Type,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import { documentSchema, type DocumentEditor } from "./documentBlocks";
import { diagramFromText } from "./lib/diagram";
import { putDiagram, showElements } from "./lib/diagramScene";
import { BlockAuthors } from "./DocumentPeople";
import { copyOf } from "./lib/shortcuts";
import { useStudio } from "./studioContext";

/** Starts a conversation about the selected text, or about a whole block. */
export const CommentContext = createContext<(block?: string) => void>(() => {});

export type NewBlock = Parameters<DocumentEditor["insertBlocks"]>[0][number];
export interface SlashItem {
  /** Only needed where two items may have the same title. */
  id?: string;
  title: string;
  icon?: LucideIcon;
  /** A face in place of the icon. */
  lead?: ReactNode;
  /** What to type for the same result, or a short explanation. */
  hint?: string;
  aliases?: string[];
  group?: string;
  /** Only shows up in the search. */
  rare?: boolean;
  onItemClick: () => void;
}

export function textItems(editor: DocumentEditor): SlashItem[] {
  const put = (block: NewBlock) => () => {
    insertOrUpdateBlockForSlashMenu(editor, block);
  };
  const heading = (level: 1 | 2 | 3 | 4, isToggleable = false) =>
    put({ type: "heading", props: { level, isToggleable } });
  const table = put({
    type: "table",
    content: {
      type: "tableContent",
      headerRows: 1,
      rows: [
        { cells: ["", "", ""] },
        { cells: ["", "", ""] },
        { cells: ["", "", ""] },
      ],
    },
  });
  const group = (name: string, items: SlashItem[]) =>
    items.map((item) => ({ ...item, group: name }));
  return [
    ...group("Texto", [
      {
        title: "Texto",
        icon: Type,
        aliases: ["parágrafo", "normal", "p"],
        onItemClick: put({ type: "paragraph" }),
      },
      {
        title: "Título grande",
        icon: Heading1,
        hint: "#",
        aliases: ["título 1", "h1", "cabeçalho"],
        onItemClick: heading(1),
      },
      {
        title: "Título médio",
        icon: Heading2,
        hint: "##",
        aliases: ["título 2", "h2", "subtítulo", "cabeçalho"],
        onItemClick: heading(2),
      },
      {
        title: "Título pequeno",
        icon: Heading3,
        hint: "###",
        aliases: ["título 3", "h3", "subtítulo", "cabeçalho"],
        onItemClick: heading(3),
      },
      {
        title: "Título mínimo",
        icon: Heading4,
        hint: "####",
        aliases: ["título 4", "h4", "subtítulo"],
        rare: true,
        onItemClick: heading(4),
      },
      {
        title: "Citação",
        icon: TextQuote,
        hint: '"',
        aliases: ["quote", "aspas", "trecho"],
        onItemClick: put({ type: "quote" }),
      },
      {
        title: "Aviso",
        icon: Info,
        aliases: ["destaque", "nota", "atenção", "callout", "importante"],
        onItemClick: put({ type: "quote", props: { backgroundColor: "gray" } }),
      },
    ]),
    ...group("Listas", [
      {
        title: "Lista",
        icon: List,
        hint: "-",
        aliases: ["marcadores", "tópicos", "bullet", "ul"],
        onItemClick: put({ type: "bulletListItem" }),
      },
      {
        title: "Lista numerada",
        icon: ListOrdered,
        hint: "1.",
        aliases: ["números", "passos", "ordenada", "ol"],
        onItemClick: put({ type: "numberedListItem" }),
      },
      {
        title: "Tarefas",
        icon: ListChecks,
        hint: "[ ]",
        aliases: ["lista de tarefas", "checklist", "afazeres", "todo", "caixa"],
        onItemClick: put({ type: "checkListItem" }),
      },
      {
        title: "Dobrável",
        icon: ListCollapse,
        hint: ">",
        aliases: ["lista dobrável", "expansível", "esconder", "toggle"],
        onItemClick: put({ type: "toggleListItem" }),
      },
      ...([1, 2, 3] as const).map((level) => ({
        title: `Título ${["grande", "médio", "pequeno"][level - 1]} dobrável`,
        icon: ChevronRight,
        aliases: ["dobrável", "expansível", "toggle"],
        rare: true,
        onItemClick: heading(level, true),
      })),
    ]),
    ...group("Inserir", [
      {
        title: "Imagem",
        icon: Image,
        aliases: ["foto", "figura", "enviar", "upload"],
        onItemClick: put({ type: "image" }),
      },
      {
        title: "Tabela",
        icon: Table,
        aliases: ["planilha", "grade"],
        onItemClick: table,
      },
      {
        title: "Código",
        icon: Code,
        hint: "```",
        aliases: ["programação", "bloco de código", "code"],
        onItemClick: put({ type: "codeBlock" }),
      },
      {
        title: "Linha divisória",
        icon: Minus,
        hint: "---",
        aliases: ["separador", "divisor", "hr"],
        onItemClick: put({ type: "divider" }),
      },
    ]),
  ];
}

/** One highlight only: the arrows and the mouse move the same one. */
export function SlashMenu({
  items,
  onItemClick,
}: SuggestionMenuProps<SlashItem>) {
  const editor = useEditorDOMElement();
  const { closeMenu } = useExtension(SuggestionMenu);
  const list = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [shown, setShown] = useState(items);
  if (shown !== items) {
    setShown(items);
    setActive(0);
  }
  useEffect(() => {
    const move = (to: number) => {
      const next = (to + items.length) % items.length;
      setActive(next);
      const option = list.current?.querySelectorAll("[role=option]")[next];
      // The first one brings its group name along.
      if (next === 0) list.current?.scrollTo({ top: 0 });
      else option?.scrollIntoView({ block: "nearest" });
    };
    const key = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === "Escape") closeMenu();
      else if (!items.length) return;
      else if (event.key === "ArrowDown") move(active + 1);
      else if (event.key === "ArrowUp") move(active - 1);
      else if (
        event.key === "Enter" ||
        (event.key === "Tab" && !event.shiftKey)
      )
        onItemClick?.(items[active]);
      else return;
      event.preventDefault();
      event.stopPropagation();
    };
    // Before the editor and before the library's own handler.
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [items, active, onItemClick, closeMenu]);
  useEffect(() => {
    editor?.setAttribute("aria-activedescendant", `doc-option-${active}`);
    return () => editor?.removeAttribute("aria-activedescendant");
  }, [editor, active]);
  return (
    <div
      id="bn-suggestion-menu"
      className="doc-menu"
      role="listbox"
      aria-label="Blocos"
      ref={list}
    >
      {items.map((item, index) => (
        <div key={item.id ?? item.title} role="presentation">
          {item.group && item.group !== items[index - 1]?.group && (
            <p>{item.group}</p>
          )}
          <div
            id={`doc-option-${index}`}
            role="option"
            aria-selected={index === active}
            onPointerMove={() => index !== active && setActive(index)}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onItemClick?.(item)}
          >
            {item.icon ? (
              <item.icon size={17} strokeWidth={1.7} aria-hidden="true" />
            ) : (
              item.lead
            )}
            <span>{item.title}</span>
            {item.hint && <small>{item.hint}</small>}
          </div>
        </div>
      ))}
      {!items.length && <p>Nada com esse nome</p>}
    </div>
  );
}

const types: {
  name: string;
  type: string;
  props?: Record<string, boolean | number>;
  icon: LucideIcon;
}[] = [
  { name: "Texto", type: "paragraph", icon: Type },
  {
    name: "Título grande",
    type: "heading",
    props: { level: 1, isToggleable: false },
    icon: Heading1,
  },
  {
    name: "Título médio",
    type: "heading",
    props: { level: 2, isToggleable: false },
    icon: Heading2,
  },
  {
    name: "Título pequeno",
    type: "heading",
    props: { level: 3, isToggleable: false },
    icon: Heading3,
  },
  { name: "Lista", type: "bulletListItem", icon: List },
  { name: "Lista numerada", type: "numberedListItem", icon: ListOrdered },
  { name: "Tarefas", type: "checkListItem", icon: ListChecks },
  { name: "Dobrável", type: "toggleListItem", icon: ListCollapse },
  { name: "Citação", type: "quote", icon: TextQuote },
];

/** Stays the same component while the page updates: an open link or color
 *  form would close if this were created again on every render. */
export function TextToolbar() {
  return (
    <FormattingToolbar>
      <BlockTypeSelect
        items={
          types as unknown as Parameters<typeof BlockTypeSelect>[0]["items"]
        }
      />
      <TableCellMergeButton />
      <FileCaptionButton />
      <FileReplaceButton />
      <FileRenameButton />
      <FileDownloadButton />
      <FileDeleteButton />
      <i className="doc-gap" />
      <BasicTextStyleButton basicTextStyle="bold" />
      <BasicTextStyleButton basicTextStyle="italic" />
      <BasicTextStyleButton basicTextStyle="underline" />
      <BasicTextStyleButton basicTextStyle="strike" />
      <BasicTextStyleButton basicTextStyle="code" />
      <ColorStyleButton />
      <CreateLinkButton />
      <i className="doc-gap" />
      <TextActions />
    </FormattingToolbar>
  );
}

function TextActions() {
  const { api, mode, setMode } = useStudio();
  const comment = useContext(CommentContext);
  const Button = useComponentsContext()!.FormattingToolbar.Button;
  const editor = useBlockNoteEditor(documentSchema);
  const text = useEditorState({
    editor,
    selector: ({ editor }) => editor.getSelectedText().trim(),
  });
  if (!text) return null;
  return (
    <>
      <Button
        className="bn-button"
        mainTooltip="Comentar este trecho"
        label="Comentar"
        onClick={() => comment()}
      >
        <MessageCircle size={16} strokeWidth={1.7} aria-hidden="true" />
        <span className="doc-word">Comentar</span>
      </Button>
      <Button
        className="bn-button"
        mainTooltip="Vira caixas e setas no quadro"
        label="Virar desenho"
        isDisabled={!api}
        onClick={() => {
          if (!api) return;
          if (mode === "documento") setMode("dividido");
          void putDiagram(
            api,
            diagramFromText(text),
            `d${crypto.randomUUID().slice(0, 8)}`,
            { select: true },
          ).then((elements) => showElements(api, elements));
        }}
      >
        <Workflow size={16} strokeWidth={1.7} aria-hidden="true" />
        <span className="doc-word">Virar desenho</span>
      </Button>
    </>
  );
}

/** The type of a block that already has words. */
function TurnInto() {
  const { Menu } = useComponentsContext()!.Generic;
  const editor = useBlockNoteEditor(documentSchema);
  const portalElement = usePortalElement();
  const block = useExtensionState(SideMenuExtension, {
    editor,
    selector: (state) => (state ? editor.getBlock(state.blockId) : undefined),
  });
  if (!block || !Array.isArray(block.content)) return null;
  const now = block.props as Record<string, unknown>;
  return (
    <Menu.Root position="right" sub portalElement={portalElement}>
      <Menu.Trigger sub>
        <Menu.Item className="bn-menu-item" subTrigger>
          <Labelled icon={Repeat2}>Transformar em</Labelled>
        </Menu.Item>
      </Menu.Trigger>
      <Menu.Dropdown sub className="bn-menu-dropdown">
        {types.map(({ name, type, props = {}, icon }) => (
          <Menu.Item
            key={name}
            className="bn-menu-item"
            checked={
              block.type === type &&
              Object.entries(props).every(([key, value]) => now[key] === value)
            }
            onClick={() => {
              editor.updateBlock(block.id, { type, props } as NewBlock);
              editor.setTextCursorPosition(block.id, "end");
              editor.focus();
            }}
          >
            <Labelled icon={icon}>{name}</Labelled>
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu.Root>
  );
}

function DuplicateItem() {
  const Item = useComponentsContext()!.Generic.Menu.Item;
  const editor = useBlockNoteEditor(documentSchema);
  const block = useExtensionState(SideMenuExtension, {
    editor,
    selector: (state) => (state ? editor.getBlock(state.blockId) : undefined),
  });
  if (!block) return null;
  return (
    <Item
      className="bn-menu-item"
      onClick={() => {
        editor.insertBlocks([copyOf(block)], block, "after");
      }}
    >
      <Labelled icon={Copy}>Duplicar</Labelled>
    </Item>
  );
}
function CommentItem() {
  const Item = useComponentsContext()!.Generic.Menu.Item;
  const comment = useContext(CommentContext);
  const editor = useBlockNoteEditor(documentSchema);
  const id = useExtensionState(SideMenuExtension, {
    editor,
    selector: (state) => state?.blockId,
  });
  if (!id) return null;
  return (
    // The menu gives the focus back when it closes; the field asks for it later.
    <Item
      className="bn-menu-item"
      onClick={() => setTimeout(() => comment(id), 60)}
    >
      <Labelled icon={MessageCircle}>Comentar</Labelled>
    </Item>
  );
}
const Labelled = ({
  icon: Icon,
  children,
}: {
  icon: LucideIcon;
  children: ReactNode;
}) => (
  <span className="doc-label">
    <Icon size={16} strokeWidth={1.7} aria-hidden="true" />
    {children}
  </span>
);
function BlockMenu() {
  return (
    <DragHandleMenu>
      <CommentItem />
      <TurnInto />
      <DuplicateItem />
      <BlockColorsItem>
        <Labelled icon={Palette}>Cores</Labelled>
      </BlockColorsItem>
      <TableRowHeaderItem>Primeira linha é título</TableRowHeaderItem>
      <TableColumnHeaderItem>Primeira coluna é título</TableColumnHeaderItem>
      <RemoveBlockItem>
        <Labelled icon={Trash2}>Excluir</Labelled>
      </RemoveBlockItem>
      <BlockAuthors />
    </DragHandleMenu>
  );
}
export const BlockHandle = (props: SideMenuProps) => (
  <SideMenu {...props} dragHandleMenu={BlockMenu} />
);

/** Centers the handle on the first line, whatever the size of the letters. */
export const handlePosition = {
  useFloatingOptions: {
    middleware: [
      {
        name: "primeiraLinha",
        fn: ({
          x,
          rects,
          elements,
        }: {
          x: number;
          rects: { reference: { y: number }; floating: { height: number } };
          elements: { reference: unknown };
        }) => {
          const reference = elements.reference as {
            contextElement?: Element;
          } & Partial<Element>;
          const block = reference.contextElement ?? (reference as Element);
          const content = block.querySelector?.(".bn-block-content");
          const line = content?.querySelector(".bn-inline-content") ?? content;
          if (!content || !line) return {};
          const style = getComputedStyle(line);
          const height =
            line === content
              ? rects.floating.height
              : parseFloat(style.lineHeight) || rects.floating.height;
          return {
            x: x - 4,
            y:
              rects.reference.y +
              line.getBoundingClientRect().top -
              block.getBoundingClientRect().top +
              (height - rects.floating.height) / 2,
          };
        },
      },
    ],
  },
};
