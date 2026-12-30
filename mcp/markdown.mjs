const MARCAS = /\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)|\*\*(.+?)\*\*|~~(.+?)~~|`(.+?)`|(?<![*\w])\*(.+?)\*(?!\w)/g;
function trechos(texto) {
  const saida = [];
  let fim = 0;
  const solto = (text, styles = {}) => ({ type: "text", text, styles });
  for (const m of texto.matchAll(MARCAS)) {
    if (m.index > fim) saida.push(solto(texto.slice(fim, m.index)));
    if (m[2]) saida.push({ type: "link", href: m[2], content: [solto(m[1])] });
    else saida.push(solto(m[3] ?? m[4] ?? m[5] ?? m[6], { [m[3] ? "bold" : m[4] ? "strike" : m[5] ? "code" : "italic"]: true }));
    fim = m.index + m[0].length;
  }
  if (fim < texto.length) saida.push(solto(texto.slice(fim)));
  return saida;
}
const celulas = (linha) => linha.trim().replace(/^\||\|$/g, "").split("|").map((c) => trechos(c.trim()));

/**
 * Markdown: títulos, listas (dois espaços entram um nível), tarefas, citação, aviso, tabela, código, divisória e diagrama por texto.
 * Com um prefixo, o mesmo texto sempre dá os mesmos ids: o site escreve antes de o computador terminar.
 */
export function blocosDe(markdown, prefixo) {
  let feitos = 0;
  const novoId = () => (prefixo ? `${prefixo}-${feitos++}` : crypto.randomUUID());
  const blocos = [];
  const pilha = [];
  const por = (type, content, props = {}, recuo) => {
    const bloco = { id: novoId(), type, props, ...(content && { content }), children: [] };
    while (pilha.length && (recuo === undefined || pilha.at(-1).recuo >= recuo)) pilha.pop();
    (pilha.at(-1)?.bloco.children ?? blocos).push(bloco);
    if (recuo !== undefined) pilha.push({ recuo, bloco });
  };
  const linhas = markdown.replace(/\r/g, "").replace(/\t/g, "  ").split("\n");
  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i];
    let m;
    if (!linha.trim()) continue;
    if ((m = linha.match(/^```(.*)/))) {
      const dentro = [];
      while (++i < linhas.length && !/^```/.test(linhas[i])) dentro.push(linhas[i]);
      const lingua = m[1].trim(), texto = dentro.join("\n");
      if (lingua === "diagrama") por("diagrama", undefined, { texto });
      else por("codeBlock", [{ type: "text", text: texto, styles: {} }], { language: lingua || "text" });
    } else if (linha.trim().startsWith("|") && /^\s*\|?[\s:|-]*-[\s:|-]*$/.test(linhas[i + 1] ?? "")) {
      const rows = [{ cells: celulas(linha) }];
      i++;
      while (linhas[i + 1]?.trim().startsWith("|")) rows.push({ cells: celulas(linhas[++i]) });
      const colunas = Math.max(...rows.map((r) => r.cells.length));
      for (const { cells } of rows) while (cells.length < colunas) cells.push([]);
      por("table", { type: "tableContent", headerRows: 1, columnWidths: Array(colunas).fill(null), rows });
    } else if ((m = linha.match(/^(#{1,6})\s+(.+)/))) por("heading", trechos(m[2]), { level: Math.min(3, m[1].length) });
    else if (/^\s*(-{3,}|\*{3,})\s*$/.test(linha)) por("divider");
    else if ((m = linha.match(/^(\s*)[-*]\s+\[( |x)\]\s+(.+)/i))) por("checkListItem", trechos(m[3]), { checked: m[2] !== " " }, m[1].length);
    else if ((m = linha.match(/^(\s*)[-*•]\s+(.+)/))) por("bulletListItem", trechos(m[2]), {}, m[1].length);
    else if ((m = linha.match(/^(\s*)\d+[.)]\s+(.+)/))) por("numberedListItem", trechos(m[2]), {}, m[1].length);
    else if ((m = linha.match(/^>\s*\[!\w+\]\s*(.+)/))) por("quote", trechos(m[1]), { backgroundColor: "gray" });
    else if ((m = linha.match(/^>\s?(.+)/))) por("quote", trechos(m[1]));
    else por("paragraph", trechos(linha.trim()));
  }
  return blocos;
}

/** Numa troca, o primeiro bloco fica no lugar do antigo e o resto vem logo depois. */
export function trocaDe([{ children, ...primeiro }, ...resto]) {
  return { primeiro, resto: [...children, ...resto] };
}
