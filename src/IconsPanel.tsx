import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { FloatingPanel } from "./FloatingPanel";
import { putIcon } from "./lib/diagramScene";
import {
  findIcons,
  iconGroups,
  iconSvg,
  loadIcons,
  type Icon,
} from "./lib/icons";
import { useStudio } from "./studioContext";

const source = (icon: Icon) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(iconSvg(icon))}`;

/** Click puts the icon in the middle of the screen; dragging puts it anywhere. */
export default function IconsPanel() {
  const { api, setPanel } = useStudio();
  const [term, setTerm] = useState("");
  const [group, setGroup] = useState("tecnologia");
  const [, setReady] = useState(false);
  const [error, setError] = useState("");
  const [shown, setShown] = useState(120);
  useEffect(() => {
    loadIcons()
      .then(() => setReady(true))
      .catch(() => setError("Sem conexão: só os ícones mais usados aparecem."));
  }, []);
  const all = findIcons(term, term ? "" : group);
  const found = all.slice(0, shown);
  const place = (icon: Icon, at?: { x: number; y: number }) => {
    if (!api) return;
    const state = api.getAppState();
    const client = at ?? {
      x: state.offsetLeft + state.width / 2,
      y: state.offsetTop + state.height / 2,
    };
    putIcon(api, icon, {
      x: (client.x - state.offsetLeft) / state.zoom.value - state.scrollX,
      y: (client.y - state.offsetTop) / state.zoom.value - state.scrollY,
    });
  };
  const drag = (event: React.PointerEvent<HTMLButtonElement>, icon: Icon) => {
    if (event.button) return;
    const button = event.currentTarget;
    const start = { x: event.clientX, y: event.clientY };
    let ghost: HTMLImageElement | null = null;
    const move = (next: PointerEvent) => {
      if (!ghost) {
        if (Math.hypot(next.clientX - start.x, next.clientY - start.y) < 6)
          return;
        ghost = new Image(56, 56);
        ghost.src = source(icon);
        ghost.className = "icon-ghost";
        document.body.append(ghost);
      }
      ghost.style.translate = `${next.clientX - 28}px ${next.clientY - 28}px`;
    };
    const end = (next: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      if (!ghost) return;
      ghost.remove();
      button.dataset.dragged = "1";
      setTimeout(() => delete button.dataset.dragged);
      const under = document.elementFromPoint(next.clientX, next.clientY);
      if (next.type === "pointerup" && under?.closest(".editor-canvas"))
        place(icon, { x: next.clientX, y: next.clientY });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };
  return (
    <FloatingPanel
      label="Ícones"
      className="icons-panel"
      onClose={() => setPanel(null)}
    >
      <label className="icons-search">
        <Search size={16} aria-hidden="true" />
        <input
          autoFocus
          type="search"
          placeholder="Buscar ícone"
          aria-label="Buscar ícone"
          value={term}
          onChange={(event) => {
            setTerm(event.target.value);
            setShown(120);
          }}
        />
      </label>
      {!term && (
        <div className="tabs" role="group" aria-label="Tipo de ícone">
          {Object.entries(iconGroups).map(([key, label]) => (
            <button
              key={key}
              aria-pressed={group === key}
              onClick={() => {
                setGroup(key);
                setShown(120);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <ul
        onScroll={(event) => {
          const list = event.currentTarget;
          if (
            shown < all.length &&
            list.scrollTop + list.clientHeight > list.scrollHeight - 300
          )
            setShown(shown + 120);
        }}
      >
        {found.map((icon) => (
          <li key={icon.id}>
            <button
              title={icon.nome}
              onPointerDown={(event) => drag(event, icon)}
              onClick={(event) => {
                if (!event.currentTarget.dataset.dragged) place(icon);
              }}
            >
              <img
                src={source(icon)}
                alt=""
                width={28}
                height={28}
                draggable={false}
              />
              <span className="truncate">{icon.nome}</span>
            </button>
          </li>
        ))}
      </ul>
      {error && <p className="panel-hint">{error}</p>}
      {!found.length && (
        <p className="panel-hint">Nenhum ícone com esse nome.</p>
      )}
    </FloatingPanel>
  );
}
