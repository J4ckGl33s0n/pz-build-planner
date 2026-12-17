import { readdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { mods } from "../site/mods.mjs";

const folder = process.argv[2];
if (!folder) throw new Error("Pass the Somewhat Traits media/ui/Traits folder.");

const filenames = new Map((await readdir(folder)).map(name => [name.toLowerCase(), name]));
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const traits = mods.get("SomewhatTraits").traits.filter(trait => trait.icon);
const rules = await Promise.all(traits.map(async ({ icon }) => {
  const filename = filenames.get(basename(icon));
  if (!filename) throw new Error("Missing trait image " + basename(icon));
  const png = await readFile(join(folder, filename));
  if (!png.subarray(0, pngSignature.length).equals(pngSignature)) {
    throw new Error("Invalid PNG file " + filename);
  }
  return `[data-mod-icon="${icon}"] { background: url("data:image/png;base64,${png.toString("base64")}") no-repeat center; }`;
}));

const credit = "/* Somewhat Traits artwork credited to clementine. Steam Workshop item 3498347699. */";
await writeFile(new URL("../site/mod-icons.css", import.meta.url), [credit, ...rules].join("\n") + "\n");
console.log("Updated " + rules.length + " Somewhat Traits icons.");
