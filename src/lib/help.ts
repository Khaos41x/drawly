import { fold } from "./search";

export interface Shortcut {
  label: string;
  /** Each one is a way to do it: "Mod+Shift+L". See `keyNames`. */
  keys: string[];
  /** Where a Mac asks for something else. */
  mac?: string[];
  /** Other words people look for. */
  also?: string;
}
export interface ShortcutGroup {
  id: string;
  title: string;
  hint?: string;
  items: Shortcut[];
}
const s = (
  label: string,
  keys: string | string[],
  extra: Omit<Shortcut, "label" | "keys"> = {},
): Shortcut => ({ label, keys: [keys].flat(), ...extra });

/** Every one of these was checked in the code of the app or of its editors. */
export const shortcutGroups: ShortcutGroup[] = [
  {
    id: "ferramentas",
    title: "Ferramentas",
    hint: "Com o quadro em uso, uma tecla troca de ferramenta.",
    items: [
      s("Mover o quadro", "H", { also: "mão arrastar tela" }),
      s("Seleção", ["V", "1"], { also: "selecionar cursor" }),
      s("Retângulo", ["R", "2"], { also: "quadrado caixa" }),
      s("Losango", ["D", "3"], { also: "decisão diamante" }),
      s("Elipse", ["O", "4"], { also: "círculo bola" }),
      s("Seta", ["A", "5"], { also: "flecha ligação" }),
      s("Trocar o tipo da seta", "A", {
        also: "curva reta dobrada cotovelo de novo",
      }),
      s("Linha", ["L", "6"]),
      s("Caneta", ["P", "7"], { also: "lápis desenho livre rabisco" }),
      s("Texto", ["T", "8"], { also: "escrever" }),
      s("Imagem", "9", { also: "foto figura" }),
      s("Borracha", ["E", "0"], { also: "apagar" }),
      s("Nota adesiva", "N", { also: "post-it" }),
      s("Moldura", "F", { also: "frame slide" }),
      s("Rabisco vira forma", "Shift+X", { also: "desenho para forma" }),
      s("Ponteiro de laser", "K", { also: "apresentar" }),
      s("Balde de tinta", "B", { also: "preencher cor" }),
      s("Pegar uma cor da tela", "I", { also: "conta-gotas" }),
      s("Manter a ferramenta depois de usar", "Q", {
        also: "travar cadeado",
      }),
      s("Voltar à seleção", "Esc"),
    ],
  },
  {
    id: "edicao",
    title: "Editar o desenho",
    items: [
      s("Desfazer", "Mod+Z", { also: "voltar" }),
      s("Refazer", ["Mod+Y", "Mod+Shift+Z"], { mac: ["Mod+Shift+Z"] }),
      s("Copiar", "Mod+C"),
      s("Recortar", "Mod+X"),
      s("Colar", "Mod+V"),
      s("Colar só o texto", "Mod+Shift+V", { also: "sem formatação" }),
      s("Duplicar", ["Mod+D", "Alt+arraste"]),
      s("Apagar", ["Delete", "Backspace"], {
        mac: ["Delete"],
        also: "excluir",
      }),
      s("Selecionar tudo", "Mod+A"),
      s("Somar à seleção", "Shift+clique", { also: "várias múltiplas" }),
      s("Selecionar dentro de um grupo", "Mod+clique"),
      s("Mover de pouco em pouco", "Arrows"),
      s("Mover mais rápido", "Shift+Arrows"),
      s("Editar o texto da forma", "Enter", { also: "escrever dentro" }),
      s("Editar os pontos da seta ou da linha", "Mod+Enter"),
      s("Terminar o texto", ["Esc", "Mod+Enter"]),
      s("Recortar a imagem selecionada", ["Enter", "clique duplo"], {
        also: "cortar crop foto",
      }),
      s("Trocar uma forma por outra", "Tab", {
        also: "converter transformar",
      }),
      s("Próxima caixa, já ligada", "Mod+Arrows", {
        also: "fluxograma criar",
      }),
      s("Andar pelas caixas ligadas", "Alt+Arrows", { also: "fluxograma" }),
      s("Soltar a seta sem ligar", "Mod+arraste", { also: "prender" }),
      s("Pôr um link", "Mod+K", { also: "endereço" }),
      s("Limpar o quadro inteiro", "Mod+Delete", { also: "apagar tudo" }),
    ],
  },
  {
    id: "arrumar",
    title: "Arrumar e dar cor",
    items: [
      s("Agrupar", "Mod+G"),
      s("Desagrupar", "Mod+Shift+G", { also: "separar grupo" }),
      s("Travar ou soltar", "Mod+Shift+L", { also: "bloquear cadeado" }),
      s("Trazer para a frente", "Mod+Shift+BracketRight", {
        mac: ["Mod+Alt+BracketRight"],
        also: "camada",
      }),
      s("Mandar para trás", "Mod+Shift+BracketLeft", {
        mac: ["Mod+Alt+BracketLeft"],
        also: "fundo camada",
      }),
      s("Um passo à frente", "Mod+BracketRight", { also: "camada" }),
      s("Um passo atrás", "Mod+BracketLeft", { also: "camada" }),
      s("Alinhar", "Mod+Shift+Arrows", {
        also: "esquerda direita topo base",
      }),
      s("Distribuir na horizontal", "Alt+H", { also: "espaçar" }),
      s("Distribuir na vertical", "Alt+V", { also: "espaçar" }),
      s("Espelhar na horizontal", "Shift+H", { also: "virar inverter" }),
      s("Espelhar na vertical", "Shift+V", { also: "virar inverter" }),
      s("Cor do traço", "S", { also: "contorno" }),
      s("Cor do fundo", "G", { also: "preenchimento" }),
      s("Pegar a cor do traço na tela", "Shift+S", { also: "conta-gotas" }),
      s("Pegar a cor do fundo na tela", "Shift+G", { also: "conta-gotas" }),
      s("Copiar o estilo", "Mod+Alt+C", { also: "formato aparência" }),
      s("Colar o estilo", "Mod+Alt+V", { also: "formato aparência" }),
      s("Escolher a fonte", "Shift+F", { also: "letra" }),
      s("Letra maior", "Mod+Shift+>", { also: "fonte aumentar tamanho" }),
      s("Letra menor", "Mod+Shift+<", { also: "fonte diminuir tamanho" }),
    ],
  },
  {
    id: "vista",
    title: "Andar e ver",
    items: [
      s("Arrastar o quadro", ["Space+arraste", "botão do meio+arraste"], {
        also: "mover tela mão",
      }),
      s("Aproximar", "Mod+Plus", { also: "zoom aumentar" }),
      s("Afastar", "Mod+−", { also: "zoom diminuir" }),
      s("Voltar a 100%", "Mod+0", { also: "zoom" }),
      s("Ver o desenho inteiro", "Shift+1", { also: "zoom caber" }),
      s("Ir até a seleção", "Shift+2", { also: "zoom" }),
      s("Aproximar da seleção", "Shift+3", { also: "zoom" }),
      s("Subir ou descer uma tela", ["PageUp", "PageDown"]),
      s("Ir para os lados", ["Shift+PageUp", "Shift+PageDown"]),
      s("Procurar texto no quadro", "Mod+F", { also: "buscar achar" }),
      s("Grade", "Mod+Quote", { also: "quadriculado linhas" }),
      s("Encaixar nas outras formas", "Alt+S", { also: "guias alinhar" }),
      s("Esconder as barras", "Alt+Z", { also: "modo zen foco" }),
      s("Só olhar, sem mexer", "Alt+R", { also: "visualização leitura" }),
      s("Tema claro ou escuro", "Alt+Shift+D", { also: "modo noturno" }),
      s("Medidas e propriedades", "Alt+Slash", {
        also: "estatísticas tamanho posição",
      }),
    ],
  },
  {
    id: "arquivo",
    title: "Salvar e levar",
    items: [
      s("Salvar agora", "Mod+S", { also: "nuvem gravar" }),
      s("Abrir um arquivo", "Mod+O", { also: "importar" }),
      s("Exportar imagem", "Mod+Shift+E", { also: "png svg baixar" }),
      s("Copiar como PNG", "Shift+Alt+C", { also: "imagem" }),
      s("Buscar em tudo, no Início", "Mod+K", { also: "procurar achar" }),
      s("Esta ajuda, no quadro", "?", { also: "atalhos" }),
    ],
  },
  {
    id: "documento",
    title: "Documento",
    items: [
      s("Escolher um bloco", "/", { also: "menu inserir kanban tabela" }),
      s("Chamar alguém, uma data ou um quadro", "@", {
        also: "mencionar pessoa citar",
      }),
      s("Negrito", "Mod+B"),
      s("Itálico", "Mod+I"),
      s("Sublinhado", "Mod+U"),
      s("Riscado", ["Mod+Shift+S", "Mod+Shift+X"], { also: "tachado" }),
      s("Código", "Mod+E"),
      s("Link", "Mod+K", { also: "endereço" }),
      s("Comentar o trecho ou o bloco", "Mod+Shift+M", { also: "conversa" }),
      s("Ponteiro de laser, sem o cursor no texto", "K", {
        also: "apresentar rabisco apontar",
      }),
      s("Texto comum", "Mod+Shift+0", { also: "parágrafo" }),
      s("Título grande", ["Mod+Shift+1", "#+Space"], {
        mac: ["Mod+Alt+1", "#+Space"],
      }),
      s("Título médio", ["Mod+Shift+2", "##+Space"], {
        mac: ["Mod+Alt+2", "##+Space"],
      }),
      s("Título pequeno", ["Mod+Shift+3", "###+Space"], {
        mac: ["Mod+Alt+3", "###+Space"],
      }),
      s("Tarefa", ["Mod+Shift+4", "[]+Space"], {
        mac: ["Mod+Shift+9", "[]+Space"],
        also: "caixa lista afazeres checklist",
      }),
      s("Marcar a tarefa", "Mod+Enter", { also: "concluir feita" }),
      s("Lista", ["Mod+Shift+5", "-+Space"], {
        mac: ["-+Space"],
        also: "marcadores tópicos",
      }),
      s("Lista numerada", ["Mod+Shift+6", "1.+Space"], { also: "números" }),
      s("Dobrável", ["Mod+Shift+7", ">+Space"], {
        also: "esconder expandir",
      }),
      s("Bloco de código", ["Mod+Shift+8", "```+Space"]),
      s("Citação", '"+Space', { also: "aspas" }),
      s("Linha divisória", "---", { also: "separador" }),
      s("Quebrar a linha no mesmo bloco", "Shift+Enter"),
      s("Pôr dentro do bloco de cima", "Tab", { also: "recuo identar" }),
      s("Tirar de dentro", "Shift+Tab", { also: "recuo" }),
      s("Mover o bloco", ["Mod+Shift+↑", "Mod+Shift+↓"], {
        also: "subir descer",
      }),
      s("Duplicar o bloco", "Mod+D", { also: "copiar" }),
      s("Desfazer", "Mod+Z"),
      s("Refazer", ["Mod+Y", "Mod+Shift+Z"], { mac: ["Mod+Shift+Z"] }),
    ],
  },
  {
    id: "kanban",
    title: "Kanban",
    items: [
      s("Guardar o cartão e escrever outro", "Enter", { also: "novo criar" }),
      s("Linha nova no título do cartão", "Shift+Enter"),
      s("Abrir o cartão focado", "Enter"),
      s("Excluir o cartão focado", "Delete", { also: "apagar" }),
      s("Mudar o nome da coluna", "clique duplo", { also: "renomear" }),
      s("Desistir de arrastar", "Esc", { also: "cancelar mover" }),
    ],
  },
  {
    id: "resto",
    title: "Comentários e o resto",
    items: [
      s("Enviar o comentário", "Enter"),
      s("Linha nova no comentário", "Shift+Enter"),
      s("Chamar alguém no comentário", "@", { also: "mencionar" }),
      s("Enviar o pedido à IA", "Enter", { also: "Otto" }),
      s("Linha nova no pedido", "Shift+Enter", { also: "IA Otto" }),
      s("Resultado na calculadora", ["Enter", "="], { also: "igual conta" }),
      s("Andar na conta", ["←", "→"], { also: "calculadora cursor" }),
      s("Fechar uma janela ou um painel", "Esc", { also: "sair" }),
    ],
  },
];

