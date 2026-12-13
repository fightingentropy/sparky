import { createHash } from "node:crypto";
import { resolve } from "node:path";

// Run by XcodeGen for local builds, tests and archives. A single HTML resource
// keeps the web view's file access limited to this exercise and works offline.
const root = resolve(import.meta.dirname, "..");
const { outputs } = await Bun.build({
  entrypoints: [resolve(root, "src/practice/ios.tsx")],
  target: "browser",
  format: "iife",
  minify: true,
  define: { "process.env.NODE_ENV": JSON.stringify("production") }
});

const js = outputs.find(file => file.path.endsWith(".js"));
const css = outputs.find(file => file.path.endsWith(".css"));
if (!js || !css || outputs.length !== 2) {
  throw new Error("The offline board requires one script, one stylesheet and no external assets.");
}

const script = (await js.text()).replaceAll(/\r\n?/g, "\n").replaceAll(/<\/script/gi, "<\\/script");
const digest = createHash("sha256").update(script).digest("base64");
const html = `<!doctype html>
<html lang="en-GB" class="practice-ios">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${digest}'; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'">
  <title>Sparky Practice</title>
  <style>
    * { box-sizing: border-box }
    html, body, #root { margin: 0; height: 100% }
    html { font: -apple-system-body; -webkit-text-size-adjust: 100% }
    body { color: var(--text); font-family: var(--font-ui); -webkit-font-smoothing: antialiased }
    button, input, select { font: inherit }
    ${await css.text()}
  </style>
</head>
<body>
  <div id="root">
    <div style="padding: 20px">Opening the 3D board…<br>
      <small>If the board doesn’t appear, close and reopen Practice.</small>
    </div>
  </div>
  <script>${script}</script>
</body>
</html>`;
await Bun.write(resolve(root, "ios/.build/practice.html"), html);
