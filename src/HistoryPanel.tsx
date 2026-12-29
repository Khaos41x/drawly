import { Scene } from "./Art";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  CaptureUpdateAction,
  Excalidraw,
  getSceneVersion,
  restoreElements,
} from "@excalidraw/excalidraw";
import type { BinaryFiles } from "@excalidraw/excalidraw/types";
import { LoaderCircle, Trash2 } from "lucide-react";
import { Avatar } from "./Avatar";
import { EditorHelp } from "./HelpDialog";
import { SidePanel } from "./SidePanel";
import { createBoard, loadSceneFiles, saveBoard } from "./lib/cloud";
import { textOf, type Blocks } from "./lib/document";
import {
  deleteVersion,
  keepVersion,
  listVersions,
  loadVersion,
  restoredElements,
  type Version,
} from "./lib/history";
import type { Scene as BoardScene } from "./lib/model";
import { friendlyError } from "./lib/supabase";
import { dayOf, hourOf } from "./lib/when";
import { useStudio } from "./studioContext";

type Opened = {
  version: Version;
  scene: BoardScene;
  files: BinaryFiles;
  blocks: Blocks | null;
};

export function HistoryPanel({ canvas }: { canvas: HTMLElement | null }) {
  const studio = useStudio();
  const { board, api, userId, people, readOnly } = studio;
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [selected, setSelected] = useState("");
  const [opened, setOpened] = useState<Opened | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [naming, setNaming] = useState(false);
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (cause) {
      setError(friendlyError(cause));
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    let alive = true;
    listVersions(board.id)
      .then((list) => alive && setVersions(list))
      .catch((cause: unknown) => alive && setError(friendlyError(cause)));
    return () => {
      alive = false;
    };
  }, [board.id]);
  const show = (version: Version | null) =>
    run(async () => {
      setSelected(version?.id ?? "");
      setOpened(null);
      if (!version) return;
      const { conteudo, blocos } = await loadVersion(version.id);
      const files = await loadSceneFiles(
        board,
        conteudo,
        api?.getFiles() ?? {},
      );
      setOpened({ version, scene: conteudo, files, blocks: blocos });
    });
  const close = () => studio.setPanel(null);
  const restore = () =>
    run(async () => {
      if (!opened || !api) return;
      await keepVersion(board.id);
      api.addFiles(Object.values(opened.files));
      const current = api.getSceneElementsIncludingDeleted();
      const elements = restoreElements(opened.scene.elements, null, {
        repairBindings: true,
      });
      api.updateScene({
        elements: restoredElements(current, elements),
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      if (opened.blocks) studio.restoreDocument(opened.blocks);
      close();
      api.setToast({
        message: "Versão restaurada. Ctrl+Z desfaz.",
        duration: 5000,
      });
    });
  const copy = () =>
    run(async () => {
      if (!opened) return;
      const created = await createBoard(
        `${board.titulo.slice(0, 180)} (${dayOf(opened.version.criado_em)})`,
        null,
      );
      await saveBoard(
        created,
        { scene: opened.scene, files: opened.files },
        crypto.randomUUID(),
      );
      studio.onOpenBoard(created.id);
    });
  const days = new Map<string, Version[]>();
  for (const version of versions ?? []) {
    const day = dayOf(version.criado_em);
    days.set(day, [...(days.get(day) ?? []), version]);
  }
  const face = (id: string | null, name: string) => (
    <Avatar id={id ?? name} name={name} />
  );
  return (
    <>
      <SidePanel title="Histórico" onClose={close}>
        <div className="panel-scroll">
          {error && (
            <p className="notice error" role="alert">
              {error}
            </p>
          )}
          <button
            className="version"
            aria-pressed={!selected}
            onClick={() => void show(null)}
          >
            {face(
              userId,
              people.find((person) => person.id === userId)?.nome ?? "Você",
            )}
            <span>
              <strong>Agora</strong>
              <small>o que está no quadro</small>
            </span>
          </button>
          {!versions && !error && (
            <LoaderCircle className="spin panel-wait" aria-label="Abrindo" />
          )}
          {versions?.length === 0 && (
            <Scene small art="historico" title="O filme começa agora">
              <p>
                O Drawly guarda um ponto a cada dez minutos de trabalho. Os
                primeiros aparecem aqui daqui a pouco.
              </p>
            </Scene>
          )}
          {[...days].map(([day, list]) => (
            <section key={day}>
              <h3>{day}</h3>
              {list.map((version) => (
                <div className="version-row" key={version.id}>
                  <button
                    className="version"
                    aria-pressed={selected === version.id}
                    onClick={() => void show(version)}
                  >
                    {face(version.autor_id, version.autor ?? "?")}
                    <span>
                      <strong className="truncate">
                        {version.nome ??
                          (version.autor_id === userId
                            ? "Você"
                            : (version.autor ?? "Alguém"))}
                      </strong>
                      {version.nome && (
                        <small className="truncate">
                          versão com nome
                          {version.autor_id !== userId &&
                            version.autor &&
                            `, de ${version.autor}`}
                        </small>
                      )}
                    </span>
                    <time dateTime={version.criado_em}>
                      {hourOf(version.criado_em)}
                    </time>
                  </button>
                  {version.nome &&
                    (version.autor_id === userId ||
                      board.proprietario_id === userId) && (
                      <button
                        className="icon-button"
                        aria-label={`Apagar a versão ${version.nome}`}
                        onClick={() =>
                          void run(async () => {
                            await deleteVersion(version.id);
                            setVersions(await listVersions(board.id));
                            if (selected === version.id) {
                              setSelected("");
                              setOpened(null);
                            }
                          })
                        }
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                </div>
              ))}
            </section>
          ))}
        </div>
        <footer>
          {opened ? (
            <>
              {!readOnly && (
                <button disabled={busy} onClick={() => void restore()}>
                  Restaurar esta versão
                </button>
              )}
              <button
                className="secondary"
                disabled={busy}
                onClick={() => void copy()}
              >
                Abrir como cópia
              </button>
            </>
          ) : naming ? (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const name = String(
                  new FormData(event.currentTarget).get("nome"),
                ).trim();
                if (!name) return;
                void run(async () => {
                  await keepVersion(board.id, name);
                  setVersions(await listVersions(board.id));
                  setNaming(false);
                });
              }}
            >
              <input
                name="nome"
                autoFocus
                maxLength={100}
                placeholder="Antes da reunião"
                aria-label="Nome da versão"
              />
              <button disabled={busy}>Guardar</button>
            </form>
          ) : (
            !readOnly && (
              <button className="secondary" onClick={() => setNaming(true)}>
                Guardar com um nome
              </button>
            )
          )}
        </footer>
      </SidePanel>
      {selected &&
        canvas &&
        createPortal(
          <div className="version-view">
            <p>
              {opened ? (
                <>
                  <strong>
                    {dayOf(opened.version.criado_em)},{" "}
                    {hourOf(opened.version.criado_em)}
                  </strong>{" "}
                  só leitura
                </>
              ) : (
                !error && <LoaderCircle className="spin" size={18} />
              )}
            </p>
            {opened && studio.mode === "documento" ? (
              <div className="version-text">
                {textOf(opened.blocks) || "Não havia documento."}
              </div>
            ) : (
              opened && (
                <Excalidraw
                  key={`${opened.version.id}-${getSceneVersion(opened.scene.elements)}`}
                  initialData={{
                    ...opened.scene,
                    files: opened.files,
                    scrollToContent: true,
                  }}
                  viewModeEnabled
                  theme={studio.theme}
                  langCode="pt-BR"
                >
                  <EditorHelp />
                </Excalidraw>
              )
            )}
          </div>,
          canvas,
        )}
    </>
  );
}