export const isMac = () => /Mac|iP(hone|ad|od)/.test(navigator.platform);

const common: Record<string, string> = {
  Space: "Espaço",
  Arrows: "Setas",
  Plus: "+",
  PageUp: "Page Up",
  PageDown: "Page Down",
  BracketLeft: "[",
  BracketRight: "]",
  Quote: "'",
  Slash: "/",
};
const windows: Record<string, string> = { Mod: "Ctrl" };
const mac: Record<string, string> = {
  Mod: "⌘",
  Shift: "⇧",
  Alt: "⌥",
  Enter: "↩",
  Delete: "⌫",
  Esc: "esc",
};
/** For who listens to the page. */
const spoken: Record<string, string> = {
  "⌘": "Command",
  "⇧": "Shift",
  "⌥": "Option",
  "↩": "Return",
  "⌫": "Delete",
  "←": "Seta para a esquerda",
  "→": "Seta para a direita",
  "↑": "Seta para cima",
  "↓": "Seta para baixo",
  "+": "Mais",
  "−": "Menos",
};
/** What a mouse does is not a key. */
export const isGesture = (key: string) => /^(clique|arraste|botão)/.test(key);

/** What is written on each key. The brackets, the quote and the slash answer
 *  by their place: `layout` says what this keyboard has printed there. */
