import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";

import { contentCacheVersion } from "./content-cache-version";

const rootDir = resolve(import.meta.dirname, "..");
const serviceWorkerPath = resolve(rootDir, "dist", "sw.js");
const serviceWorker = await readFile(serviceWorkerPath, "utf8");

// A prompt-mode worker can remain in `waiting` forever because Sparky has no
// update-confirmation UI. Require the generated worker to take control so a
// deployed UI fix cannot be hidden behind an indefinitely stale app shell.
if (!serviceWorker.includes("self.skipWaiting()") || !serviceWorker.includes(".clientsClaim()")) {
  throw new Error("dist/sw.js must activate and claim new application builds automatically");
}

const runtimeRouteStart = serviceWorker.indexOf("cleanupOutdatedCaches");
if (runtimeRouteStart < 0) {
  throw new Error("Could not find the Workbox runtime route boundary in dist/sw.js");
}

const precache = serviceWorker.slice(0, runtimeRouteStart);
for (const lazyAsset of [
  "InteractivePage-",
  "FaultFinding-",
  "PanelTrainer-",
  "Practice-",
  "pdfmake-",
  "vfs_fonts-",
  "react-three",
  "three-core",
  "three-examples",
]) {
  if (precache.includes(lazyAsset)) {
    throw new Error(`${lazyAsset} must be runtime cached, not install-time precached`);
  }
}

// Without these the installed app opens on a blank page when offline.
for (const [name, pattern] of [["React", /assets\/react-[\w-]+\.js/], ["exam page", /assets\/ExamPage-[\w-]+\.js/]] as const) {
  if (!pattern.test(precache)) throw new Error(`dist/sw.js must precache the ${name} chunk`);
}

const expectedContentVersion = contentCacheVersion(rootDir);
for (const cachePrefix of ["exam-data", "exam-images", "lazy-pages"]) {
  const cachePattern = new RegExp(`cacheName:["']${cachePrefix}-([0-9a-f]{16})["']`, "g");
  const versions = [...serviceWorker.matchAll(cachePattern)].map((match) => match[1]);
  if (versions.length !== 1) {
    throw new Error(
      `dist/sw.js must contain exactly one content-versioned ${cachePrefix} cache; found ${versions.length}`,
    );
  }
  if (versions[0] !== expectedContentVersion) {
    throw new Error(
      `dist/sw.js has stale ${cachePrefix} cache version ${versions[0]}; expected ${expectedContentVersion}`,
    );
  }
}

// Precached HTML keeps the response headers it was cached with, including the
// Content-Security-Policy. Each HTML revision must carry the _headers hash so a
// header-only deploy still refreshes those pages for returning visitors.
const headersRevision = createHash("sha256")
  .update(await readFile(resolve(rootDir, "public", "_headers")))
  .digest("hex")
  .slice(0, 12);
const htmlEntries = [...precache.matchAll(/\{url:"([^"]+\.html)",revision:"([^"]+)"\}/g)];
if (htmlEntries.length === 0) {
  throw new Error("dist/sw.js precaches no HTML pages; expected at least index.html");
}
for (const [, url, revision] of htmlEntries) {
  if (!revision.endsWith(`-${headersRevision}`)) {
    throw new Error(
      `dist/sw.js precaches ${url} at revision ${revision}, which does not include the public/_headers hash ${headersRevision}`,
    );
  }
}

// Explanations belong in the per-exam JSON files. One stray runtime import of the
// corrections or rationales would put every exam's copy back into the scripts.
const assetsDir = resolve(rootDir, "dist", "assets");
const assetNames = await readdir(assetsDir);
const scripts = await Promise.all(
  assetNames
    .filter((name) => name.endsWith(".js"))
    .map(async (name) => ({ name, source: await readFile(resolve(assetsDir, name), "utf8") })),
);
let examCount = 0;
for (const name of assetNames.filter((name) => name.endsWith(".json"))) {
  const exam = JSON.parse(await readFile(resolve(assetsDir, name), "utf8"));
  if (!exam.sections) continue;
  examCount += 1;
  const question = exam.sections[0].variants[0].questions[0];
  for (const text of [question.explanation, ...Object.values<string>(question.optionRationales)]) {
    const script = scripts.find(({ source }) => source.includes(text));
    if (script) throw new Error(`dist/assets/${script.name} contains explanations from ${exam.id}`);
  }
}
if (examCount === 0) throw new Error("dist/assets contains no exam files");

// The board must not download the parts of three.js only the unit trainer uses.
const board = scripts.find(({ name }) => name.startsWith("Practice-"));
if (!board?.source.includes("./three-core~Practice~PanelTrainer-") || board.source.includes("./three-core~PanelTrainer-")) {
  throw new Error("The three.js used by the board and the unit trainer is no longer split");
}

console.log(
  `Verified ${examCount} exam files, deferred PWA assets, runtime cache version ${expectedContentVersion} and ${htmlEntries.length} header-versioned HTML pages.`,
);
