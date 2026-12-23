/*
 * Measures what a phone feels, on built folders, in headless Chrome.
 *
 *   bun run bench                          measures dist
 *   bun run bench -- old-dist dist         compares builds, runs interleaved
 *     --runs 5 --only first,board,offline,once
 *
 * first    first visit to / until the first question is on screen
 * board    first visit to /practice until the 3D board is drawn
 * offline  third visit to /, with the server gone, until the first question
 * once     whether / shows a page, not a blank screen, offline after one visit
 *
 * The phone is 393 x 852 with a 4x slower CPU, and 1.6 Mbps with 150 ms latency
 * while the server is up. Files are served with brotli on 127.0.0.1. Numbers are
 * the median and, after ±, half the interquartile range.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { brotliCompressSync, constants } from "node:zlib";

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const args = process.argv.slice(2);
function option(name: string, fallback: string): string {
  const index = args.indexOf(name);
  return index < 0 ? fallback : args.splice(index, 2)[1];
}
const runs = Number(option("--runs", "5"));
const scenarios = option("--only", "first,board,offline,once").split(",");
const builds = (args.length ? args : ["dist"]).map((path) => resolve(path));
for (const build of builds) {
  if (!existsSync(join(build, "index.html"))) throw new Error(`${build} is not a built app; run "bun run build" first`);
}

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const compressed = new Map<string, Uint8Array>();
function body(file: string): { bytes: Uint8Array; brotli: boolean } {
  const brotli = /\.(html|js|css|json|svg|webmanifest)$/.test(file);
  let bytes = compressed.get(file);
  if (!bytes) {
    const raw = readFileSync(file);
    bytes = brotli ? brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }) : raw;
    compressed.set(file, bytes);
  }
  return { bytes, brotli };
}

function serve(root: string) {
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(request) {
      const path = decodeURIComponent(new URL(request.url).pathname);
      if (path.startsWith("/api/")) return Response.json({ error: "Not signed in" }, { status: 401 });
      const wanted = join(root, path);
      const isFile = wanted.startsWith(root) && existsSync(wanted) && statSync(wanted).isFile();
      const { bytes, brotli } = body(isFile ? wanted : join(root, "index.html"));
      return new Response(bytes, {
        headers: {
          "Content-Type": Bun.file(isFile ? wanted : join(root, "index.html")).type,
          "Cache-Control": "public, max-age=0, must-revalidate",
          ...(brotli ? { "Content-Encoding": "br" } : {})
        }
      });
    }
  });
  return { url: `http://127.0.0.1:${server.port}`, stop: () => server.stop(true) };
}

type Message = { id?: number; sessionId?: string; method?: string; params?: any; result?: any; error?: { message: string } };

async function launch() {
  const profile = mkdtempSync(join(tmpdir(), "sparky-bench-"));
  const chrome = Bun.spawn(
    [CHROME, "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run",
      "--disable-extensions", "--disable-background-networking", "--disable-component-update", "--mute-audio", "about:blank"],
    { stdout: "ignore", stderr: "ignore" }
  );
  const portFile = join(profile, "DevToolsActivePort");
  for (let tries = 0; !existsSync(portFile) || readFileSync(portFile, "utf8").split("\n").length < 2; tries += 1) {
    if (tries > 200) throw new Error("Chrome did not start");
    await sleep(50);
  }
  const [port, path] = readFileSync(portFile, "utf8").trim().split("\n");
  const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`);
  await new Promise((open, fail) => { socket.onopen = open; socket.onerror = fail; });
  const pending = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>();
  const listeners = new Set<(message: Message) => void>();
  let nextId = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(String(data)) as Message;
    if (message.id === undefined) return listeners.forEach((listener) => listener(message));
    const call = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) call?.reject(new Error(message.error.message));
    else call?.resolve(message.result);
  };
  const send = (method: string, params: object = {}, sessionId?: string) =>
    new Promise<any>((done, fail) => {
      nextId += 1;
      pending.set(nextId, { resolve: done, reject: fail });
      socket.send(JSON.stringify({ id: nextId, method, params, sessionId }));
    });
  return {
    send,
    listeners,
    async cpuMs() {
      const { processInfo } = await send("SystemInfo.getProcessInfo");
      return processInfo.reduce((sum: number, process: { cpuTime: number }) => sum + process.cpuTime, 0) * 1000;
    },
    async close() {
      await send("Browser.close").catch(() => {});
      await chrome.exited;
      rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    }
  };
}

type Browser = Awaited<ReturnType<typeof launch>>;

const READY = {
  question: `document.querySelector(".exam-question")`,
  // The board draws in an effect, so its first frame is out two frames later.
  board: `document.querySelector(".practice canvas, main canvas")`
};

/** Opens a page and resolves with the time its content appeared, or undefined. */
async function visit(browser: Browser, context: string, url: string, ready: string, speed: "phone" | "slow CPU" | "full", timeout = 40_000) {
  const { targetId } = await browser.send("Target.createTarget", { url: "about:blank", browserContextId: context });
  const { sessionId } = await browser.send("Target.attachToTarget", { targetId, flatten: true });
  const page = (method: string, params: object = {}) => browser.send(method, params, sessionId);
  let received = 0;
  const count = (message: Message) => {
    if (message.sessionId === sessionId && message.method === "Network.loadingFinished") received += message.params.encodedDataLength;
  };
  browser.listeners.add(count);
  await Promise.all([page("Page.enable"), page("Network.enable"), page("Performance.enable")]);
  await page("Emulation.setDeviceMetricsOverride", { width: 393, height: 852, deviceScaleFactor: 3, mobile: true });
  if (speed !== "full") await page("Emulation.setCPUThrottlingRate", { rate: 4 });
  if (speed === "phone") {
    await page("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 94_000 });
    // Chrome does not slow the service worker down, so here it would take over
    // within the first visit and hand the page its exam file at full speed and
    // uncounted. On a slow phone it is ready only after the first question.
    await page("Network.setBypassServiceWorker", { bypass: true });
  }
  await page("Page.addScriptToEvaluateOnNewDocument", {
    source: `(() => { const check = () => { if (${ready}) requestAnimationFrame(() => requestAnimationFrame(() => { window.__ready = performance.now(); })); else requestAnimationFrame(check); }; requestAnimationFrame(check); })()`
  });
  const evaluate = async (expression: string) =>
    (await page("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result.value;
  const cpuBefore = await browser.cpuMs();
  await page("Page.navigate", { url });
  const started = Date.now();
  let readyAt: number | undefined;
  while (readyAt === undefined && Date.now() - started < timeout) {
    await sleep(25);
    readyAt = await evaluate("window.__ready").catch(() => undefined);
  }
  return {
    readyAt,
    kilobytes: received / 1000,
    cpuMs: (await browser.cpuMs()) - cpuBefore,
    evaluate,
    async heapMB() {
      await page("HeapProfiler.collectGarbage");
      return (await page("Runtime.getHeapUsage")).usedSize / 1e6;
    },
    async close() {
      browser.listeners.delete(count);
      await browser.send("Target.closeTarget", { targetId });
    }
  };
}

type Sample = Record<string, number>;
const SERVICE_WORKER_READY = `navigator.serviceWorker.ready.then(({ active }) => active.state === "activated" || new Promise((done) => active.addEventListener("statechange", () => done(true))))`;

async function withContext<T>(browser: Browser, task: (context: string) => Promise<T>): Promise<T> {
  const { browserContextId } = await browser.send("Target.createBrowserContext");
  try {
    return await task(browserContextId);
  } finally {
    await browser.send("Target.disposeBrowserContext", { browserContextId });
  }
}

/** One sample, or undefined when the page's content never appeared. */
async function run(browser: Browser, scenario: string, build: string): Promise<Sample | undefined> {
  const server = serve(build);
  try {
    return await withContext(browser, async (context) => {
      if (scenario === "offline") {
        // Two visits online: the first installs the service worker, the second
        // lets it cache the exam page. Then the server goes away.
        for (const _ of [1, 2]) {
          const online = await visit(browser, context, server.url, READY.question, "full");
          await online.evaluate(SERVICE_WORKER_READY);
          await sleep(200);
          await online.close();
        }
        server.stop();
        const offline = await visit(browser, context, server.url, READY.question, "slow CPU", 10_000);
        const sample = { "time ms": offline.readyAt ?? 0, "CPU ms": offline.cpuMs, "JS heap MB": await offline.heapMB() };
        await offline.close();
        return offline.readyAt === undefined ? undefined : sample;
      }
      const board = scenario === "board";
      const page = await visit(browser, context, server.url + (board ? "/practice" : "/"), board ? READY.board : READY.question, "phone");
      const sample: Sample = {
        "time ms": page.readyAt ?? 0,
        "CPU ms": page.cpuMs,
        "download kB": page.kilobytes,
        "JS heap MB": await page.heapMB()
      };
      await page.close();
      return page.readyAt === undefined ? undefined : sample;
    });
  } finally {
    server.stop();
  }
}

async function showsPageOfflineAfterOneVisit(browser: Browser, build: string): Promise<boolean> {
  const server = serve(build);
  return withContext(browser, async (context) => {
    const online = await visit(browser, context, server.url, READY.question, "full");
    await online.evaluate(SERVICE_WORKER_READY);
    await sleep(200);
    await online.close();
    server.stop();
    const offline = await visit(browser, context, server.url, "false", "full", 3_000);
    const isBlank = await offline.evaluate(`document.body.innerText.trim() === ""`);
    await offline.close();
    return !isBlank;
  });
}

function quantile(values: number[], position: number): number {
  const sorted = [...values].sort((left, right) => left - right);
  const index = position * (sorted.length - 1);
  const low = Math.floor(index);
  return sorted[low] + (index - low) * ((sorted[low + 1] ?? sorted[low]) - sorted[low]);
}

const browser = await launch();
let exitCode = 0;
try {
  for (const scenario of scenarios.filter((name) => name !== "once")) {
    const samples: Sample[][] = builds.map(() => []);
    for (let index = 0; index < runs; index += 1) {
      const order = builds.map((_, build) => (build + index) % builds.length);
      for (const build of index % 2 ? order.reverse() : order) {
        const sample = await run(browser, scenario, builds[build]);
        if (sample) samples[build].push(sample);
      }
    }
    console.log(`\n${scenario} (${runs} runs)`);
    const missed = samples.map((build) => runs - build.length);
    if (missed.some(Boolean)) {
      exitCode = 1;
      console.log(`  runs that never showed their content: ${missed.join(", ")}`);
      if (missed.includes(runs)) continue;
    }
    for (const metric of Object.keys(samples[0][0])) {
      const cells = samples.map((build) => {
        const values = build.map((sample) => sample[metric]);
        const digits = metric.endsWith("MB") ? 1 : 0;
        return `${quantile(values, 0.5).toFixed(digits)} ±${((quantile(values, 0.75) - quantile(values, 0.25)) / 2).toFixed(digits)}`.padStart(14);
      });
      console.log(`  ${metric.padEnd(12)}${cells.join("")}`);
    }
  }
  if (scenarios.includes("once")) {
    const results = [];
    for (const build of builds) results.push((await showsPageOfflineAfterOneVisit(browser, build)) ? "yes" : "no");
    console.log(`\nshows a page offline after one visit: ${results.join(", ")}`);
  }
} catch (error) {
  console.error(error);
  exitCode = 1;
} finally {
  await browser.close();
}
process.exit(exitCode);
