// Gera src/lib/icons-mais.json a partir de simple-icons (CC0) e lucide (ISC): node scripts/gerar-icones.mjs
import { readFileSync, writeFileSync } from "node:fs";
import * as marcas from "simple-icons";
import * as antigas from "simple-icons-9";
import { icons as traços } from "lucide-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// Ícones simples que também atendem por outros nomes
const SINONIMOS = { Webhook: "api,integração", LayoutDashboard: "painel,admin,administração", ClipboardList: "formulário,cadastro", TicketPercent: "cupom", Headset: "suporte,atendimento", Utensils: "restaurante,comida", ChefHat: "cozinha", BookOpen: "catálogo", Newspaper: "blog,notícias", Factory: "indústria", Coins: "financeiro", Briefcase: "trabalho,vendedor", UserPlus: "novo usuário", MemoryStick: "cache", Undo2: "devolução,troca", BadgeCheck: "aprovado", CircleX: "recusado,cancelado", MessagesSquare: "conversa", HeartPulse: "saúde", Warehouse: "depósito,galpão" };
const NOMES = { amazonaws: "AWS" };
const faltam = [];
// Marcas que pediram para sair do pacote atual continuam na versão 9.
const porSlug = new Map([...Object.values(antigas), ...Object.values(marcas)].map((m) => [m.slug, m]));
const marca = (slug, apelidos, grupo) => {
  const m = porSlug.get(slug.replace(".", "dot"));
  if (!m) return void faltam.push(slug);
  // Marcas quase pretas somem no tema escuro: o traço neutro do quadro inverte com o tema.
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m.hex.slice(i, i + 2), 16));
  const cor = r + g + b < 130 || r + g + b > 700 ? "#1e1e1e" : `#${m.hex.toLowerCase()}`;
  return { id: slug, nome: NOMES[slug] ?? m.title, grupo, cor, apelidos, d: m.path };
};
const PT = (nome, apelidos) => (apelidos[0] ? apelidos[0][0].toUpperCase() + apelidos[0].slice(1) : nome);
const traço = (nome, apelidos) => {
  const Icone = traços[nome];
  if (!Icone) return void faltam.push(nome);
  const svg = renderToStaticMarkup(createElement(Icone)).replace(/^<svg[^>]*>|<\/svg>$/g, "").replaceAll('"', "'");
  return { id: `l-${nome.toLowerCase()}`, nome: PT(nome, apelidos), grupo: "geral", apelidos, svg };
};

// Os 348 primeiros já estão em quadros salvos: o arquivo deles não muda nunca.
const base = JSON.parse(readFileSync("src/lib/icons.json", "utf8"));
const tem = new Set(base.map((i) => i.id));
const mais = [];
const junta = (icone) => { if (icone && !tem.has(icone.id)) { tem.add(icone.id); mais.push(icone); } };
const [, tecnologia, servicos] = readFileSync("scripts/marcas.txt", "utf8").split(/^# .*$/m);
for (const [grupo, texto] of [["tecnologia", tecnologia], ["servicos", servicos]])
  for (const item of texto.split(",").map((t) => t.trim()).filter(Boolean)) {
    // "slug:apelido|apelido"; se só o apelido for o slug de verdade, ele vale.
    const [nome, resto = ""] = item.split(":");
    const outros = resto.split("|").filter(Boolean);
    const slug = [nome, ...outros].find((s) => porSlug.has(s)) ?? nome;
    if (!tem.has(slug)) junta(marca(slug, [nome, ...outros].filter((s) => s !== slug), grupo));
  }
// Palavras dos nomes do Lucide em português, para a busca
const palavras = JSON.parse(readFileSync("scripts/lucide-pt.json", "utf8"));
for (const nome of Object.keys(traços)) {
  if (tem.has(`l-${nome.toLowerCase()}`)) continue;
  const partes = nome.replace(/([a-z])([A-Z0-9])/g, "$1 $2").replace(/([0-9])([A-Z])/g, "$1 $2").split(" ");
  const pt = partes.map((p) => palavras[p.toLowerCase()]).filter(Boolean);
  const icone = traço(nome, []);
  if (icone) junta({ ...icone, nome: pt.length === partes.length ? PT(nome, [pt.join(" ")]) : partes.join(" "), apelidos: [...new Set([partes.join(" ").toLowerCase(), ...(SINONIMOS[nome]?.split(",") ?? []), pt.join(" "), ...pt])].filter(Boolean) });
}
// Marcas que o simple-icons não tem, quase todas brasileiras, já no tamanho 24 e nas cores delas.
for (const icone of JSON.parse(readFileSync("scripts/marcas-extras.json", "utf8"))) junta(icone);
writeFileSync("src/lib/icons-mais.json", JSON.stringify(mais));
const conta = (g) => [...base, ...mais].filter((i) => i.grupo === g).length;
console.log(`tecnologia ${conta("tecnologia")}, serviços ${conta("servicos")}, gerais ${conta("geral")}. Fora dos pacotes: ${faltam.join(", ") || "nenhum"}`);
