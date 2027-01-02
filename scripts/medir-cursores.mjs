// Mede o movimento das mãos do Otto quadro a quadro: paradas, freadas bruscas, pulos e quadros perdidos.
//   node scripts/medir-cursores.mjs [fast|um] [pasta das fotos]
// Precisa dos mesmos serviços de test-ao-vivo.mjs.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { abrir, ligarComputador, novo, pedir, nav } from "./ao-vivo-base.mjs";

const fast = process.argv[2] !== "um",
  pasta = process.argv[3],
  conta = process.env.CONTA ?? "ana";
const computador = await ligarComputador(conta);
try {
  const p = await abrir(conta, await novo(), "quadro", {
    "cloud-theme": "dark",
    "drawly-ia-escolha": JSON.stringify({ fast }),
  });
  await p.evaluate(() => {
    const d = (window.diario = { maos: new Map(), quadros: [] });
    const olhar = (agora) => {
      const maos = [...document.querySelectorAll(".live-scene .live-cursor")];
      if (maos.length) d.quadros.push(agora);
      const escala = Number(
        document
          .querySelector(".live-scene")
          ?.style.transform.match(/scale\(([\d.]+)/)?.[1] ?? 1,
      );
      for (const m of maos) {
        const [x, y] = m.style.transform
          .match(/-?[\d.]+/g)
          .map((n) => n * escala);
        if (!d.maos.has(m)) d.maos.set(m, []);
        d.maos
          .get(m)
          .push([agora, x, y, document.querySelectorAll(".live-ink").length]);
      }
      requestAnimationFrame(olhar);
    };
    requestAnimationFrame(olhar);
  });
  await pedir(p, "Faça um system design do X");
  await p
    .locator(".live-ink")
    .first()
    .waitFor({ state: "attached", timeout: 40000 });
  if (pasta) {
    mkdirSync(pasta, { recursive: true });
    for (let i = 0; i < 6; i++) {
      await p.screenshot({ path: path.join(pasta, `${i}.png`) });
      await p.waitForTimeout(450);
    }
  }
  await p.locator(".ai-change").waitFor({ timeout: 60000 });
  await p.waitForTimeout(600);
  const { maos, quadros } = await p.evaluate(() => ({
    maos: [...diario.maos.values()],
    quadros: diario.quadros,
  }));
  if (pasta)
    writeFileSync(path.join(pasta, "trajetorias.json"), JSON.stringify(maos));
  const inicio = Math.min(
      ...maos.flatMap((m) => m.filter((a) => a[3]).map((a) => a[0])),
    ),
    fim = Math.max(
      ...maos.flatMap((m) => m.filter((a) => a[3]).map((a) => a[0])),
    );
  const vaos = quadros.slice(1).map((q, i) => q - quadros[i]),
    dentro = quadros
      .slice(1)
      .map((q, i) => [q, vaos[i]])
      .filter(([q]) => q > inicio && q < fim)
      .map(([, v]) => v)
      .toSorted((a, b) => a - b);
  let paradas = 0,
    maior = 0,
    parado = 0,
    vivo = 0,
    pulo = 0,
    trancos = 0,
    amostras = 0;
  for (const m of maos) {
    const t = m.filter((a) => a[0] >= inicio && a[0] <= fim);
    let desde = null,
      antes = null;
    for (let i = 1; i < t.length; i++) {
      const dt = t[i][0] - t[i - 1][0];
      if (dt <= 0) continue;
      const passo = [t[i][1] - t[i - 1][1], t[i][2] - t[i - 1][2]],
        anda = Math.hypot(...passo),
        v = passo.map((c) => c / dt);
      vivo += dt;
      amostras++;
      pulo = Math.max(pulo, anda / Math.max(1, dt / 16.7));
      if (anda / dt < 0.006) {
        parado += dt;
        desde ??= t[i - 1][0];
      } else {
        if (desde !== null && t[i - 1][0] - desde > 90) {
          paradas++;
          maior = Math.max(maior, t[i - 1][0] - desde);
        }
        desde = null;
      }
      // Tranco: a velocidade muda mais de 1,2 px/ms de um quadro para o outro.
      if (antes && Math.hypot(v[0] - antes[0], v[1] - antes[1]) > 1.2)
        trancos++;
      antes = v;
    }
  }
  console.log(
    JSON.stringify({
      modo: fast ? "fast" : "um",
      maos: maos.length,
      duracao_ms: Math.round(fim - inicio),
      quadros_s: Math.round((dentro.length / (fim - inicio)) * 1000),
      pior_quadro_ms: Math.round(dentro.at(-1)),
      p95_ms: Math.round(dentro[Math.floor(dentro.length * 0.95)]),
      quadros_acima_de_34ms: dentro.filter((v) => v > 34).length,
      congelado_pct: Math.round((parado / vivo) * 100),
      paradas,
      maior_parada_ms: Math.round(maior),
      pulo_px: Math.round(pulo),
      trancos_pct: +((trancos / amostras) * 100).toFixed(1),
    }),
  );
} finally {
  computador.desligar();
  await nav.close();
}
