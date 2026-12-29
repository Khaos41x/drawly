import { Brand } from "../Brand";
import { signupEnabled } from "../lib/auth";
import celular from "./celular.webp";
import diagrama from "./diagrama.webp";
import juntos from "./juntos.webp";
import ladoALado from "./lado-a-lado.webp";
import notaCelular from "./nota-celular.webp";
import nota from "./nota.webp";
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

/** Where each note fell: x and y in % of the pile, and its tilt. */
const pile: [string, string, number, number, number][] = [
  ["estampa nova", "y", 1, 6, -8],
  ["fotos na luz do dia", "y", 52, 0, 7],
  ["frete?", "b", 26, 25, 4],
  ["trocas", "r", 6, 48, -3],
  ["etiqueta", "b", 60, 45, -9],
  ["cupom", "r", 39, 70, 6],
];
const columns: [string, string, string[]][] = [
  ["Produto", "y", ["estampa nova", "fotos na luz do dia"]],
  ["Entrega", "b", ["frete?", "etiqueta"]],
  ["Depois da venda", "r", ["trocas", "cupom"]],
];
/** Shows instead of telling: the mess on one side, the result on the other. */
function Notes() {
  return (
    <div className="notes">
      <div className="pile" aria-hidden="true">
        {pile.map(([text, color, left, top, tilt]) => (
          <span
            key={text}
            className={`note ${color}`}
            style={{ left: `${left}%`, top: `${top}%`, rotate: `${tilt}deg` }}
          >
            {text}
          </span>
        ))}
      </div>
      <Stroke
        box="0 0 150 60"
        d="M6 38C40 12 84 10 140 32M116 12C126 18 134 25 141 32C132 38 123 45 118 54"
      />
      <div className="columns">
        {columns.map(([name, color, texts]) => (
          <section key={name}>
            <h3>{name}</h3>
            {texts.map((text) => (
              <span key={text} className={`note ${color}`}>
                {text}
              </span>
            ))}
          </section>
        ))}
      </div>
    </div>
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
          <a href="#link">Link para ler</a>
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
                O Otto pensa com a sua assinatura do Claude ou do ChatGPT, ou
                com a sua chave. Ele propõe, você decide se fica.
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
                alt="O Otto propôs um Redis tracejado ao lado da API da loja, com a conversa e os botões Desfazer e Manter."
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
            alt="Caio pergunta no desenho e Ana responde ali mesmo. Bia deixou outro comentário."
          />
          <div>
            <h2>
              Todo mundo
              <br />
              no mesmo traço.
            </h2>
            <dl>
              <dt>Comentários com o rosto de cada um</dt>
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
        <div className="soft" id="link">
          <section className="wide">
            <div className="pair">
              <h2>
                Mande o link.
                <br />É só ler.
              </h2>
              <p>
                O texto e o desenho viram uma página limpa. Quem recebe abre sem
                criar conta, e você desliga quando quiser.
              </p>
            </div>
            <picture className="window">
              <source
                media="(max-width: 700px)"
                srcSet={notaCelular}
                width="824"
                height="1678"
              />
              <img
                src={nota}
                width="2880"
                height="1720"
                loading="lazy"
                alt="A página que a pessoa recebe: o texto da loja de um lado, o desenho do outro."
              />
            </picture>
          </section>
        </div>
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
        <nav aria-label="Rodapé">
          <a href="#entrar">Entrar</a>
          {signupEnabled && <a href="#criar-conta">Criar conta</a>}
        </nav>
      </footer>
    </div>
  );
}
