import { AiFace, Art } from "./Art";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { exportScene } from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import {
  ChevronLeft,
  FileText,
  Frame,
  History,
  LoaderCircle,
  MessageCircle,
  MoreHorizontal,
  Wrench,
} from "lucide-react";
import { ActionMenu } from "./ActionMenu";
import { CloudIndicator } from "./EditorChrome";
import { PaperCamera } from "./PaperCamera";
import { Listening, PhoneBar, PhoneWriter } from "./PhoneBar";
import { ShareControls } from "./Sharing";
import { agentNames } from "./lib/ai";
import { proposalOf } from "./lib/aiScene";
import type { Box } from "./lib/diagram";
import {
  boxOf,
  centerOf,
  neighbor,
  pieceAt,
  piecesOf,
  type Piece,
} from "./lib/pieces";
import { saveSpot, savedSpot, takeStart } from "./lib/phone";
import { canNotify, notifying } from "./lib/notice";
import { useSpeech } from "./lib/speech";
import { commandOf } from "./lib/voice";
import { useStudio } from "./studioContext";
import type { Ai } from "./useAi";
import { useView } from "./useView";

type Camera = { x: number; y: number; zoom: number };

function usePieces() {
  const { api } = useStudio();
  const [pieces, setPieces] = useState<Piece[] | null>(null);
  useEffect(() => {
    if (!api) return;
    let version = -1;
    const read = (elements: readonly ExcalidrawElement[]) => {
      const next = elements.reduce(
        (sum, element) => sum + element.version,
        elements.length,
      );
      if (next === version) return;
      version = next;
      setPieces(piecesOf(elements));
    };
    read(api.getSceneElements());
    return api.onChange(read);
  }, [api]);
  return pieces;
}

