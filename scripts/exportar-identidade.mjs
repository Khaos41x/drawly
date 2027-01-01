// Desenha rostos, cenas e o Otto em public/identidade: node scripts/exportar-identidade.mjs [outra pasta]
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { cor } from "./identidade/base.mjs";
import { CENAS, cena } from "./identidade/cenas.mjs";
import { ESTADOS, ottoSvg } from "./identidade/estados.mjs";
import { rosto, ROSTOS } from "./identidade/rostos.mjs";

const destino = process.argv[2] ?? "public/identidade";
const gravar = (nome, dados) => {
  const arquivo = path.join(destino, nome);
  mkdirSync(path.dirname(arquivo), { recursive: true });
  writeFileSync(arquivo, dados);
};
const desenhos = [];
for (const nome of Object.keys(CENAS)) {
  desenhos.push([`artes/${nome}`, cor(cena(nome, 720, 585))], [`artes/escuro/${nome}`, cor(cena(nome, 720, 585), "escuro")]);
  gravar(`artes/quadro/${nome}.svg`, cor(cena(nome, 640, 520)));
}
for (const estado of ESTADOS) desenhos.push([`ia/${estado}`, cor(ottoSvg(estado, 128, { p: true }))], [`ia/grande/${estado}`, cor(ottoSvg(estado, 400))]);
// No quadro cada rosto tem o seu fundo pastel, os quatro da identidade.
const PASTEL = ["#ffeab0", "#dcebff", "#ddf1d8", "#ffdfd6"];
for (const [i, nome] of Object.keys(ROSTOS).entries()) desenhos.push([`rostos/${nome}`, cor(rosto(nome, 128, { p: true }))], [`rostos/grandes/${nome}`, cor(rosto(nome, 400, { p: true, fundo: PASTEL[i % 4] }))]);

const navegador = await chromium.launch({ channel: "chrome" });
const pagina = await navegador.newPage();
for (const [nome, svg] of desenhos) {
  const webp = await pagina.evaluate(async (svg) => {
    const imagem = new Image();
    imagem.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
    await imagem.decode();
    const tela = Object.assign(document.createElement("canvas"), { width: imagem.width, height: imagem.height });
    tela.getContext("2d").drawImage(imagem, 0, 0);
    return tela.toDataURL("image/webp", 0.9).split(",")[1];
  }, svg);
  gravar(`${nome}.webp`, Buffer.from(webp, "base64"));
}
await navegador.close();
console.log(`${desenhos.length} desenhos em ${destino}.`);
