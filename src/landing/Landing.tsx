import { useState } from "react";
import { Brand } from "../Brand";
import { signupEnabled } from "../lib/auth";
import celular from "./celular.webp";
import diagrama from "./diagrama.webp";
import juntos from "./juntos.webp";
import ladoALado from "./lado-a-lado.webp";
import suaIaCelular from "./sua-ia-celular.webp";
import suaIa from "./sua-ia.webp";
import "./landing.css";

const start = signupEnabled ? "#criar-conta" : "#entrar";

function Stroke({ d, box }: { d: string; box: string }) {
  return (
    <svg className="stroke" viewBox={box} aria-hidden="true">
      <path d={d} pathLength={1} />
    </svg>
  );
}

/** x and y in % of the stage: tossed first, then in its place. */
const notes = [
  { text: "estampa nova", color: "y", toss: [2, 14, -7], place: [2, 20] },
  { text: "frete?", color: "b", toss: [27, 36, 5], place: [36, 32] },
  { text: "trocas", color: "r", toss: [58, 10, -4], place: [70, 20] },
  {
    text: "fotos na luz do dia",
    color: "y",
    toss: [38, 2, 8],
    place: [2, 58],
  },
  { text: "etiqueta", color: "b", toss: [68, 48, -8], place: [36, 70] },
  { text: "cupom", color: "r", toss: [12, 60, 6], place: [70, 58] },
];
const groups: [string, number, number][] = [
  ["Produto", 2, 6],
  ["Entrega", 36, 18],
  ["Depois da venda", 70, 6],
];
function Notes() {
  const [tidy, setTidy] = useState(false);
  return (
    <>
      <div className={tidy ? "notes tidy" : "notes"}>
        {groups.map(([name, x, y]) => (
          <b key={name} style={{ left: `${x}%`, top: `${y}%` }}>
            {name}
          </b>
        ))}
        {notes.map(({ text, color, toss, place }) => (
          <span
            key={text}
            className={color}
            style={{
              left: `${(tidy ? place : toss)[0]}%`,
              top: `${(tidy ? place : toss)[1]}%`,
              rotate: tidy ? "0deg" : `${toss[2]}deg`,
            }}
          >
            {text}
          </span>
        ))}
      </div>
      <button className="cta" onClick={() => setTidy(!tidy)}>
        {tidy ? "Bagunçar de novo" : "Arrumar"}
      </button>
    </>
  );
}

export default function Landing() {
  return (
    <div className="landing">
      <header className="wide">
        <Brand />
        <nav aria-label="Nesta página">
          <a href="#quadro">Quadro e documento</a>
          <a href="#diagramas">Diagramas</a>
          <a href="#ia">Sua IA</a>
          <a href="#juntos">Juntos</a>
        </nav>
        <div className="enter">
          <a href="#entrar">Entrar</a>
          {signupEnabled && (
            <a className="cta" href="#criar-conta">
              Criar conta
            </a>
          )}
        </div>
      </header>
      <main>
        <section className="wide hero">
          <div className="pair">
            <h1>
              Do rabisco
              <br />
              ao{" "}
              <span className="under">
                plano.
                <Stroke
                  box="0 0 300 46"
                  d="M6 24C50 8 100 6 130 20C156 34 118 46 116 31C116 14 200 10 292 20"
                />
              </span>
            </h1>
            <div>
              <p>
                Um quadro branco e um documento na mesma tela. Desenhe sozinho,
                com amigos ou com a IA que você já usa.
              </p>
              <a className="cta" href={start}>
                Começar a desenhar
              </a>
            </div>
          </div>
          <picture id="quadro" className="window">
            <source
              media="(max-width: 700px)"
              srcSet={celular}
              width="824"
              height="1678"
            />
            <img
              src={ladoALado}
              width="2880"
              height="1720"
              fetchPriority="high"
              alt="Um texto sobre uma loja de camisetas ao lado do desenho de como o pedido anda."
            />
          </picture>
        </section>
        <section className="wide">
          <div className="pair">
            <h2>
              Jogue tudo.
              <br />
              Arrume depois.
            </h2>
            <p>
              Um botão junta o que combina e separa o que não combina. As notas
              continuam sendo as suas.
            </p>
          </div>
          <Notes />
        </section>
        <div className="soft" id="diagramas">
          <section className="wide write">
            <div>
              <h2>
                Escreva.
                <br />
                Ele desenha.
              </h2>
              <p>
                Cada nome vira uma caixa. Cada sinal de maior vira uma seta.
              </p>
              <pre>
                Cliente &gt; Site{"\n"}Site &gt; API da loja{"\n"}API da loja
                &gt; Bot do Discord{"\n"}API da loja &gt; Postgres{"\n"}API da
                loja &gt; Stripe
              </pre>
            </div>
            <img
              src={diagrama}
              width="1960"
              height="920"
              loading="lazy"
              alt="O texto virou um desenho: cliente, site, API da loja, Discord, Postgres e Stripe ligados por setas."
            />
          </section>
        </div>
        <div className="night" id="ia">
          <section className="wide">
            <div className="pair">
              <h2>
                A sua IA.
                <br />
                No seu quadro.
              </h2>
              <p>
                Conecte o Claude Code ou o Codex do seu computador e peça sem
                sair do desenho. Ela propõe, você decide se fica.
              </p>
            </div>
            <picture className="window">
              <source
                media="(max-width: 700px)"
                srcSet={suaIaCelular}
                width="824"
                height="1678"
              />
              <img
                src={suaIa}
                width="2880"
                height="1720"
                loading="lazy"
                alt="A IA propôs um Redis tracejado ao lado da API da loja, com os botões Desfazer e Manter."
              />
            </picture>
          </section>
        </div>
        <section className="wide together" id="juntos">
          <img
            src={juntos}
            width="1240"
            height="1080"
            loading="lazy"
            alt="Ana e Caio comentam no desenho enquanto Bia mexe nele."
          />
          <div>
            <h2>
              Todo mundo
              <br />
              no mesmo traço.
            </h2>
            <dl>
              <dt>Comentários com a cor de cada um</dt>
              <dd>Você bate o olho e sabe quem falou.</dd>
              <dt>Kanban dentro do desenho</dt>
              <dd>A tarefa fica ao lado da ideia que criou ela.</dd>
              <dt>No celular, por voz</dt>
              <dd>Aponte uma peça, fale, e o desenho cresce.</dd>
              <dt>Histórico</dt>
              <dd>Volte ao quadro de ontem sem perder o de hoje.</dd>
            </dl>
          </div>
        </section>
        <section className="wide last">
          <h2>Só falta a sua ideia.</h2>
          <Stroke
            box="0 0 520 60"
            d="M6 34C90 4 170 8 214 28C250 46 196 58 192 40C190 16 330 10 512 28"
          />
          <a className="cta" href={start}>
            Começar a desenhar
          </a>
        </section>
      </main>
      <footer className="wide">
        <Brand />
        <span>
          Feito com o editor aberto do{" "}
          <a href="https://excalidraw.com" target="_blank" rel="noreferrer">
            Excalidraw
          </a>
        </span>
      </footer>
    </div>
  );
}
