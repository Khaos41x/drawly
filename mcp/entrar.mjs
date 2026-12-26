import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { criarCliente } from "./nuvem.mjs";

// Endereço já autorizado no Supabase (o mesmo do `npm run dev`).
const ENDERECO = "http://127.0.0.1:5173/";
const PRAZO_MS = 10 * 60 * 1000;

const pagina = (corpo) => `<!doctype html><html lang="pt-BR"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Conectar o Drawly</title>
<style>
:root{color-scheme:light dark}
body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.5 system-ui,sans-serif;background:light-dark(#fff,#0a0a0a);color:light-dark(#1d1d1f,#f5f5f7)}
main{width:min(320px,calc(100vw - 48px))}
h1{font-size:28px;line-height:1.15;letter-spacing:-.02em;margin:0 0 8px}
p{margin:0 0 28px;color:light-dark(#6e6e73,#a1a1a6)}
label{display:block;font-size:14px;margin-bottom:16px}
input,button,a{box-sizing:border-box;width:100%;font:inherit;border-radius:10px;padding:11px 14px}
input{display:block;margin-top:6px;border:1px solid light-dark(#86868b,#6e6e73);background:transparent;color:inherit}
button,a{display:block;text-align:center;border:0;cursor:pointer;text-decoration:none}
button{background:light-dark(#1d1d1f,#f5f5f7);color:light-dark(#fff,#0a0a0a)}
a{margin-top:12px;color:inherit;background:light-dark(#f5f5f7,#1d1d1f)}
</style><main>${corpo}</main></html>`;

let ativo;

/** Abre a página local de login. `concluido` resolve quando a sessão é gravada. */
export function iniciarEntrada(cliente) {
  if (ativo) return ativo;
  const segredo = randomBytes(24).toString("hex");
  const formulario = (erro = "") =>
    pagina(`<h1>Conectar o Drawly</h1><p role="status">${erro || "Entre com a sua conta para o Claude desenhar nos seus quadros."}</p>
<form method="post"><input type="hidden" name="segredo" value="${segredo}">
<label>E-mail<input name="email" type="email" autocomplete="username" required></label>
<label>Senha<input name="senha" type="password" autocomplete="current-password" required></label>
<button>Entrar</button></form><a href="/github">Continuar com GitHub</a>`);

  ativo = new Promise((prontoParaAbrir, falhar) => {
    let concluir;
    const concluido = new Promise((resolver) => (concluir = resolver));
    const servidor = createServer(async (pedido, resposta) => {
      const responder = (html, status = 200) =>
        resposta
          .writeHead(status, {
            "content-type": "text/html; charset=utf-8",
            "cache-control": "no-store",
            "referrer-policy": "no-referrer",
            "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
          })
          .end(html);
      const sucesso = () => {
        responder(pagina("<h1>Tudo certo.</h1><p>O Drawly está conectado. Pode fechar esta aba e voltar ao Claude.</p>"));
        encerrar(true);
      };
      try {
        const url = new URL(pedido.url, ENDERECO);
        if (pedido.headers.host !== new URL(ENDERECO).host) return responder("", 403);
        if (pedido.method === "POST") {
          let corpo = "";
          for await (const parte of pedido) if ((corpo += parte).length > 5000) return responder("", 413);
          const campos = new URLSearchParams(corpo);
          if (campos.get("segredo") !== segredo) return responder("", 403);
          const { error } = await cliente.auth.signInWithPassword({
            email: campos.get("email"),
            password: campos.get("senha"),
          });
          return error ? responder(formulario("E-mail ou senha incorretos, ou sem conexão."), 401) : sucesso();
        }
        if (url.pathname === "/github") {
          const { data, error } = await cliente.auth.signInWithOAuth({
            provider: "github",
            options: { redirectTo: ENDERECO, skipBrowserRedirect: true },
          });
          if (error) throw error;
          return resposta.writeHead(302, { location: data.url }).end();
        }
        if (url.searchParams.has("code")) {
          const { error } = await cliente.auth.exchangeCodeForSession(url.searchParams.get("code"));
          return error ? responder(formulario("O login não foi concluído. Tente de novo."), 401) : sucesso();
        }
        if (url.pathname !== "/") return responder("", 404);
        responder(formulario());
      } catch {
        responder(formulario("Não foi possível entrar. Verifique a conexão e tente de novo."), 500);
      }
    });
    const prazo = setTimeout(() => encerrar(false), PRAZO_MS);
    prazo.unref();
    function encerrar(ok) {
      clearTimeout(prazo);
      servidor.close();
      ativo = undefined;
      concluir(ok);
    }
    servidor.on("error", (erro) => {
      clearTimeout(prazo);
      ativo = undefined;
      falhar(
        erro.code === "EADDRINUSE"
          ? new Error("A porta 5173 está ocupada. Feche o `npm run dev` do Drawly e tente de novo.")
          : erro,
      );
    });
    servidor.listen(5173, "127.0.0.1", () => prontoParaAbrir({ endereco: ENDERECO, concluido }));
  });
  return ativo;
}

export function abrirNoNavegador(endereco) {
  const [comando, ...argumentos] =
    process.platform === "win32"
      ? ["rundll32", "url.dll,FileProtocolHandler", endereco]
      : [process.platform === "darwin" ? "open" : "xdg-open", endereco];
  spawn(comando, argumentos, { stdio: "ignore", detached: true }).on("error", () => undefined).unref();
}

export async function entrarPeloTerminal() {
  const { endereco, concluido } = await iniciarEntrada(criarCliente());
  console.log(`Entre com a sua conta em ${endereco}`);
  abrirNoNavegador(endereco);
  console.log((await concluido) ? "Drawly conectado." : "O prazo para entrar acabou. Rode de novo.");
  process.exit();
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await entrarPeloTerminal();
