import { useEffect, useState } from "react";
import { Undo2 } from "lucide-react";
import { useStudio } from "./studioContext";

const inks = [
  { name: "Preto", light: "#1e1e1e" },
  { name: "Azul", light: "#2b6cff" },
  { name: "Laranja", light: "#e8590c" },
];
/** Lying down, the phone is only paper: the pen is always in hand. */
export function PhoneSheet() {
  const { api, readOnly } = useStudio();
  const [ink, setInk] = useState(inks[0].light);
  useEffect(() => {
    if (!api || readOnly) return;
    api.updateScene({ appState: { currentItemStrokeColor: inks[0].light } });
    api.setActiveTool({ type: "freedraw", locked: true });
    return () => api.setActiveTool({ type: "selection" });
  }, [api, readOnly]);
  // Applied in the tap itself: a stroke right after it already has the color.
  const pick = (color: string) => {
    setInk(color);
    api?.updateScene({ appState: { currentItemStrokeColor: color } });
  };
  if (readOnly) return null;
  return (
    <div className="phone-inks" role="group" aria-label="Cor da caneta">
      <button
        aria-label="Desfazer traço"
        onClick={() =>
          document.querySelector(".studio .excalidraw")?.dispatchEvent(
            new KeyboardEvent("keydown", {
              key: "z",
              code: "KeyZ",
              ctrlKey: true,
              bubbles: true,
            }),
          )
        }
      >
        <Undo2 size={20} />
      </button>
      {inks.map(({ name, light }) => (
        <button
          key={name}
          aria-label={name}
          aria-pressed={ink === light}
          onClick={() => pick(light)}
        >
          <i style={{ background: light }} />
        </button>
      ))}
    </div>
  );
}
