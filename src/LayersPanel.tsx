import { Scene } from "./Art";
import { useEffect, useState } from "react";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { Eye, EyeOff, Layers, Lock, LockOpen } from "lucide-react";
import { SidePanel } from "./SidePanel";
import { putElements } from "./lib/diagramScene";
import { isPhoto, layerOf, photoJpeg } from "./lib/photoLayers";
import { friendlyError } from "./lib/supabase";
import { useStudio } from "./studioContext";
import type { Ai } from "./useAi";
import { useView } from "./useView";

/** The board as it is now, and what is selected in it. */
function useScene() {
  const { api } = useStudio();
  const [scene, setScene] = useState<{
    elements: readonly ExcalidrawElement[];
    selected: string;
  }>({ elements: [], selected: "" });
  useEffect(() => {
    if (!api) return;
    const read = () => {
      const elements = api.getSceneElements();
      const { selectedElementIds } = api.getAppState();
      const selected = Object.keys(selectedElementIds)
        .filter((id) => selectedElementIds[id])
        .join(" ");
      setScene((old) =>
        old.elements === elements && old.selected === selected
          ? old
          : { elements, selected },
      );
    };
    read();
    return api.onChange(read);
  }, [api]);
  return {
    elements: scene.elements,
    selected: new Set(scene.selected.split(" ").filter(Boolean)),
  };
}

/** Next to a selected photo: take it apart, or see the parts. */
export function PhotoAction({ ai }: { ai: Ai }) {
  const { api, readOnly, panel, setPanel } = useStudio();
  const { elements, selected } = useScene();
  const view = useView(api);
  const [problem, setProblem] = useState("");
  const photo =
    selected.size === 1
      ? elements.find((element) => selected.has(element.id))
      : undefined;
  if (!api || readOnly || !photo || ai.waiting || panel === "camadas")
    return null;
  const layered = !!layerOf(photo);
  if (!layered && !isPhoto(photo)) return null;
  const busy = ai.requests.some(
    (item) => item.situacao === "fila" || item.situacao === "fazendo",
  );
  return (
    <button
      className="photo-action"
      disabled={busy && !layered}
      style={{
        left: (photo.x + photo.width / 2 + view.x) * view.zoom,
        top: Math.max(76, (photo.y + view.y) * view.zoom - 56),
      }}
      onClick={() => {
        if (layered || !isPhoto(photo)) return setPanel("camadas");
        setProblem("");
        setPanel("ia");
        void photoJpeg(api, photo)
          .then((foto) =>
            ai.askFor("Separa esta foto em camadas", [photo.id], {
              foto,
              camadas: photo.id,
            }),
          )
          .catch((cause: unknown) => setProblem(friendlyError(cause)));
      }}
    >
      <Layers size={15} aria-hidden="true" />
      {problem || (layered ? "Camadas" : "Separar em camadas")}
    </button>
  );
}

export function LayersPanel() {
  const { api, setPanel, readOnly } = useStudio();
  const { elements, selected } = useScene();
  const layered = elements.flatMap((element) => {
    const layer = layerOf(element);
    return layer ? [{ element, ...layer }] : [];
  });
  const photo =
    layered.find(({ element }) => selected.has(element.id))?.foto ??
    layered.at(-1)?.foto;
  const layers = new Map<string, ExcalidrawElement[]>();
  for (const { element, foto, camada } of layered.toReversed())
    if (foto === photo)
      layers.set(camada, [...(layers.get(camada) ?? []), element]);
  const change = (
    parts: ExcalidrawElement[],
    patch: (element: ExcalidrawElement) => Partial<ExcalidrawElement>,
  ) =>
    api &&
    putElements(
      api,
      parts.map(
        (element) =>
          ({
            ...element,
            ...patch(element),
            version: element.version + 1,
            versionNonce: Math.floor(Math.random() * 2 ** 31),
            updated: Date.now(),
          }) as ExcalidrawElement,
      ),
    );
  return (
    <SidePanel title="Camadas da foto" onClose={() => setPanel(null)}>
      <div className="panel-scroll">
        {!layers.size && (
          <Scene small art="foto" title="Escolha uma foto">
            <p>Selecione uma foto do quadro e toque em Separar em camadas.</p>
          </Scene>
        )}
        <ul className="layer-list">
          {[...layers].map(([name, parts]) => {
            const hidden = parts.every((element) => element.opacity === 0);
            const locked = parts.every((element) => element.locked);
            return (
              <li
                key={name}
                className={
                  parts.some((element) => selected.has(element.id))
                    ? "selected"
                    : undefined
                }
              >
                <button
                  className="layer-name"
                  disabled={locked || hidden}
                  onClick={() => api?.selection.select(parts)}
                >
                  <span className="truncate">{name}</span>
                </button>
                {!readOnly && (
                  <>
                    <button
                      className="icon-button"
                      aria-label={`${locked ? "Soltar" : "Prender"} ${name}`}
                      onClick={() => change(parts, () => ({ locked: !locked }))}
                    >
                      {locked ? <Lock size={15} /> : <LockOpen size={15} />}
                    </button>
                    <button
                      className="icon-button"
                      aria-label={`${hidden ? "Mostrar" : "Esconder"} ${name}`}
                      aria-pressed={!hidden}
                      onClick={() =>
                        change(parts, (element) => ({
                          opacity: hidden
                            ? (element.customData?.opacidade ?? 100)
                            : 0,
                          customData: {
                            ...element.customData,
                            opacidade: element.opacity || 100,
                          },
                        }))
                      }
                    >
                      {hidden ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <footer>
        <p className="panel-hint">
          Arraste ou apague um objeto sem estragar o resto.
        </p>
      </footer>
    </SidePanel>
  );
}
