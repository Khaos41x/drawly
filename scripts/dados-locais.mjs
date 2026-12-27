// Exemplos fictícios para o backend local: node scripts/dados-locais.mjs [url]
import { createClient } from "@supabase/supabase-js";
import { pathToFileURL } from "node:url";

let semente = 1;
export const base = (type, x, y, width, height, extra = {}) => ({
  id: `el${++semente}`, type, x, y, width, height, angle: 0, strokeColor: "#1e1e1e", backgroundColor: "transparent", fillStyle: "solid",
  strokeWidth: 2, strokeStyle: "solid", roughness: 1, opacity: 100, groupIds: [], frameId: null, index: null, roundness: type === "rectangle" ? { type: 3 } : null,
  seed: semente * 7919, version: 1, versionNonce: semente * 31, isDeleted: false, boundElements: [], updated: 1, link: null, locked: false, ...extra,
});
export function caixa(texto, x, y, w = 150, h = 64, extra = {}) {
  const forma = base(extra.type ?? "rectangle", x, y, w, h, extra);
  const largura = texto.length * 10.6, rotulo = base("text", x + (w - largura) / 2, y + h / 2 - 12.5, largura, 25, {
    text: texto, originalText: texto, fontSize: 20, fontFamily: 5, textAlign: "center", verticalAlign: "middle", containerId: forma.id, lineHeight: 1.25, autoResize: true, roundness: null,
  });
  forma.boundElements = [{ type: "text", id: rotulo.id }];
  return [forma, rotulo];
}
export function seta([a], [b]) {
  const x = a.x + a.width + 6, y = a.y + a.height / 2, dx = b.x - 6 - x, dy = b.y + b.height / 2 - y;
  const s = base("arrow", x, y, Math.abs(dx), Math.abs(dy), {
    points: [[0, 0], [dx, dy]], lastCommittedPoint: null, startArrowhead: null, endArrowhead: "arrow", elbowed: false, roundness: { type: 2 },
    startBinding: { elementId: a.id, focus: 0, gap: 6 }, endBinding: { elementId: b.id, focus: 0, gap: 6 },
  });
  for (const forma of [a, b]) forma.boundElements.push({ type: "arrow", id: s.id });
  return s;
}
export const cena = (elements) => ({ type: "excalidraw", version: 2, source: "Drawly", elements: elements.flat(), appState: { viewBackgroundColor: "#ffffff" } });

export async function entrar(url, nome) {
  const cliente = createClient(url, "local", { auth: { persistSession: false } });
  const { data, error } = await cliente.auth.signInWithPassword({ email: `${nome}@example.com`, password: "teste1234" });
  if (error) throw error;
  const rpc = async (f, args = {}) => {
    const r = await cliente.rpc(f, args);
    if (r.error) throw Object.assign(new Error(`${f}: ${r.error.message}`), r.error);
    return Array.isArray(r.data) && f !== "drawly_buscar" ? r.data[0] : r.data;
  };
  return { cliente, rpc, id: data.user.id };
}
export async function semear(url, espaco = "Loja de camisetas") {
  const ana = await entrar(url, "ana"), bia = await entrar(url, "bia");
  const op = () => crypto.randomUUID();
  const pasta = await ana.rpc("criar_pasta", { p_nome: espaco });
  await bia.rpc("drawly_space_entrar", { p_codigo: await ana.rpc("drawly_space_link", { p_id: pasta.id }) });
  const criar = async (titulo, elementos, p_pasta_id = pasta.id) => {
    const quadro = await ana.rpc("criar_quadro", { p_id: op(), p_titulo: titulo, p_operacao_id: op(), p_pasta_id });
    if (elementos)
      await ana.rpc(quadro.colaborativo ? "salvar_quadro_compartilhado" : "salvar_quadro", { p_id: quadro.id, p_revisao: quadro.revisao, p_operacao_id: op(), p_conteudo: cena(elementos) });
    return quadro.id;
  };
  await criar("Ideias de estampa", [caixa("Gato astronauta", 0, 0, 200, 80, { type: "ellipse" })], null);
  await criar("DER da biblioteca", (() => { const a = caixa("Livro", 0, 0), b = caixa("tem", 240, -10, 120, 88, { type: "diamond" }), c = caixa("Autor", 450, 0); return [a, b, c, seta(a, b), seta(b, c)]; })(), null);
  const texto = await criar("Textos do site");
  await ana.rpc("drawly_documento_salvar", { p_quadro: texto, p_revisao: 0, p_estado: "", p_blocos: [], p_texto: "Camiseta boa não precisa de discurso. Três estampas, algodão grosso e entrega que chega.\nO valor do frete aparece antes do botão de comprar.", p_principal: true });
  const cliente = caixa("Cliente", 0, 40, 130, 64, { type: "ellipse" }), site = caixa("Site", 230, 20), api = caixa("API da loja", 480, 90, 170, 72, { strokeColor: "#1971c2", backgroundColor: "#dbe4ff" });
  const bot = caixa("Bot do Discord", 180, 200, 180), banco = caixa("Postgres", 470, 270), stripe = caixa("Stripe", 760, 200);
  const nota = base("text", 200, 290, 190, 50, { text: "Frete grátis acima\nde quanto?", originalText: "Frete grátis acima\nde quanto?", fontSize: 20, fontFamily: 5, textAlign: "left", verticalAlign: "top", containerId: null, lineHeight: 1.25, autoResize: true, roundness: null });
  const loja = await criar("Loja de camisetas", [cliente, site, api, bot, banco, stripe, seta(cliente, site), seta(site, api), seta(api, stripe), nota]);
  const cartao = (titulo, extra = {}) => ({ id: op(), titulo, ...extra });
  const kanban = op();
  await ana.rpc("drawly_kanban_criar", { p_id: kanban, p_titulo: "Lançamento", p_quadro: loja, p_conteudo: { colunas: [
    { id: op(), nome: "A fazer", cartoes: [cartao("Testar o aviso no Discord com pedido de mentira", { prazo: new Date().toLocaleDateString("sv"), pessoa: ana.id }), cartao("Fotografar as estampas na luz do dia", { pessoa: bia.id }), cartao("Escrever a página de trocas")] },
    { id: op(), nome: "Fazendo", cartoes: [cartao("Preço final com frete", { pessoa: ana.id, quadro: loja })] },
    { id: op(), nome: "Pronto", cartoes: [cartao("Escolher três estampas", { pessoa: bia.id }), cartao("Conta de pagamento aprovada")] },
  ] } });
  const conversa = op();
  await bia.rpc("drawly_comentar", { p_id: conversa, p_quadro: loja, p_texto: `E se o pagamento for recusado? @[Ana](${ana.id}) você cuida disso?`, p_ancora: { x: 660, y: 330 }, p_mencoes: [ana.id] });
  await ana.rpc("drawly_comentar", { p_id: op(), p_quadro: loja, p_texto: "Cuido. O pedido fica guardado por um dia.", p_pai: conversa });
  await bia.rpc("drawly_comentar", { p_id: op(), p_quadro: loja, p_texto: "Dá para aceitar Pix aqui também.", p_ancora: { x: 900, y: 120 } });
  return { pasta: pasta.id, loja, texto, kanban, conversa, ana, bia };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { loja } = await semear(process.argv[2] ?? "http://127.0.0.1:54321");
  console.log(`Exemplos criados. Quadro: ${loja}`);
  process.exit(0);
}
