import { chromium, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const e = process.env,
  url = e.CLOUD_TEST_APP_URL || "https://drawly-agu.pages.dev";
assert.equal(e.CLOUD_TEST_ALLOW_REMOTE, "dedicated-test-project");
assert.equal(e.CLOUD_TEST_PROJECT_REF, "mbhgkjekulzhdyvpgqge");
assert(
  [
    "https://drawly-agu.pages.dev",
    "https://excalidraw-cloud-7ya.pages.dev",
    "http://127.0.0.1:5182",
    "https://4ca91a98.excalidraw-cloud-7ya.pages.dev",
  ].includes(url),
);
const sb = createClient(e.VITE_SUPABASE_URL, e.VITE_SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { headers: { Authorization: `Bearer ${e.CLOUD_TEST_JWT_A}` } },
});
const auth = await sb.auth.getUser(e.CLOUD_TEST_JWT_A);
if (auth.error) throw new Error("Sessão fictícia inválida ou expirada");
const id = randomUUID(),
  title = `Estabilidade fictícia ${Date.now()}`;
const made = await sb.rpc("criar_quadro", {
  p_id: id,
  p_titulo: title,
  p_operacao_id: randomUUID(),
  p_pasta_id: null,
});
assert(!made.error);
const session = {
  access_token: e.CLOUD_TEST_JWT_A,
  refresh_token: "",
  token_type: "bearer",
  expires_at: JSON.parse(
    Buffer.from(e.CLOUD_TEST_JWT_A.split(".")[1], "base64url"),
  ).exp,
  user: auth.data.user,
};
const storageState = {
  cookies: [],
  origins: [
    {
      origin: url,
      localStorage: [
        {
          name: "sb-mbhgkjekulzhdyvpgqge-auth-token",
          value: JSON.stringify(session),
        },
      ],
    },
  ],
};

const dir = "outputs/auth-collaboration/performance";
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: process.env.PERF_SOFTWARE === "1" ? ["--disable-gpu"] : [],
});
const results = [];
let peerClient, peerSession;
if(e.PERF_COLLAB==="1") {
 const token=e.CLOUD_TEST_JWT_B;
 const u=await createClient(e.VITE_SUPABASE_URL,e.VITE_SUPABASE_PUBLISHABLE_KEY).auth.getUser(token);
 assert(!u.error);
 peerSession={access_token:token,refresh_token:"",token_type:"bearer",expires_at:JSON.parse(Buffer.from(token.split(".")[1],"base64url")).exp,user:u.data.user};
 peerClient=createClient(e.VITE_SUPABASE_URL,e.VITE_SUPABASE_PUBLISHABLE_KEY,{accessToken:async()=>token});
}

