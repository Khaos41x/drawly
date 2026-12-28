import type { ReactNode } from "react";

const base = `${import.meta.env.BASE_URL}identidade/`;
export type ArtName =
  | "apresentar"
  | "comentario"
  | "conexao"
  | "convite"
  | "documento"
  | "dormindo"
  | "estudar"
  | "falar"
  | "foto"
  | "github"
  | "historico"
  | "junto"
  | "kanban"
  | "nada"
  | "pedir"
  | "primeiro"
  | "ranking"
  | "salvo";

/** A scene of the brand. Only the one of the current theme is downloaded. */
export function Art({ name, width = 220 }: { name: ArtName; width?: number }) {
  return (
    <span className="art" style={{ width }} aria-hidden="true">
      <img
        className="on-light"
        src={`${base}artes/${name}.webp`}
        alt=""
        loading="lazy"
      />
      <img
        className="on-dark"
        src={`${base}artes/escuro/${name}.webp`}
        alt=""
        loading="lazy"
      />
    </span>
  );
}

/** An empty or broken place: a scene, what happened and what to do. */
export function Scene({
  art,
  title,
  small,
  children,
}: {
  art: ArtName;
  title: string;
  small?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={small ? "scene small" : "scene"}>
      <Art name={art} width={small ? 150 : 240} />
      <h2>{title}</h2>
      {children}
    </div>
  );
}

/** A line draws itself while something opens. */
export function Waiting({ children }: { children?: ReactNode }) {
  return (
    <div className="waiting" role="status">
      <svg
        width="56"
        height="28"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          pathLength="1"
          d="M1.8 13.6C4.6 9 8.4 7 11.6 8.9C15.6 11.3 13.4 17.2 10.6 16.6C7.6 15.9 10 9.4 22.2 10.4"
        />
      </svg>
      {children ? <p>{children}</p> : <span className="sr-only">Abrindo…</span>}
    </div>
  );
}

export type AiMood = "parada" | "pensando" | "desenhando" | "pronta" | "erro";
/** The AI is a sheet of paper; the stroke in its hair says how it is doing. */
export function AiFace({
  mood = "parada",
  size = 26,
}: {
  mood?: AiMood;
  size?: number;
}) {
  return (
    <img
      className="ai-face"
      src={`${base}ia/${size > 48 ? "grande/" : ""}${mood}.webp`}
      width={size}
      height={size}
      alt=""
      draggable={false}
    />
  );
}
