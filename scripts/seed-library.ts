// Puts a private library file into the LIBRARY bucket (see functions/api/_lib/materials.ts).
// The file itself is never committed: pass the path to your own copy.
//
//   bun run library:seed -- --local  ~/path/to/guidance-note-3.html
//   bun run library:seed -- --remote ~/path/to/guidance-note-3.html
//
// --local writes to the bucket `wrangler pages dev` simulates; --remote to the real one.
import { existsSync, statSync } from "node:fs";
import { resolve } from "node:path";

const BUCKET = "sparky-library";
const OBJECTS: Record<string, { key: string; contentType: string }> = {
  "guidance-note-3": { key: "books/guidance-note-3.html", contentType: "text/html; charset=utf-8" },
};

const args = process.argv.slice(2);
const where = args.includes("--remote") ? "--remote" : args.includes("--local") ? "--local" : null;
const materialId = args.find((arg) => arg.startsWith("--id="))?.slice("--id=".length) ?? "guidance-note-3";
const file = args.find((arg) => !arg.startsWith("--"));
const object = OBJECTS[materialId];

if (!where || !file || !object) {
  console.error("Usage: bun run library:seed -- --local|--remote [--id=guidance-note-3] <file>");
  process.exit(1);
}
const path = resolve(file.replace(/^~(?=\/)/, process.env.HOME ?? "~"));
if (!existsSync(path)) {
  console.error(`No file at ${path}`);
  process.exit(1);
}

// The scripts in package.json unset CLOUDFLARE_API_TOKEN so wrangler uses the signed-in session.
const { CLOUDFLARE_API_TOKEN: _token, ...environment } = process.env;
const child = Bun.spawn(
  ["bunx", "wrangler", "r2", "object", "put", `${BUCKET}/${object.key}`, "--file", path, "--content-type", object.contentType, where],
  { env: environment, stdout: "inherit", stderr: "inherit" },
);
const exitCode = await child.exited;
if (exitCode !== 0) process.exit(exitCode);
console.log(`Stored ${materialId} (${(statSync(path).size / 1048576).toFixed(1)} MB) in ${BUCKET} ${where}`);