const elements = Array.from(
  { length: Number(e.PERF_ELEMENTS || 500) },
  (_, i) => ({
    id: `perf${i}`,
    type: "rectangle",
    x: 250 + (i % 25) * 30,
    y: 200 + Math.floor(i / 25) * 24,
    width: 24,
    height: 18,
    angle: 0,
    strokeColor: "#1e1e1e",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 1,
    strokeStyle: "solid",
    roughness: 1,
    opacity: 100,
    groupIds: [],
    frameId: null,
    index: null,
    roundness: null,
    seed: i + 1,
    version: 1,
    versionNonce: i + 50,
    isDeleted: false,
    boundElements: null,
    updated: 1,
    link: null,
    locked: false,
  }),
);
const scene = {
  type: "excalidraw",
  version: 2,
  source: "performance-fixture",
  elements,
  appState: {
    viewBackgroundColor: "#ffffff",
    gridSize: null,
    gridStep: 5,
    gridModeEnabled: false,
  },
};
const saved = await sb.rpc("salvar_quadro", {
  p_id: id,
  p_revisao: made.data.revisao,
  p_operacao_id: randomUUID(),
  p_conteudo: scene,
});
if (saved.error) throw saved.error;
for (const target of e.PERF_TARGET ? [e.PERF_TARGET] : ["cloud", "official"])
  for (const theme of e.PERF_THEME ? [e.PERF_THEME] : ["light", "dark"])
    for (let repeat = 0; repeat < Number(e.PERF_REPEATS || 3); repeat++) {
      const stepCount = Number(e.PERF_STEPS || 100);
      let fixtureTitle = title;
      let fixtureId = id;
      if (target === "cloud") {
        fixtureTitle = `${title}-${theme}-${repeat}`;
        fixtureId = randomUUID();
        const created = await sb.rpc("criar_quadro", {
          p_id: fixtureId,
          p_titulo: fixtureTitle,
          p_pasta_id: null,
          p_operacao_id: randomUUID(),
        });
        if (created.error) throw created.error;
        const seeded = await sb.rpc("salvar_quadro", {
          p_id: fixtureId,
          p_revisao: created.data.revisao,
          p_operacao_id: randomUUID(),
          p_conteudo: scene,
        });
        if (seeded.error) throw seeded.error;
        if(peerClient){
          const token=randomUUID().replaceAll("-","")+randomUUID().replaceAll("-","");
          const invite=await sb.rpc("drawly_criar_convite",{p_id:fixtureId,p_token:token,p_permissao:"editor"});if(invite.error)throw invite.error;
          const accepted=await peerClient.rpc("drawly_aceitar_convite",{p_token:token});if(accepted.error)throw accepted.error;
        }

      }
      const ctx = await browser.newContext({
        viewport: { width: 1280, height: 900 },
        deviceScaleFactor: 1,
        acceptDownloads: true,
        reducedMotion: "reduce",
        ...(target === "cloud" ? { storageState } : {}),
      });
      if (target === "official")
        await ctx.addInitScript(() => {
          delete window.showOpenFilePicker;
        });
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Performance.enable");
      await cdp.send("Emulation.setCPUThrottlingRate", {
        rate: Number(e.PERF_CPU || 4),
      });
      let saves = 0;
      page.on("request", (r) => {
        if (/\/rpc\/salvar_quadro(_compartilhado)?$/.test(r.url())) saves++;
      });
      await page.goto(target === "cloud" ? url : "https://excalidraw.com/");
      if (target === "cloud")
        await page
          .getByRole("button", { name: `Abrir ${fixtureTitle}`, exact: true })
          .click();
      else {
        await page.evaluate(() => {
          delete window.showOpenFilePicker;
        });
        await page.locator(".main-menu-trigger").click();
        const chooserPromise = page.waitForEvent("filechooser");
        await page.getByTestId("load-button").click();
        const chooser = await chooserPromise;
        writeFileSync(
          `${dir}/fixture.excalidraw`,
          JSON.stringify({
            ...scene,
            appState: {
              ...scene.appState,
              scrollX: 0,
              scrollY: 0,
              zoom: { value: 1 },
            },
            files: {},
          }),
        );
        await chooser.setFiles(`${process.cwd()}/${dir}/fixture.excalidraw`);
        await expect(page.getByText("EXCALIDRAW", { exact: true })).toHaveCount(
          0,
        );
      }
      await page.locator("canvas.interactive").waitFor();
      await page.waitForFunction(() => {
        const c = document.querySelector("canvas.static");
        if (!c) return false;
        const data = c
          .getContext("2d")
          .getImageData(0, 0, c.width, c.height).data;
        let min = 255,
          max = 0;
        for (let i = 0; i < data.length; i += 40) {
          if (data[i + 3]) {
            min = Math.min(min, data[i]);
            max = Math.max(max, data[i]);
          }
        }
        return max - min > 100;
      });
      await page.mouse.click(1100, 700);
      if (
        (await page
          .locator(".excalidraw")
          .evaluate((el) => el.classList.contains("theme--dark"))) !==
        (theme === "dark")
      )
        await page.keyboard.press("Alt+Shift+d");
      await expect
        .poll(() =>
          page
            .locator(".excalidraw")
            .evaluate((el) => el.classList.contains("theme--dark")),
        )
        .toBe(theme === "dark");
      if (e.PERF_FILTER === "none")
        await page.addStyleTag({
          content:
            ".excalidraw.theme--dark canvas.excalidraw__canvas {filter:none!important}",
        });
      if (e.PERF_FILTER === "matrix") {
        await page.evaluate(() => {
          const svg = document.createElementNS(
            "http://www.w3.org/2000/svg",
            "svg",
          );
          svg.setAttribute("width", "0");
          svg.setAttribute("height", "0");
          svg.innerHTML =
            '<defs><filter id="perf-dark-matrix" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values=".49364 -1.2298 -.12384 0 .93 -.36636 -.3698 -.12384 0 .93 -.36636 -1.2298 .73616 0 .93 0 0 0 1 0"/></filter></defs>';
          document.body.append(svg);
        });
        await page.addStyleTag({
          content:
            ".excalidraw.theme--dark canvas.excalidraw__canvas {filter:url(#perf-dark-matrix)!important}",
        });
      }
      await page.waitForTimeout(1500);
      if (repeat === 0)
        await page.screenshot({
          path: `${dir}/${e.PERF_LABEL || "baseline"}-${target}-${theme}.png`,
        });
      const filters = await page.locator("canvas").evaluateAll((es) =>
        es.map((el) => ({
          class: el.className,
          filter: getComputedStyle(el).filter,
          width: el.width,
          height: el.height,
        })),
      );
      let peerContext,peerPage;
      if(peerSession){
        peerContext=await browser.newContext({viewport:{width:1280,height:900},storageState:{cookies:[],origins:[{origin:url,localStorage:[{name:"sb-mbhgkjekulzhdyvpgqge-auth-token",value:JSON.stringify(peerSession)}]}]}});
        peerPage=await peerContext.newPage();await peerPage.goto(url+"/?quadro="+fixtureId);
        await peerPage.getByRole("button",{name:"Desenhar",exact:true}).waitFor();
        await expect.poll(()=>page.locator(".sharing-avatars").getAttribute("aria-label"),{timeout:20000}).toBe("2 participantes online");
      }
      await page.evaluate(() => {
        window.perfFrames = [];
        window.perfTasks = [];
        window.perfActive = true;
        let previous = performance.now();
        function frame(now) {
          if (!window.perfActive) return;
          window.perfFrames.push(now - previous);
          previous = now;
          requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
        new PerformanceObserver((list) =>
          window.perfTasks.push(...list.getEntries().map((x) => x.duration)),
        ).observe({ type: "longtask", buffered: false });
      });
      if (e.PERF_TRACE === "1")
        await cdp.send("Tracing.start", {
          categories: "devtools.timeline,v8",
          transferMode: "ReturnAsStream",
        });
      if (e.PERF_PREPARE_ONLY === "1") {
        await page.screenshot({
          path: `${dir}/verified-${target}-${theme}.png`,
        });
        await ctx.close();
        continue;
      }
      let peerMoving=!!peerPage;
      const peerMotion=peerPage?(async()=>{let i=0;while(peerMoving){await peerPage.mouse.move(850+(i%20)*3,650+(i%5)*5);i++;await peerPage.waitForTimeout(150);}})():Promise.resolve();
      const before = (await cdp.send("Performance.getMetrics")).metrics;
      if (e.PERF_ACTION === "draw") {
        await page.keyboard.press("7");
        const nativeButton = page.getByRole("button", {
          name: /^(Desenhar|Draw)$/,
        });
        if (await nativeButton.count())
          await expect(nativeButton).toHaveAttribute("aria-pressed", "true");
        else
          await expect(
            page.getByRole("radio", { name: /^(Desenhar|Draw)$/ }),
          ).toBeChecked();
        await page.mouse.move(600, 400);
        await page.mouse.down();
        for (let i = 0; i < stepCount; i++)
          await page.mouse.move(
            stepCount > 100 ? 600 + 180 * Math.sin(i / 40) : 600 + i * 2,
            400 + Math.sin(i / 6) * 60,
          );
        await page.mouse.up();
      } else if (e.PERF_ACTION === "drag") {
        await page.mouse.click(262, 209);
        await page.mouse.move(262, 209);
        await page.mouse.down();
        for (let i = 0; i < stepCount; i++)
          await page.mouse.move(
            262 + 100 * Math.sin(i / 15),
            209 + 80 * Math.sin(i / 10),
          );
        await page.mouse.up();
      } else {
        await page.mouse.move(700, 450);
        await page.keyboard.down("Space");
        await page.mouse.down();
        for (let i = 0; i < stepCount; i++)
          await page.mouse.move(
            700 + 180 * Math.sin(i / 15),
            450 + 100 * Math.cos(i / 15),
          );
        await page.mouse.up();
        await page.keyboard.up("Space");
      }
      if (e.PERF_TRACE === "1") {
        const done = new Promise((resolve) =>
          cdp.once("Tracing.tracingComplete", resolve),
        );
        await cdp.send("Tracing.end");
        const { stream } = await done;
        let raw = "";
        for (;;) {
          const chunk = await cdp.send("IO.read", { handle: stream });
          raw += chunk.data;
          if (chunk.eof) break;
        }
        await cdp.send("IO.close", { handle: stream });
        writeFileSync(
          `${dir}/${e.PERF_LABEL}-${target}-${theme}.trace.json`,
          raw,
        );
      }
      peerMoving=false;await peerMotion;
      const after = (await cdp.send("Performance.getMetrics")).metrics;
      const measured = await page.evaluate(() => {
        window.perfActive = false;
        return { frames: window.perfFrames, tasks: window.perfTasks };
      });
      const f = measured.frames.slice(2).sort((a, b) => a - b),
        metric = (n) =>
          (after.find((x) => x.name === n)?.value || 0) -
          (before.find((x) => x.name === n)?.value || 0);
      results.push({
        target,
        collaborationActive:!!peerSession,
        appUrl: target === "cloud" ? url : "https://excalidraw.com/",
        theme,
        repeat,
        filterExperiment: e.PERF_FILTER || "native",
        themeVerified: true,
        fixtureVerified: true,
        steps: stepCount,
        traced: e.PERF_TRACE === "1",
        elements: elements.length,
        cpuRate: Number(e.PERF_CPU || 4),
        action: e.PERF_ACTION || "pan",
        softwareRequested: e.PERF_SOFTWARE === "1",
        browser: browser.version(),
        filters,
        frames: f.length,
        meanMs: f.reduce((a, b) => a + b, 0) / f.length,
        p95Ms: f[Math.floor(f.length * 0.95)],
        over33ms: f.filter((x) => x > 33).length,
        longTasks: measured.tasks,
        wallSeconds: metric("Timestamp") || undefined,
        scriptSeconds: metric("ScriptDuration"),
        layoutSeconds: metric("LayoutDuration"),
        taskSeconds: metric("TaskDuration"),
        heapBytes: after.find((x) => x.name === "JSHeapUsedSize")?.value,
        saves,
      });
      if (e.PERF_VERIFY_REMOTE === "1" && target === "cloud") {
        const downloadPromise = page.waitForEvent("download");
        await page.locator(".main-menu-trigger").click();
        await page
          .getByText("Exportar quadro completo", { exact: true })
          .click();
        const exported = JSON.parse(
          readFileSync(await (await downloadPromise).path(), "utf8"),
        );
        const stroke = exported.elements
          .filter((x) => x.type === "freedraw" && !x.isDeleted)
          .at(-1);
        assert(
          stroke?.points.length > 2,
          "Native export must contain the complete stroke",
        );
        await expect(page.getByRole("status")).toContainText(
          "Todas as alterações salvas.",
          { timeout: 40000 },
        );
        await expect
          .poll(
            async () => {
              const r = await sb
                .from("quadros")
                .select("conteudo")
                .eq("id", fixtureId)
                .single();
              if (r.error) throw new Error("Cannot verify benchmark fixture");
              const saved = r.data.conteudo.elements.find(
                (x) => x.id === stroke.id,
              );
              return JSON.stringify(saved?.points);
            },
            { timeout: 40000 },
          )
          .toBe(JSON.stringify(stroke.points));
        results.at(-1).persistenceVerified = true;
        results.at(-1).verificationScope =
          "Exact final stroke points after confirmed autosave, matched to native export";
        results.at(-1).exportedStrokePoints = stroke.points.length;
        results.at(-1).totalSaves = saves;
      }
      console.log(
        target,
        theme,
        repeat,
        results.at(-1).meanMs.toFixed(1),
        results.at(-1).p95Ms.toFixed(1),
      );
      if(peerContext)await peerContext.close();
      await ctx.close();
      writeFileSync(
        `${dir}/${e.PERF_LABEL || "baseline"}-${elements.length}.json`,
        JSON.stringify(results, null, 2),
      );
    }
await browser.close();
