import { useEffect, useRef, useState } from "react";
import {
  useExcalidrawAPI,
  useOnExcalidrawStateChange,
} from "@excalidraw/excalidraw";
import { ArrowUpRight, Search } from "lucide-react";
import { Dialog } from "./Dialog";
import { ShortcutList } from "./Keys";
import { findShortcuts, isMac, shortcutGroups } from "./lib/help";
import "./help.css";

/** Inside of an editor: every way to its help (the button, "?", the menu and
 *  the welcome) opens ours in its place. */
export function EditorHelp() {
  const api = useExcalidrawAPI();
  const [open, setOpen] = useState(false);
  useOnExcalidrawStateChange("openDialog", (dialog) => {
    if (dialog?.name !== "help") return;
    // The "?" that opens the window is not a search.
    if (window.event?.type === "keydown") window.event.preventDefault();
    api?.updateScene({ appState: { openDialog: null } });
    setOpen(true);
  });
  return open && <HelpDialog onClose={() => setOpen(false)} />;
}

export function HelpDialog({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState(shortcutGroups[0].id);
  const field = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (matchMedia("(pointer: fine)").matches) field.current?.focus();
  }, []);
  const searching = !!query.trim();
  const groups = searching
    ? findShortcuts(query, isMac())
    : shortcutGroups.filter((group) => group.id === chosen);
  return (
    <Dialog title="Ajuda" className="help-dialog" onClose={onClose}>
      <label className="help-search">
        <Search size={17} aria-hidden="true" />
        <input
          ref={field}
          type="search"
          placeholder="Buscar um atalho"
          aria-label="Buscar um atalho"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            list.current?.scrollTo({ top: 0 });
          }}
        />
      </label>
      <div className="help-body">
        <nav aria-label="Grupos de atalhos">
          {shortcutGroups.map((group) => (
            <button
              key={group.id}
              type="button"
              aria-current={!searching && chosen === group.id}
              onClick={() => {
                setQuery("");
                setChosen(group.id);
                list.current?.scrollTo({ top: 0 });
              }}
            >
              {group.title}
            </button>
          ))}
        </nav>
        <div ref={list} className="help-list" tabIndex={0} aria-label="Atalhos">
          <ShortcutList groups={groups} />
          <p role="status" className={groups.length ? "sr-only" : undefined}>
            {!groups.length
              ? `Nenhum atalho para “${query.trim()}”. Procure no guia.`
              : searching &&
                `${groups.reduce((sum, group) => sum + group.items.length, 0)} atalhos encontrados`}
          </p>
        </div>
      </div>
      <footer>
        <a href="/ajuda" target="_blank" rel="noopener">
          Guia do Drawly
          <ArrowUpRight size={15} aria-hidden="true" />
        </a>
        <a
          href="https://github.com/Khaos41x/drawly/issues"
          target="_blank"
          rel="noopener noreferrer"
        >
          Encontrou um problema?
          <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </footer>
    </Dialog>
  );
}