/** The finger points, the voice draws. One piece at a time. */
export function PhoneStudio({
  ai,
  onBack,
  onTools,
}: {
  ai: Ai;
  onBack: () => void;
  onTools: () => void;
}) {
  const { api, board, mode, setMode, setPanel, readOnly, theme } = useStudio();
  const pieces = usePieces();
  const [place, setPlace] = useState(() => savedSpot(board.id)?.id ?? "");
  const [map, setMap] = useState(false);
  const [writing, setWriting] = useState("");
  const [camera, setCamera] = useState(false);
  const [moved, setMoved] = useState(false);
  const [asleep, setAsleep] = useState<{ text: string; photo?: string } | null>(
    null,
  );
  const [typingKey, setTypingKey] = useState(false);
  const [keyProblem, setKeyProblem] = useState("");
  const [seenAnswer, setSeenAnswer] = useState("");
  const [asked, setAsked] = useState(false);
  const surface = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const inBoard = mode === "quadro";
  const here =
    pieces?.find((piece) => piece.id === place || piece.ids.includes(place)) ??
    pieces?.[0];
  const waiting = ai.waiting;
  const last = ai.requests.at(-1);
  const busy =
    last && (last.situacao === "fila" || last.situacao === "fazendo")
      ? last
      : null;
  const answer =
    asked &&
    last &&
    last.id !== seenAnswer &&
    (last.situacao === "erro" || (last.situacao === "feito" && last.resposta))
      ? last
      : null;

  useLayoutEffect(() => {
    if (!surface.current) return;
    const watch = new ResizeObserver(([entry]) =>
      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    );
    watch.observe(surface.current);
    return () => watch.disconnect();
  }, [inBoard]);

  // ---------- Camera
  const now = useRef<Camera>({ x: 0, y: 0, zoom: 1 });
  const flight = useRef(0);
  const look = useCallback(
    (next: Camera) => {
      now.current = next;
      const { width, height } = size;
      api?.updateScene({
        appState: {
          scrollX: width / 2 / next.zoom - next.x,
          scrollY: (height * 0.42) / next.zoom - next.y,
          zoom: { value: next.zoom },
        } as Parameters<typeof api.updateScene>[0]["appState"],
      });
    },
    [api, size],
  );
  const fly = useCallback(
    (next: Camera) => {
      cancelAnimationFrame(flight.current);
      if (matchMedia("(prefers-reduced-motion: reduce)").matches)
        return look(next);
      const from = now.current;
      const start = performance.now();
      const step = (time: number) => {
        const part = Math.min(1, Math.max(0, (time - start) / 460));
        const ease = 1 - (1 - part) ** 3;
        look({
          x: from.x + (next.x - from.x) * ease,
          y: from.y + (next.y - from.y) * ease,
          zoom: from.zoom * (next.zoom / from.zoom) ** ease,
        });
        if (part < 1) flight.current = requestAnimationFrame(step);
      };
      flight.current = requestAnimationFrame(step);
    },
    [look],
  );
  useEffect(() => () => cancelAnimationFrame(flight.current), []);
  const fit = useCallback(
    (box: Box, room: number, most: number): Camera => ({
      ...centerOf(box),
      zoom: Math.min(
        most,
        Math.max(
          0.1,
          Math.min(
            (size.width * room) / Math.max(1, box.width),
            (size.height * 0.46) / Math.max(1, box.height),
          ),
        ),
      ),
    }),
    [size],
  );
  const target = useMemo((): Camera | null => {
    if (!size.width || !pieces) return null;
    if (waiting?.proposta) {
      const { adicionar, mudar } = waiting.proposta;
      const boxes: Box[] = [
        ...adicionar,
        ...mudar.map((item) => item.elemento),
      ];
      if (here && asked) boxes.push(here.box);
      if (boxes.length) return fit(boxOf(boxes), 0.86, 1.4);
    }
    if (!here) return null;
    if (map) return fit(boxOf(pieces.map((piece) => piece.box)), 0.88, 1.2);
    return fit(here.box, 0.62, 1.7);
  }, [size, pieces, waiting, here, map, fit, asked]);
  const landed = useRef(false);
  const goal = target && `${target.x} ${target.y} ${target.zoom}`;
  useEffect(() => {
    if (!target || !inBoard) return;
    if (landed.current) return fly(target);
    landed.current = true;
    look(target);
    // Only a new goal moves the camera; the rest is the same place.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goal, inBoard]);
  // Even who only looked comes back to this board on the home screen.
  const landing = here?.id;
  useEffect(() => {
    if (here) saveSpot(board.id, here.id, here.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landing, board.id]);
  const go = (piece: Piece) => {
    setPlace(piece.id);
    setMap(false);
    setMoved(true);
  };

  // ---------- Voice
  const ask = useCallback(
    async (text: string, photo?: string) => {
      setAsked(true);
      if (!text.trim()) return;
      if (!photo && here && api && inBoard) {
        const command = commandOf(text, here, pieces ?? []);
        if (command) {
          ai.propose(
            text,
            await proposalOf(
              command,
              here,
              api.getSceneElementsIncludingDeleted(),
            ),
          );
          return;
        }
      }
      if (!ai.who.online) return setAsleep({ text, photo });
      await ai.askFor(
        text,
        inBoard && here && !photo ? here.ids : [],
        photo ? { foto: photo } : {},
      );
    },
    [ai, api, here, pieces, inBoard],
  );
  const write = useCallback(() => setWriting("fala"), []);
  const { heard, start, stop } = useSpeech(write);
  const finish = async () => {
    const text = await stop();
    if (text) await ask(text);
  };
  // What was said or photographed at home arrives with the new board.
  const begun = useRef<ReturnType<typeof takeStart>>(null);
  useEffect(() => {
    begun.current ??= takeStart(board.id);
    if (!api || !pieces || !begun.current) return;
    // The computer takes a moment to show up.
    const timer = setTimeout(
      () => {
        const { text, photo } = begun.current!;
        begun.current = null;
        void ask(text, photo);
      },
      ai.who.online ? 0 : 3000,
    );
    return () => clearTimeout(timer);
  }, [api, pieces, board.id, ask, ai.who.online]);

  // ---------- Finger
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const touch = useRef<{
    id: number;
    x: number;
    y: number;
    camera: Camera;
    piece?: Piece;
    moved: boolean;
    talking: boolean;
    hold?: ReturnType<typeof setTimeout>;
    pinch?: number;
  } | null>(null);
  const free = !waiting && !heard;
  const spread = () => {
    const [a, b] = [...fingers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const down = (event: React.PointerEvent) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    fingers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    cancelAnimationFrame(flight.current);
    if (fingers.current.size === 2 && touch.current && !touch.current.talking) {
      clearTimeout(touch.current.hold);
      touch.current.moved = true;
      touch.current.pinch = spread();
      touch.current.camera = now.current;
      return;
    }
    if (touch.current) return;
    const bounds = surface.current!.getBoundingClientRect();
    const { x, y, zoom } = now.current;
    const piece = pieceAt(
      pieces ?? [],
      x + (event.clientX - bounds.left - size.width / 2) / zoom,
      y + (event.clientY - bounds.top - size.height * 0.42) / zoom,
      12 / zoom,
    );
    const next = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      camera: now.current,
      piece,
      moved: false,
      talking: false,
      hold: undefined as ReturnType<typeof setTimeout> | undefined,
    };
    touch.current = next;
    if (piece && free && !readOnly && !busy)
      next.hold = setTimeout(() => {
        if (next.moved || touch.current !== next) return;
        go(piece);
        next.talking = start();
        if (next.talking) navigator.vibrate?.(12);
      }, 340);
  };
  const move = (event: React.PointerEvent) => {
    const finger = fingers.current.get(event.pointerId);
    const current = touch.current;
    if (!finger || !current || current.talking) return;
    finger.x = event.clientX;
    finger.y = event.clientY;
    if (current.pinch) {
      if (fingers.current.size === 2)
        look({
          ...current.camera,
          zoom: Math.min(
            4,
            Math.max(0.1, (current.camera.zoom * spread()) / current.pinch),
          ),
        });
      return;
    }
    const dx = event.clientX - current.x;
    const dy = event.clientY - current.y;
    if (!current.moved && Math.hypot(dx, dy) < 9) return;
    current.moved = true;
    clearTimeout(current.hold);
    look({
      ...current.camera,
      x: current.camera.x - dx / current.camera.zoom,
      y: current.camera.y - dy / current.camera.zoom,
    });
  };
  const up = (event: React.PointerEvent) => {
    fingers.current.delete(event.pointerId);
    const current = touch.current;
    if (!current) return;
    if (current.pinch) {
      // The chosen distance stays until the next step.
      if (!fingers.current.size) touch.current = null;
      return;
    }
    if (event.pointerId !== current.id) return;
    clearTimeout(current.hold);
    touch.current = null;
    if (current.talking) return void finish();
    if (!current.moved) {
      if (current.piece && free) go(current.piece);
      return;
    }
    if (!free || map) return;
    const dx = current.x - event.clientX;
    const dy = current.y - event.clientY;
    const next =
      here && Math.hypot(dx, dy) > 36 && neighbor(pieces ?? [], here, dx, dy);
    if (next) go(next);
    else if (target) fly(target);
  };

  const title = waiting
    ? "Assim?"
    : map
      ? "O quadro inteiro"
      : (here?.name ?? "Quadro vazio");
  const caption = waiting
    ? waiting.resposta.replaceAll("**", "") ||
      "Tracejado ainda é ideia. Você decide."
    : map
      ? "Toque numa peça para pousar nela."
      : !here
        ? "Segure o risquinho e diga o que desenhar."
        : moved || readOnly
          ? here.about
          : "Deslize para andar. Segure a peça para falar com ela.";
  const menu = [
    inBoard
      ? {
          icon: FileText,
          label: "Documento",
          onSelect: () => setMode("documento"),
        }
      : { icon: Frame, label: "Quadro", onSelect: () => setMode("quadro") },
    {
      icon: MessageCircle,
      label: "Comentários",
      onSelect: () => setPanel("comentarios"),
    },
    {
      icon: History,
      label: "Histórico",
      onSelect: () => setPanel("historico"),
    },
    { icon: Wrench, label: "Todas as ferramentas", onSelect: onTools },
  ];
  return (
    <div
      className={`phone-studio ${heard ? "listening" : ""} ${inBoard ? "" : "writing"}`}
    >
      {inBoard && (
        <div
          ref={surface}
          className="phone-surface"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onContextMenu={(event) => event.preventDefault()}
        />
      )}
      {inBoard && here && (map || heard) && (
        <Lifted piece={here} ring={map && !heard} theme={theme} />
      )}
      <header className="phone-top" hidden={!!heard}>
        <button onClick={onBack} aria-label="Voltar aos quadros">
          <ChevronLeft size={22} />
          <span className="truncate">{board.titulo}</span>
        </button>
        <span className="phone-computer">
          <i className={ai.who.online ? "online-dot" : "offline-dot"} />
          {ai.who.agent === "chave"
            ? "sua chave"
            : ai.who.online
              ? "IA ligada"
              : "IA desligada"}
        </span>
        <CloudIndicator />
        <ShareControls />
        <ActionMenu className="phone-more" label="Mais" items={menu}>
          <MoreHorizontal size={22} aria-hidden="true" />
        </ActionMenu>
      </header>
      {heard && <Listening heard={heard} onStop={() => void finish()} />}
      {(inBoard || waiting) && (
        <div className="phone-bottom">
          {inBoard && (
            <div aria-live="polite">
              <h1>{title}</h1>
              <p>{caption}</p>
            </div>
          )}
          {waiting ? (
            <div className="phone-decide">
              <button
                className="secondary"
                disabled={ai.deciding}
                onClick={() => {
                  setSeenAnswer(waiting.id);
                  void ai.decide(waiting, false);
                }}
              >
                Tira
              </button>
              <button
                disabled={ai.deciding}
                onClick={() => {
                  setSeenAnswer(waiting.id);
                  const made = waiting.proposta!.adicionar.find(
                    (element) => element.type !== "arrow",
                  );
                  void ai.decide(waiting, true).then(() => {
                    if (made) setPlace(made.id);
                    setMap(false);
                    setMoved(true);
                  });
                }}
              >
                Fica
              </button>
            </div>
          ) : readOnly ? null : (
            <PhoneBar
              onCamera={() => setCamera(true)}
              onTalk={() => {
                if (!heard) start();
              }}
              onRelease={(held) => {
                if (held) void finish();
              }}
              onMap={() => setMap((open) => !open)}
              mapOpen={map}
              mapLabel="Ver o quadro inteiro"
            />
          )}
        </div>
      )}
      {!inBoard && !waiting && !readOnly && (
        <div className="phone-bottom">
          <PhoneBar
            onCamera={() => {
              setMode("quadro");
              setCamera(true);
            }}
            onTalk={() => void start()}
            onRelease={(held) => {
              if (held) void finish();
            }}
            onMap={() => {
              setMode("quadro");
              setMap(true);
            }}
            mapLabel="Ver o quadro"
          />
        </div>
      )}
      {!heard && busy && !waiting && (
        <section className="phone-card" aria-live="polite">
          <blockquote>“{busy.texto}”</blockquote>
          <div className="phone-worker">
            <AiFace
              mood={busy.situacao === "fila" ? "pensando" : "desenhando"}
              size={40}
            />
            <div>
              <strong>
                {busy.situacao === "fila"
                  ? "Guardado na fila"
                  : (busy.passos.at(-1) ??
                    `${agentNames[busy.agente]} está olhando`)}
              </strong>
              <span>
                {busy.agente === "chave"
                  ? "neste celular, deixe aberto"
                  : ai.who.online
                    ? "no seu computador"
                    : "começa quando o computador ligar"}
              </span>
            </div>
            {busy.situacao === "fazendo" && (
              <LoaderCircle className="spin" size={18} aria-hidden="true" />
            )}
          </div>
          <footer>
            {busy.agente === "chave" ? null : notifying() ? (
              <p>Pode guardar o celular. Eu aviso.</p>
            ) : (
              canNotify() &&
              ai.computers.some((item) => item.aviso) && (
                <button
                  className="secondary"
                  onClick={() => void ai.tellMe(busy)}
                >
                  Me avise quando acabar
                </button>
              )
            )}
            <button
              className="text-button"
              onClick={() => void ai.cancel(busy)}
            >
              Cancelar
            </button>
          </footer>
        </section>
      )}
      {answer && !heard && !waiting && (
        <section className="phone-card" aria-live="polite">
          <AiFace
            mood={answer.situacao === "erro" ? "erro" : "pronta"}
            size={48}
          />
          <blockquote>“{answer.texto}”</blockquote>
          <p>{answer.resposta.replaceAll("**", "")}</p>
          <button onClick={() => setSeenAnswer(answer.id)}>Certo</button>
        </section>
      )}
      {asleep && (
        <section
          className="phone-card"
          role="dialog"
          aria-label="Computador desligado"
        >
          <Art name="dormindo" width={200} />
          <h2>Seu computador está dormindo</h2>
          <p>
            Mover, ligar, apagar e escrever funcionam sem ele. Este pedido pode
            esperar na fila.
          </p>
          <button
            onClick={() => {
              const { text, photo } = asleep;
              setAsleep(null);
              void ai.askFor(
                text,
                here && !photo ? here.ids : [],
                photo ? { foto: photo } : {},
              );
            }}
          >
            Fazer quando ele acordar
          </button>
          {typingKey ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                try {
                  ai.useKey(
                    String(new FormData(event.currentTarget).get("chave")),
                  );
                  begun.current = { board: board.id, ...asleep };
                  setTypingKey(false);
                  setAsleep(null);
                } catch (cause) {
                  setKeyProblem((cause as Error).message);
                }
              }}
            >
              <input
                name="chave"
                type="password"
                autoFocus
                autoComplete="off"
                aria-label="Chave da Anthropic"
                placeholder="sk-ant-…"
              />
              <button className="secondary">Usar</button>
              <p role="status">
                {keyProblem || "A chave fica só neste celular."}
              </p>
            </form>
          ) : (
            <button className="secondary" onClick={() => setTypingKey(true)}>
              Usar minha chave agora
            </button>
          )}
          <button className="text-button" onClick={() => setAsleep(null)}>
            Agora não
          </button>
        </section>
      )}
      {ai.problem && (
        <p className="phone-problem" role="alert">
          {ai.problem}
        </p>
      )}
      {writing && (
        <PhoneWriter
          placeholder={
            here && inBoard ? `Sobre ${here.name}` : "O que você quer desenhar?"
          }
          onClose={() => setWriting("")}
          onSend={(text) => {
            setWriting("");
            void ask(text);
          }}
        />
      )}
      {camera && (
        <PaperCamera
          onClose={() => setCamera(false)}
          onPhoto={async (jpeg) => {
            await ask("Passa este papel para o quadro", jpeg);
            setCamera(false);
          }}
        />
      )}
      {inBoard && (
        <ul className="sr-only" aria-label="Peças do quadro">
          {pieces?.slice(0, 200).map((piece) => (
            <li key={piece.id}>
              <button onClick={() => go(piece)}>
                {piece.name}
                {piece.about && `, ${piece.about}`}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The piece leaves the paper while someone talks to it, or gets a ring in the map. */
function Lifted({
  piece,
  ring,
  theme,
}: {
  piece: Piece;
  ring: boolean;
  theme: "light" | "dark";
}) {
  const { api } = useStudio();
  const view = useView(api);
  const holder = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ring || !api) return;
    let alive = true;
    const wanted = new Set(piece.ids);
    api.setElementRenderOverrides(
      new Map(piece.ids.map((id) => [id, { opacity: 0 }])),
    );
    void exportScene({
      type: "svg",
      data: {
        elements: api
          .getSceneElements()
          .filter((element) => wanted.has(element.id)) as unknown as Parameters<
          typeof exportScene
        >[0]["data"]["elements"],
        files: api.getFiles(),
      },
      config: { canvasBackgroundColor: false, theme, padding: 6 },
    }).then((svg) => {
      if (!alive) return;
      svg.setAttribute("width", "100%");
      svg.setAttribute("height", "100%");
      holder.current?.replaceChildren(svg);
    });
    return () => {
      alive = false;
      api.setElementRenderOverrides(null);
    };
  }, [api, piece, ring, theme]);
  const { box } = piece;
  const room = ring ? 10 / view.zoom : 6;
  return (
    <div
      ref={holder}
      className={ring ? "phone-ring" : "phone-lifted"}
      aria-hidden="true"
      style={{
        left: (box.x - room + view.x) * view.zoom,
        top: (box.y - room + view.y) * view.zoom,
        width: (box.width + room * 2) * view.zoom,
        height: (box.height + room * 2) * view.zoom,
      }}
    />
  );
}
