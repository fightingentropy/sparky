import { copyFile, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

// Input is one or more xcresulttool export attachments directories. If a
// particular screen was recaptured, the later directory wins for that screen.
const [destination, ...sources] = process.argv.slice(2);
if (!destination || !sources.length) {
  throw new Error("Expected an output directory and at least one exported attachment directory");
}

const displays = new Map([
  ["1320x2868", "iPhone"],
  ["1206x2622", "iPhoneMedium"],
  ["2064x2752", "iPad"],
]);
const order = [
  "01-practice", "02-worked-answer", "03-roadmap", "06-exams", "04-bend-cut",
  "05-notes", "08-show-me", "07-angle-drop", "09-learn", "10-formulas",
];

type Entry = {
  exportedFileName: string;
  suggestedHumanReadableName: string;
  isAssociatedWithFailure: boolean;
};

const selected = new Map<string, string>();
for (const source of sources) {
  const manifest: { attachments: Entry[] }[] = JSON.parse(await readFile(join(source, "manifest.json"), "utf8"));
  for (const entry of manifest.flatMap(test => test.attachments)) {
    const key = entry.suggestedHumanReadableName.split("_")[0];
    if (entry.isAssociatedWithFailure || !order.includes(key)) continue;
    const file = join(source, entry.exportedFileName);
    const { format, width, height, hasAlpha, space } = await sharp(file).metadata();
    const display = displays.get(`${width}x${height}`);
    if (!display || format !== "png" || hasAlpha || space !== "srgb") {
      throw new Error(`Unexpected image size, colour space or format for ${file}`);
    }
    selected.set(join(display, key), file);
  }
}

// Keep originals intact. Refuse incomplete sets or an existing output folder
// so an earlier release cannot silently acquire a mix of old and new images.
const files: [string, string][] = [];
for (const display of displays.values()) {
  for (const [index, key] of order.entries()) {
    const file = selected.get(join(display, key));
    if (!file) throw new Error(`Missing ${key} for ${display}`);
    const name = String(index + 1).padStart(2, "0") + key.slice(2) + ".png";
    files.push([file, join(destination, display, name)]);
  }
}
await mkdir(destination);
for (const display of displays.values()) await mkdir(join(destination, display));
for (const [source, target] of files) await copyFile(source, target);
console.log(`Exported ${files.length} original screenshots to ${destination}`);