export const keyNames = (
  combo: string,
  onMac: boolean,
  layout?: ReadonlyMap<string, string>,
) =>
  combo
    .split("+")
    .map(
      (key) =>
        (onMac ? mac : windows)[key] ?? layout?.get(key) ?? common[key] ?? key,
    );
export const spokenKeys = (names: string[]) =>
  names.map((name) => spoken[name] ?? name).join(" ");

const small = new Set(
  "a o as os e de do da dos das em no na um uma para que com por ao eu como faço fazer".split(
    " ",
  ),
);
export const wordsOf = (query: string) => {
  const all = fold(query)
    .split(/[\s+]+/)
    .filter(Boolean);
  const strong = all.filter((word) => !small.has(word));
  return strong.length ? strong : all;
};
/** Whether every word begins some word of the text. */
export const hasWords = (text: string, words: string[]) => {
  const flat = ` ${fold(text).replace(/[^\p{L}\p{N}]+/gu, " ")}`;
  return words.every((word) => flat.includes(` ${word}`));
};

/** A letter alone is a key; longer words are looked for in the names too. */
export function findShortcuts(query: string, onMac: boolean): ShortcutGroup[] {
  const words = fold(query)
    .split(/[\s+]+/)
    .filter(Boolean);
  if (!words.length) return shortcutGroups;
  const meaning = wordsOf(query);
  return shortcutGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        const ways = ((onMac && item.mac) || item.keys).map((combo) => {
          const names = keyNames(combo, onMac);
          return [...names, ...names.map((name) => spoken[name] ?? "")].map(
            fold,
          );
        });
        if (ways.some((keys) => words.every((word) => keys.includes(word))))
          return true;
        return (
          query.trim().length > 1 &&
          hasWords(`${item.label} ${item.also ?? ""} ${group.title}`, meaning)
        );
      }),
    }))
    .filter((group) => group.items.length);
}
