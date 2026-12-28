// Regenera ícones e imagens de prévia a partir do traço vetorial da marca: node scripts/build-brand.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const dir = "public/brand";
const art = `<defs><linearGradient id="t" x1="79" y1="86" x2="700" y2="1180" gradientUnits="userSpaceOnUse"><stop stop-color="#1d1e27"/><stop offset=".5" stop-color="#0b0b10"/><stop offset="1" stop-color="#050507"/></linearGradient><linearGradient id="a" x1="300" y1="700" x2="950" y2="940" gradientUnits="userSpaceOnUse"><stop stop-color="#69b8ff"/><stop offset=".45" stop-color="#3d86ff"/><stop offset="1" stop-color="#2b5cff"/></linearGradient></defs>`;
const glyph = `<path d="M516 705C411 689 298 746 298 843C298 922 376 950 452 943C586 930 668 858 786 858C856 858 902 884 927 919" fill="none" stroke="url(#a)" stroke-width="76" stroke-linecap="round"/><path fill="#f8f6f2" d="M801 314A101 101 0 0 1 969 426L796 680Q786 693 770 697C746 650 686 600 621 592Q625 578 635 563ZM617 611C674 614 728 660 752 708L634 785C615 797 593 785 595 762Z"/>`;
// The mark is centred at (621, 627); `side` is how much canvas surrounds it.
const icon = (side, radius) => {
  const x = 621 - side / 2;
  const y = 627 - side / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${side} ${side}">${art}<rect x="${x}" y="${y}" width="${side}" height="${side}" rx="${side * radius}" fill="url(#t)"/>${glyph}</svg>`;
};
const tile = icon(1010, 0.235);
const small = icon(880, 0.22);
writeFileSync(`${dir}/drawly-icon.svg`, small);

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
async function render(html, width, height, path) {
  await page.setViewportSize({ width, height });
  await page.setContent(
    `<style>*{margin:0;box-sizing:border-box}body{width:${width}px;height:${height}px;overflow:hidden}svg{display:block}</style>${html}`,
  );
  await page.waitForTimeout(150);
  return page.screenshot({ path, omitBackground: true });
}
await render(small, 96, 96, `${dir}/drawly-icon-96.png`);
await render(icon(1060, 0), 180, 180, `${dir}/drawly-icon-180.png`);
await render(tile, 192, 192, `${dir}/drawly-icon-192.png`);
await render(tile, 512, 512, `${dir}/drawly-icon-512.png`);
await render(icon(1260, 0), 512, 512, `${dir}/drawly-icon-maskable.png`);

// ICO container with PNG entries, for clients that only request /favicon.ico.
const sizes = [16, 32, 48];
const images = [];
for (const size of sizes) images.push(await render(small, size, size));
const header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
sizes.forEach((size, i) => {
  const at = 6 + 16 * i;
  header.writeUInt8(size, at);
  header.writeUInt8(size, at + 1);
  header.writeUInt16LE(1, at + 4);
  header.writeUInt16LE(32, at + 6);
  header.writeUInt32LE(images[i].length, at + 8);
  header.writeUInt32LE(offset, at + 12);
  offset += images[i].length;
});
writeFileSync("public/favicon.ico", Buffer.concat([header, ...images]));

// Everything that matters sits inside the central square: some apps crop to it.
const wordmark = readFileSync(`${dir}/drawly-wordmark.png`).toString("base64");
const card = (line) => `<style>
  body{background:#f5f5f7;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:"Segoe UI Variable Display","Segoe UI",system-ui}
  svg{width:196px}img{width:400px;margin-top:16px}p{font-size:37px;letter-spacing:-.015em;color:#6e6e73;margin-top:2px}
</style>${tile}<img src="data:image/png;base64,${wordmark}"><p>${line}</p>`;
await render(card("Desenhe junto, ao vivo."), 1200, 630, `${dir}/og.png`);
await render(
  card("Um convite para desenhar junto."),
  1200,
  630,
  `${dir}/og-space.png`,
);
const scene = readFileSync("public/identidade/artes/apresentar.webp").toString(
  "base64",
);
await render(
  `<style>
  body{background:#fff;display:flex;align-items:center;justify-content:center;gap:64px;font-family:"Segoe UI Variable Display","Segoe UI",system-ui}
  .cena{width:520px}div{width:400px}.nome{width:300px;margin-left:-36px}p{font-size:34px;line-height:1.3;letter-spacing:-.015em;color:#6e6e73;margin-top:22px}
</style><img class="cena" src="data:image/webp;base64,${scene}"><div><img class="nome" src="data:image/png;base64,${wordmark}"><p>Alguém mostrou<br>isto para você.</p></div>`,
  1200,
  630,
  `${dir}/og-nota.png`,
);
await browser.close();
