import { readFile, readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { normalizePath, runnerImport, type Plugin } from "vite";

import type { Exam } from "../src/exams/types";
import { CONTENT_CACHE_INPUT_PATHS } from "./content-cache-version";

const MODULE_ID = "virtual:exam-assets";
const RESOLVED_ID = `\0${MODULE_ID}`;
const DEV_PATH = "/@exam-assets/";

async function buildExamFiles(rootDir: string): Promise<Map<string, string>> {
  const dataDir = resolve(rootDir, "src/exam-data");
  const fileNames = (await readdir(dataDir)).filter((name) => name.endsWith(".json")).sort();
  const sourceExams = await Promise.all(
    fileNames.map(async (name) => JSON.parse(await readFile(join(dataDir, name), "utf8")) as Exam)
  );
  const { module } = await runnerImport<typeof import("../src/deliveredExams")>(
    resolve(rootDir, "src/deliveredExams.ts"),
    { root: rootDir, configFile: false, logLevel: "error" }
  );
  return new Map(module.deliverExams(sourceExams).map((exam) => [exam.id, JSON.stringify(exam)]));
}

/**
 * Turns the question bank and its corrections into one finished JSON file per
 * exam and exposes their URLs, keyed by exam id, as `virtual:exam-assets`.
 */
export function examAssets(rootDir: string): Plugin {
  let isBuild = false;
  let examFiles: Promise<Map<string, string>> | undefined;
  const getExamFiles = () => (examFiles ??= buildExamFiles(rootDir));

  return {
    name: "sparky-exam-assets",
    configResolved(config) {
      isBuild = config.command === "build";
    },
    resolveId(id) {
      return id === MODULE_ID ? RESOLVED_ID : undefined;
    },
    async load(id) {
      if (id !== RESOLVED_ID) return;
      if (!isBuild) {
        // The dev server builds the files on the first request for one.
        return `export default new Proxy({}, { get: (_, id) => ${JSON.stringify(DEV_PATH)} + String(id) + ".json" });`;
      }
      const entries = [...(await getExamFiles())].map(([examId, source]) => {
        const reference = this.emitFile({ type: "asset", name: `${examId}.json`, source });
        return `${JSON.stringify(examId)}: import.meta.ROLLUP_FILE_URL_${reference}`;
      });
      return `export default { ${entries.join(", ")} };`;
    },
    configureServer(server) {
      // The last two set how many questions a test serves and the focused papers' titles.
      const inputs = [...CONTENT_CACHE_INPUT_PATHS, "src/examUtils.ts", "src/examTaxonomy.ts"].map((path) =>
        normalizePath(resolve(rootDir, path))
      );
      server.watcher.on("all", (_event, file) => {
        const changed = normalizePath(file);
        if (!examFiles || !inputs.some((input) => changed === input || changed.startsWith(`${input}/`))) return;
        examFiles = undefined;
        server.ws.send({ type: "full-reload" });
      });
      server.middlewares.use(DEV_PATH, (request, response, next) => {
        const examId = /^\/([\w-]+)\.json(?:\?|$)/.exec(request.url ?? "")?.[1];
        getExamFiles().then((files) => {
          const source = examId && files.get(examId);
          if (!source) return next();
          response.setHeader("Content-Type", "application/json");
          response.end(source);
        }, (error) => {
          // Do not keep a failed build: the next request retries it.
          examFiles = undefined;
          next(error);
        });
      });
    }
  };
}
