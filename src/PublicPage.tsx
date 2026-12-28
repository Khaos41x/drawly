import { useEffect, useMemo, useState } from "react";
import { Excalidraw } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { Download, Scan } from "lucide-react";
import { Art, Waiting } from "./Art";
import { Drawing } from "./Drawing";
import { PageBlocks, StillKanban } from "./PageDocument";
import { Stroke } from "./Stroke";
import { showElements } from "./lib/diagramScene";
import { drawnFace, facePicture } from "./lib/faces";
import { isKanbanLink, kanbanOf } from "./lib/kanban";
import { readPage, type Page } from "./lib/page";
import { paperOf } from "./lib/paper";
import { friendlyError } from "./lib/supabase";
import "@excalidraw/excalidraw/index.css";
import "./page.css";

function Board({ page, theme }: { page: Page; theme: "light" | "dark" }) {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [frame, setFrame] = useState<HTMLElement | null>(null);
  const { elementos, arquivos, fundo, kanbans } = page.conteudo;
  const start = useMemo(
    () => ({
      elements: elementos,
      files: arquivos,
      appState: { viewBackgroundColor: fundo, viewModeEnabled: true },
      scrollToContent: true,
    }),
    [elementos, arquivos, fundo],
  );
  useEffect(() => {
    if (!api || !frame) return;
    let timer: ReturnType<typeof setTimeout>;
    const watch = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(
        () => showElements(api, api.getSceneElements(), false),
        120,
      );
    });
    watch.observe(frame);
    return () => {
      clearTimeout(timer);
      watch.disconnect();
    };
  }, [api, frame]);
  return (
    <section className="page-board" aria-label="Quadro" ref={setFrame}>
      <Excalidraw
        initialData={start}
        onExcalidrawAPI={setApi}
        viewModeEnabled
        zenModeEnabled
        theme={theme}
        langCode="pt-BR"
        validateEmbeddable={isKanbanLink}
        renderEmbeddable={(element) => {
          const kanban = kanbans[kanbanOf(element)];
          return kanban ? <StillKanban kanban={kanban} /> : null;
        }}
      />
      <button
        className="icon-button page-fit"
        aria-label="Ver o quadro inteiro"
        onClick={() => api && showElements(api, api.getSceneElements())}
      >
        <Scan size={17} aria-hidden="true" />
      </button>
    </section>
  );
}

const date = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

/** A note anyone with the link can read, without an account. */
export default function PublicPage({ code }: { code: string }) {
  const [page, setPage] = useState<Page | null>();
  const [error, setError] = useState("");
  const [place, setPlace] = useState<"texto" | "quadro">("texto");
  const [theme] = useState<"light" | "dark">(() =>
    matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
  );
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);
  useEffect(() => {
    let alive = true;
    readPage(code)
      .then((found) => {
        if (!alive) return;
        setPage(found);
        if (found) document.title = `${found.titulo} · Drawly`;
      })
      .catch((cause: unknown) => alive && setError(friendlyError(cause)));
    return () => {
      alive = false;
    };
  }, [code]);

  if (error || page === null)
    return (
      <main className="center-state">
        <Art name={error ? "conexao" : "nada"} width={260} />
        <h1>
          {error ? "Não deu para abrir" : "Este link não está mais aberto"}
        </h1>
        <p>{error || "Peça um novo a quem enviou."}</p>
        {error ? (
          <button onClick={() => location.reload()}>Tentar de novo</button>
        ) : (
          <a href="/">Conhecer o Drawly</a>
        )}
      </main>
    );
  if (!page)
    return (
      <main className="center-state">
        <Waiting>Abrindo…</Waiting>
      </main>
    );

  const { blocos, elementos, arquivos, fundo } = page.conteudo;
  const text = page.mostra !== "quadro" && blocos.length > 0;
  const board = page.mostra !== "documento" && elementos.length > 0;
  const paper = paperOf(fundo, theme);
  return (
    <div
      className={`page ${text && board ? "both" : text ? "text" : "board"}`}
      data-place={place}
      style={paper ? ({ "--paper": paper } as React.CSSProperties) : undefined}
    >
      <header className="page-top">
        <img
          src={facePicture(page.rosto ?? drawnFace(page.autor_id))}
          width={30}
          height={30}
          alt=""
        />
        <p>
          <strong>{page.autor}</strong> <span>mostrou isto para você</span>
        </p>
        {!text && <h1 className="truncate">{page.titulo}</h1>}
        <button
          className="icon-button"
          aria-label="Baixar em PDF"
          title="Baixar em PDF"
          onClick={() => print()}
        >
          <Download size={17} aria-hidden="true" />
        </button>
      </header>
      <main className="page-sheet">
        {text && (
          <article className="page-text">
            <h1>{page.titulo}</h1>
            <Stroke />
            <p className="page-date">{date(page.publicado_em)}</p>
            <PageBlocks blocks={blocos} page={page.conteudo} theme={theme} />
          </article>
        )}
        {board && (
          <>
            <Board page={page} theme={theme} />
            <div className="page-print">
              <Drawing
                elements={elementos}
                files={arquivos}
                theme="light"
                label={page.titulo}
              />
            </div>
          </>
        )}
      </main>
      {text && board && (
        <div className="segments page-places" role="group" aria-label="Mostrar">
          <button
            aria-pressed={place === "texto"}
            onClick={() => setPlace("texto")}
          >
            Texto
          </button>
          <button
            aria-pressed={place === "quadro"}
            onClick={() => setPlace("quadro")}
          >
            Quadro
          </button>
        </div>
      )}
      <a className="page-mark" href="/">
        Feito com <strong>Drawly</strong>
        <Stroke />
      </a>
    </div>
  );
}
