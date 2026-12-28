// Transforma os desenhos da identidade em WebP leves: node scripts/exportar-identidade.mjs <pasta com avatares, ia e artes>
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

const origem = process.argv[2];
if (!origem) throw new Error("Diga a pasta dos desenhos.");
const lotes = [
  ["avatares/pequenos", "rostos", 128],
  ["avatares", "rostos/grandes", 400],
  ["ia/pequena", "ia", 128],
  ["ia", "ia/grande", 400],
  ["artes", "artes", 720],
  ["artes/escuro", "artes/escuro", 720],
];
const navegador = await chromium.launch({ channel: "chrome" });
const pagina = await navegador.newPage();
for (const [de, para, largura] of lotes) {
  const destino = path.join("public/identidade", para);
  await mkdir(destino, { recursive: true });
  for (const nome of (await readdir(path.join(origem, de))).filter((n) => n.endsWith(".svg"))) {
    const svg = await readFile(path.join(origem, de, nome), "base64");
    const webp = await pagina.evaluate(async ([svg, largura]) => {
      const imagem = new Image();
      imagem.src = `data:image/svg+xml;base64,${svg}`;
      await imagem.decode();
      const tela = document.createElement("canvas");
      tela.width = largura;
      tela.height = Math.round((largura * imagem.height) / imagem.width);
      tela.getContext("2d").drawImage(imagem, 0, 0, tela.width, tela.height);
      return tela.toDataURL("image/webp", 0.86).split(",")[1];
    }, [svg, largura]);
    await writeFile(path.join(destino, nome.replace(".svg", ".webp")), Buffer.from(webp, "base64"));
  }
}
await navegador.close();
