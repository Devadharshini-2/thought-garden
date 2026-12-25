// Offline browser smoke test: intercept all non-local requests before navigation.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const port = 3467;
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "-H",
    "127.0.0.1",
    "-p",
    String(port),
  ],
  { stdio: ["ignore", "pipe", "inherit"] },
);
try {
  await new Promise((resolve, reject) => {
    server.stdout.on("data", (s) => {
      if (/ready/i.test(String(s))) resolve();
    });
    server.on("exit", () => reject(Error("Server stopped")));
    setTimeout(() => reject(Error("Server timeout")), 30000).unref();
  });
  const page = await browser.newPage({colorScheme:"dark"});
  const alerts = [];
  page.on("dialog", async (d) => {
    alerts.push(d.message());
    await d.dismiss();
  });
  page.on("pageerror", (e) => console.error(e.message));
  page.setDefaultTimeout(8000);
  const notes = [];
  const category = { id: "1", name: "general" };
  const base = "http://127.0.0.1:" + port;
  await page.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname;
    if (url.origin === base)
      return path === "/api/garden"
        ? route.fulfill({ status: 503 })
        : route.continue();
    const body = req.postData() ? req.postDataJSON() : {};
    const reply = (json) =>
      route.fulfill({ json, headers: { "access-control-allow-origin": "*" } });
    if (path.endsWith("/token"))
      return reply({
        access_token: "fixture",
        refresh_token: "fixture",
        expires_in: 3600,
        token_type: "bearer",
        user: { id: "owner", aud: "authenticated" },
      });
    if (path.endsWith("/garden_owner")) return reply(true);
    if (path.endsWith("/categories")) return reply([category]);
    if (path.endsWith("/garden_edit")) {
      Object.assign(
        notes.find((n) => n.id === body.seed),
        { content: body.body },
      );
      return reply(null);
    }
    if (path.endsWith("/thoughts")) {
      const id = url.searchParams.get("id")?.slice(3);
      const i = notes.findIndex((n) => n.id === id);
      if (req.method() === "POST") {
        const note = {
          ...body[0],
          id: String(notes.length + 1),
          revision: 0,
          created_at: new Date().toISOString(),
        };
        notes.unshift(note);
        return reply(note);
      }
      if (req.method() === "PATCH") return reply(Object.assign(notes[i], body));
      if (req.method() === "DELETE") return reply(notes.splice(i, 1)[0]);
      return reply(notes);
    }
    return reply([]);
  });
  await page.goto(base);
  await page.locator("input[type=email]").fill("owner@example.test");
  await page.locator("input[type=password]").fill("fixture");
  await page.getByText("sign in", { exact: true }).click();
  const input = page.getByPlaceholder(/plant a thought/);
  const plant = async () => {
    await input.fill("Practice daily");
    await input.press("Enter");
    await input.waitFor();
  };
  await plant();
  await page.getByText("Practice daily", { exact: true }).first().waitFor();
  await page.getByTitle("Favourite", { exact: true }).click();
  await page
    .getByTitle("Favourite", { exact: true })
    .filter({ hasText: "⭐" })
    .waitFor();
  assert.equal(notes[0].is_favourite, true);
  await plant();
  await page.locator("summary").filter({ hasText: "merged originals" }).click();
  await page.getByText("restore separately").click();
  await page
    .locator("summary")
    .filter({ hasText: "merged originals" })
    .waitFor({ state: "hidden" });
  assert.equal(notes[0].merged_into, null);
  await page.getByText("Practice daily", { exact: true }).first().click();
  await page.locator("textarea").fill("Practice each morning");
  await page.getByText("save changes", { exact: true }).click();
  await page.getByText("Practice each morning", { exact: true }).waitFor();
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find(k => k.startsWith("garden-daily:") && !k.endsWith(":recent"));
    localStorage.setItem(key, JSON.stringify({
      date: new Date().toDateString(), seed: "1", ids: ["1", "2"],
      revisions: [0, 0], text: "A morning practice plan",
    }));
  });
  await page.reload();
  const seed = page.getByRole("button", { name: /forgotten seed/i });
  const crossover = page.locator("details").filter({ hasText: "AI crossover" });
  await crossover.locator("summary").click();
  for (const card of [seed, crossover]) {
    const border = await card.evaluate(el => getComputedStyle(el).borderTopColor);
    assert.equal(border, card === seed ? "rgb(78, 110, 73)" : "rgb(128, 97, 32)");
    for (const item of [card, ...await card.locator("strong, summary, p, button").all()]) {
      assert.equal(await item.evaluate(el => getComputedStyle(el).color), "rgb(31, 26, 23)");
    }
  }
  await crossover.locator("summary").click();
  await page.getByTitle("Delete", { exact: true }).first().click();
  await page
    .getByText("Practice each morning", { exact: true })
    .waitFor({ state: "hidden" });
  assert.equal(notes.length, 1);
  assert.equal(await page.locator("body").evaluate(el=>getComputedStyle(el).color),"rgb(31, 26, 23)");
  await page.getByRole("button", { name: /semantic search/i }).click();
  await page.getByLabel("Search all thoughts and images").fill("Practice");
  await page.getByRole("button", { name: /gather seeds/i }).click();
  const checkbox = page.getByRole("checkbox");
  await checkbox.uncheck();
  assert.equal(
    await page
      .getByRole("button", { name: /synthesize selected/ })
      .isDisabled(),
    true,
  );
  await checkbox.check();
  await page.getByRole("button", { name: /synthesize selected/ }).click();
  await page.getByText(/AI unavailable/).waitFor();
  assert.deepEqual(alerts, []);
  console.log(
    "Passed: fixture login, non-AI capture, favourite, duplicate, restore, edit, reload, delete, Workbench selection and fallback",
  );
} finally {
  server.kill();
  await browser.close();
}
