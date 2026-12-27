// Entrega nos endereços antigos (*.pages.dev) o mesmo site da Vercel, sempre na versão atual.
// Não redireciona: rascunhos e sessões ficam presos ao endereço em que nasceram.
const SITE = "https://usedrawly.vercel.app";

export default {
  async fetch(pedido) {
    if (pedido.method !== "GET" && pedido.method !== "HEAD") return new Response(null, { status: 405 });
    const { pathname, search } = new URL(pedido.url);
    const cabecalhos = new Headers();
    for (const nome of ["accept", "if-none-match", "range"]) {
      const valor = pedido.headers.get(nome);
      if (valor) cabecalhos.set(nome, valor);
    }
    return fetch(SITE + pathname + search, { method: pedido.method, headers: cabecalhos });
  },
};
