// Run with Chrome, playwright-core and @tesseract.js-data/eng in NODE_PATH.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, join, basename } from "node:path";
import assert from "node:assert/strict";
import ts from "typescript";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  const lang = dirname(require.resolve("@tesseract.js-data/eng"));
  await page.route("**/*", (route) => {
    const file = basename(new URL(route.request().url()).pathname);
    if (!file)
      return route.fulfill({ contentType: "text/html", body: "<html></html>" });
    const path =
      file === "eng.traineddata.gz"
        ? join(lang, "4.0.0", file)
        : file.startsWith("tesseract-core")
          ? join("node_modules/tesseract.js-core", file)
          : join("node_modules/tesseract.js/dist", file);
    return route.fulfill({ path });
  });
  await page.goto("http://localhost/");
  await page.addScriptTag({ url: "/tesseract.min.js" });
  const compiled = ts.transpileModule(readFileSync("services/ocr.ts", "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  await page.addScriptTag({
    content: "const exports={},require=()=>Tesseract;" + compiled,
  });
  if (process.argv[2]) {
    const bytes = readFileSync(process.argv[2]).toString("base64");
    const text = await page.evaluate(
      async (bytes) =>
        exports.extract(
          await (await fetch("data:image/jpeg;base64," + bytes)).blob(),
        ),
      bytes,
    );
    console.log("photograph", text.slice(0, 500));
    assert.match(text, /turn off[\s\S]*engine/i);
  }
  for (const kind of [
    "screenshot",
    "quote",
    "document",
    "skewed",
    "sideways",
  ]) {
    const result = await page.evaluate(async (kind) => {
      const canvas = document.createElement("canvas");
      canvas.width = kind === "sideways" ? 300 : 700;
      canvas.height = kind === "sideways" ? 700 : 300;
      const ctx = canvas.getContext("2d");
      const gradient = ctx.createLinearGradient(0, 0, 700, 300);
      gradient.addColorStop(0, "#143223");
      gradient.addColorStop(1, "#536871");
      ctx.fillStyle = kind === "quote" ? gradient : "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (kind === "sideways") {
        ctx.translate(300, 0);
        ctx.rotate(Math.PI / 2);
      }
      if (kind === "skewed") {
        ctx.rotate(0.045);
        ctx.filter = "blur(0.6px)";
      }
      ctx.fillStyle = kind === "quote" ? "#fff" : "#111";
      ctx.font = kind === "screenshot" ? "14px Arial" : "30px Georgia";
      ctx.fillText("Every garden starts with a seed", 30, 90);
      if (kind === "document")
        ctx.fillText("Water the plants every morning.", 30, 150);
      return exports.extract(
        await new Promise((resolve) => canvas.toBlob(resolve)),
      );
    }, kind);
    console.log(kind, result);
    assert.match(result, /garden starts with a seed/i);
  }
} finally {
  await browser.close();
}
