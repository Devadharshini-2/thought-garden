// Offline browser smoke test: intercept all non-local requests before navigation.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright-core");
const browser = await chromium.launchPersistentContext("", {
  channel: "chrome",
  headless: true,
  colorScheme: "dark",
});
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
    setTimeout(() => reject(Error("Server timeout")), 120000).unref();
  });
  const page = await browser.newPage();
  // Stub only the external OCR worker; exercise actual file upload, storage and UI paths.
  await page.addInitScript(() => {
    window.Worker = class {
      postMessage(job) {
        queueMicrotask(() =>
          this.onmessage({
            data: {
              ...job,
              status: "resolve",
              data: { text: "A bright new day" },
            },
          }),
        );
      }
      terminate() {}
    };
  });
  const alerts = [];
  let denyUpload = false;
  page.on("dialog", async (d) => {
    if (d.type() === "confirm" && /^(Merge |Delete )/.test(d.message()))
      return d.accept();
    alerts.push(d.message());
    await d.dismiss();
  });
  page.on("pageerror", (e) => console.error(e.message));
  page.setDefaultTimeout(15000);
  page.setDefaultNavigationTimeout(45000);
  const notes = [];
  const settings = {};
  let registered = false,
    recovered = false,
    updated = false;
  const account = {
    id: process.env.GARDEN_TEST_USER || "owner",
    aud: "authenticated",
    email: (process.env.GARDEN_TEST_USER || "owner") + "@example.test",
  };
  const crosses = [];
  let failCross = false;
  let retryFrom = false;
  let lastGroup;
  let grouping = false;
  const category = { id: "1", name: "general" };
  const base = "http://127.0.0.1:" + port;
  await page.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname;
    if (
      url.pathname === "/api/garden" &&
      req.postDataJSON().action === "crossover"
    ) {
      crosses.push(req.postDataJSON().input.sources);
      return failCross
        ? route.fulfill({ status: 503 })
        : route.fulfill({
            json: { text: "Combined insight " + crosses.length },
          });
    }
    if (grouping && url.pathname === "/api/garden") {
      const { action, input } = req.postDataJSON();
      if (action === "embed") return route.fulfill({ json: [1, 0] });
      if (action === "answer")
        return route.fulfill({ json: { ids: ["3"], text: "" } });
      if (action === "group") lastGroup = input;
      if (action === "group")
        return route.fulfill({
          json: {
            entries: input.entries.map(({ number, content }) => ({
              number,
              group:
                content === "From"
                  ? "TV Shows"
                  : content === "A bright new day"
                    ? "Quotes"
                    : "Movies",
              confidence:
                content === "From" ? (retryFrom ? "0.78" : 0.4) : 0.98,
            })),
          },
        });
      if (action === "organize")
        return route.fulfill({
          json: {
            group: input.content === "A bright new day" ? "Quotes" : "Movies",
            confidence: 0.99,
            tag: "general",
          },
        });
    }
    if (url.origin === base)
      return path === "/api/garden"
        ? route.fulfill({ status: 503 })
        : route.continue();
    if (
      denyUpload &&
      path.includes("/storage/v1/object/") &&
      req.method() === "POST"
    ) {
      return route.fulfill({
        status: 403,
        json: {
          statusCode: "403",
          error: "Forbidden",
          message: "row-level security violation: private-fixture",
        },
      });
    }
    if (path.includes("/storage/v1/object/sign/"))
      return route.fulfill({
        json: [{ path: "file.png", signedURL: "/object/sign/fixture.png" }],
      });
    if (path.includes("/storage/v1/object/"))
      return route.fulfill({ json: { Key: "file.png" } });
    const body = req.postData() ? req.postDataJSON() : {};
    const reply = (json) =>
      route.fulfill({ json, headers: { "access-control-allow-origin": "*" } });
    if (path.endsWith("/signup")) {
      registered = body.email === account.email;
      return reply(account);
    }
    if (path.endsWith("/recover")) {
      recovered = body.email === account.email;
      return reply({});
    }
    if (path.endsWith("/user")) {
      if (req.method() === "PUT") updated = body.password === "replacement";
      return reply(account);
    }
    if (path.endsWith("/logout")) return reply({});
    if (path.endsWith("/garden_settings")) {
      if (["POST", "PATCH"].includes(req.method()))
        Object.assign(settings, body);
      return reply([settings]);
    }
    if (path.endsWith("/token"))
      return reply({
        access_token: "fixture",
        refresh_token: "fixture",
        expires_in: 3600,
        token_type: "bearer",
        user: account,
      });
    if (grouping && path.endsWith("/garden_match_entries"))
      return reply([{ id: "3", score: 0.91 }]);
    if (
      path.endsWith("/garden_manage") ||
      path.endsWith("/garden_reorganize")
    ) {
      for (const t of notes)
        if ((body.sources ?? [body.original]).includes(t.group_title))
          Object.assign(t, {
            group_title: body.destination,
            group_manual: true,
          });
      return reply(null);
    }
    if (path.endsWith("/categories")) return reply([category]);
    if (path.endsWith("/garden_edit")) {
      Object.assign(
        notes.find((n) => n.id === body.seed),
        { content: body.body },
      );
      return reply(null);
    }
    if (path.endsWith("/thoughts")) {
      const source = url.searchParams.get("source_image_id")?.slice(3);
      if (source)
        return reply(notes.filter((t) => t.source_image_id === source));
      const id = url.searchParams.get("id")?.slice(3);
      const i = notes.findIndex((n) => n.id === id);
      if (req.method() === "POST") {
        // PostgREST bulk inserts include undefined keys in ?columns, not JSON.
        const row = Array.isArray(body) ? body[0] : body;
        if (row.image_url) {
          assert.equal(url.searchParams.has("columns"), false);
          assert.equal(row.group_manual, false);
          assert.ok(row.image_url.startsWith(account.id + "/"));
          assert.equal(row.extracted_text, undefined);
        }
        const note = {
          ...row,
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
  await page.getByText("create account", { exact: true }).click();
  await page.getByLabel("email", { exact: true }).fill(account.email);
  await page.getByLabel("password", { exact: true }).fill("test-password");
  await page.getByLabel("show password").check();
  assert.equal(
    await page.getByLabel("password", { exact: true }).getAttribute("type"),
    "text",
  );
  await page.getByText("create account", { exact: true }).click();
  await page.getByText(/Check your inbox to confirm/).waitFor();
  assert.ok(registered);
  await page.getByText("back to sign in").click();
  await page.getByText("forgot password?").click();
  await page.getByLabel("email", { exact: true }).fill(account.email);
  await page.getByText("send reset link").click();
  await page.getByText(/If this address/).waitFor();
  assert.ok(recovered);
  await page.getByText("back to sign in").click();
  await page.locator("input[type=email]").fill(account.email);
  await page.locator("input[type=password]").fill("fixture");
  await page.getByText("sign in", { exact: true }).click();
  const input = page.getByPlaceholder(/plant a thought/);
  await input.waitFor();
  for (const width of [320, 375, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const area = await input.boundingBox();
    const panel = await page.locator("section").boundingBox();
    assert.ok(area.height >= 80 && area.width >= panel.width - 100);
    const theme = await page.getByTitle(/switch garden sky/).boundingBox();
    const profile = await page
      .locator("summary")
      .filter({ hasText: "account" })
      .boundingBox();
    assert.ok(
      theme.x + theme.width <= profile.x || theme.y + theme.height <= profile.y,
    );
    assert.ok(
      await page
        .locator("section")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    );
    assert.ok(
      await page
        .locator("nav")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
  }
  const manifest = await page.evaluate(async () =>
    (await fetch(document.querySelector("link[rel=manifest]").href)).json(),
  );
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.icons.length, 2);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const cdp = await page.context().newCDPSession(page);
  const install = await cdp.send("Page.getInstallabilityErrors");
  assert.deepEqual(install.installabilityErrors, []);
  assert.deepEqual(await page.evaluate(() => caches.keys()), []);
  await input.fill("First line");
  await input.press("Shift+Enter");
  await input.pressSequentially("Second line");
  assert.equal(await input.inputValue(), "First line\nSecond line");
  assert.equal(notes.length, 0);
  await input.fill("A longer thought. ".repeat(120));
  assert.ok(
    await input.evaluate(
      (el) =>
        el.scrollHeight > el.clientHeight && el.scrollWidth <= el.clientWidth,
    ),
  );
  await input.fill("");
  const plant = async () => {
    await input.fill("Practice daily");
    await input.press("Enter");
    await input.waitFor();
  };
  await plant();
  await page.getByRole("button", { name: /forgotten seed/i }).waitFor();
  assert.equal(crosses.length, 0);
  const pending = page.getByRole("button", { name: /Needs organization/ });
  await pending.click();
  await page.getByText("Practice daily", { exact: true }).first().waitFor();
  await page.getByTitle("Favourite", { exact: true }).click();
  await page
    .getByTitle("Favourite", { exact: true })
    .filter({ hasText: "⭐" })
    .waitFor();
  assert.equal(notes[0].is_favourite, true);
  await plant();
  await page.getByText("garden", { exact: true }).first().click();
  await page.locator("summary").filter({ hasText: "merged originals" }).click();
  await page.getByText("restore separately").click();
  await page
    .locator("summary")
    .filter({ hasText: "merged originals" })
    .waitFor({ state: "hidden" });
  assert.equal(notes[0].merged_into, null);
  await pending.click();
  await page
    .locator("article")
    .getByText("Practice daily", { exact: true })
    .first()
    .click();
  await page
    .locator('textarea:not([aria-label="Plant a thought"])')
    .fill("Practice each morning");
  await page.getByText("save changes", { exact: true }).click();
  await page.getByText("Practice each morning", { exact: true }).waitFor();
  settings.daily = {
    date: new Date().toDateString(),
    seed: "1",
    ids: ["1", "2"],
    revisions: [0, 0],
    text: "A morning practice plan",
  };
  await page.reload();
  const seed = page.getByRole("button", { name: /forgotten seed/i });
  const crossover = page.locator("details").filter({ hasText: "AI crossover" });
  await page.setViewportSize({ width: 360, height: 740 });
  await crossover.locator("summary").click();
  assert.equal(await crossover.locator("summary .truncate").isVisible(), false);
  assert.ok(await crossover.evaluate((el) => el.scrollWidth <= el.clientWidth));
  await page.setViewportSize({ width: 1200, height: 800 });
  for (const card of [seed, crossover]) {
    const border = await card.evaluate(
      (el) => getComputedStyle(el).borderTopColor,
    );
    assert.equal(
      border,
      card === seed ? "rgb(78, 110, 73)" : "rgb(128, 97, 32)",
    );
    for (const item of [
      card,
      ...(await card.locator("strong, summary, p, button").all()),
    ]) {
      assert.equal(
        await item.evaluate((el) => getComputedStyle(el).color),
        "rgb(31, 26, 23)",
      );
    }
  }
  await crossover.locator("summary").click();
  await page.getByText("Choose thoughts for a crossover").click();
  const picker = page
    .locator("details")
    .filter({ hasText: "Choose thoughts for a crossover" });
  for (let i = 0; i < 2; i++) await picker.getByRole("checkbox").nth(i).check();
  await picker.getByText(/Generate Crossover/).click();
  await picker.getByText(/Combined insight/).waitFor();
  assert.equal(crosses.at(-1).length, 2);
  assert.equal(settings.daily.text, "A morning practice plan");
  await picker.getByText("dismiss").click();
  await pending.click();
  await page.getByTitle("Delete", { exact: true }).first().click();
  await page
    .locator("article")
    .getByText("Practice each morning", { exact: true })
    .waitFor({ state: "hidden" });
  assert.equal(notes.length, 1);
  assert.equal(
    await page.locator("body").evaluate((el) => getComputedStyle(el).color),
    "rgb(31, 26, 23)",
  );
  await page.getByRole("button", { name: /semantic search/i }).click();
  await page
    .getByLabel("Search all thoughts and extracted text")
    .fill("Practice");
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
  grouping = true;
  notes.splice(
    0,
    notes.length,
    ...["Interstellar", "From"].map((content, i) => ({
      id: String(i + 1),
      revision: 0,
      content,
      group_title: null,
      group_manual: false,
      created_at: new Date().toISOString(),
    })),
  );
  await page.reload();
  await page.getByRole("button", { name: /Movies.*1/ }).waitFor();
  await input.fill("Inception");
  await input.press("Enter");
  const group = page.locator("article").filter({ hasText: "Movies" });
  await group.getByRole("button", { name: /Movies.*2/ }).click();
  assert.equal(await group.getByTitle("Delete").count(), 2);
  assert.equal(notes.find((t) => t.content === "From").group_title, "");
  await page.getByText("garden", { exact: true }).click();
  const search = page.getByPlaceholder(/search garden/);
  await search.fill("dream heist");
  await group.getByText("Inception", { exact: true }).waitFor();
  await group.getByRole("button", { name: /Movies/ }).click();
  await group.getByText("Interstellar", { exact: true }).waitFor();
  await group.getByLabel("Actions for Inception").click();
  await group.getByRole("button", { name: "pin note", exact: true }).click();
  await group
    .getByText("unpin", { exact: true })
    .waitFor({ state: "attached" });
  if (!(await group.getByLabel("Move Inception").isVisible()))
    await group.getByLabel("Actions for Inception").click();
  assert.equal(notes[0].is_pinned, true);
  await group.getByLabel("Move Inception").selectOption("pending");
  await group.waitFor({ state: "hidden" });
  assert.equal(notes[0].group_manual, true);
  await search.fill("");
  await pending.click();
  await page.getByLabel("Actions for Inception").click();
  await page.getByLabel("Move Inception").selectOption("#Movies");
  await group.getByRole("button", { name: /Movies.*2/ }).waitFor();
  await group.getByRole("button", { name: /Movies.*2/ }).click();
  await group.getByText("Inception", { exact: true }).click();
  await page
    .locator('textarea:not([aria-label="Plant a thought"])')
    .fill("Inception (2010)");
  await page.getByText("save changes", { exact: true }).click();
  await group.getByText("Inception (2010)", { exact: true }).waitFor();
  await group.getByTitle("Delete").first().click();
  await group.getByRole("button", { name: /Movies.*1/ }).waitFor();
  await page.getByText("manage categories", { exact: true }).click();
  await page
    .getByLabel("Manage category", { exact: true })
    .selectOption("Movies");
  await page.getByLabel("Category name").fill("Films");
  await page.getByRole("button", { name: "rename to Films" }).click();
  await page.getByRole("button", { name: /Films.*1/ }).waitFor();
  await page.reload();
  await page.getByRole("button", { name: /Films.*1/ }).waitFor();
  await page.getByText("category: Auto-categorize", { exact: true }).click();
  await page.getByLabel("Capture category").selectOption("Films");
  await input.fill("A manual choice");
  await input.press("Enter");
  await page.getByRole("button", { name: /Films.*2/ }).waitFor();
  assert.equal(notes[0].group_manual, true);
  retryFrom = true;
  await page.getByText(/retry organizing/).click();
  await page.getByRole("button", { name: /TV Shows.*1/ }).waitFor();
  assert.ok(
    lastGroup.existing.some(
      ([title, , examples]) =>
        title === "Films" && examples.includes("A manual choice"),
    ),
  );
  assert.equal(notes[0].group_manual, true);
  assert.equal(notes[0].group_title, "Films");
  const file = {
    name: "quote.png",
    mimeType: "image/png",
    buffer: Buffer.from("fixture"),
  };
  denyUpload = true;
  const denied = page.waitForEvent("dialog");
  await page.locator("input[type=file]").setInputFiles(file);
  await denied;
  const warning = alerts.pop();
  assert.match(warning, /Private image upload failed.*Access was denied/);
  assert.doesNotMatch(warning, /private-fixture/);
  assert.equal(notes.filter((t) => t.image_url).length, 0);
  denyUpload = false;
  await input.waitFor();
  await page.locator("input[type=file]").setInputFiles(file);
  await page.getByText(/Extracted text .*saved in Garden/).waitFor();
  assert.equal(
    await page.getByLabel("Thought text").inputValue(),
    "A bright new day",
  );
  await page.getByText("cancel", { exact: true }).click();
  await page.getByText("images", { exact: true }).click();
  await page.getByAltText("Uploaded image").waitFor();
  assert.equal(
    await page.getByText("A bright new day", { exact: true }).count(),
    0,
  );
  assert.equal(await page.locator("textarea,select").count(), 0);
  await page.getByText("garden", { exact: true }).click();
  await page.getByRole("button", { name: /Quotes.*1/ }).waitFor();
  assert.equal(await page.getByAltText("Uploaded image").count(), 0);
  await page.getByText("home", { exact: true }).click();
  await page.locator("input[type=file]").setInputFiles(file);
  await page.getByAltText("Uploaded image").waitFor();
  assert.equal(notes.filter((t) => t.source_image_id).length, 1);
  assert.equal(notes.filter((t) => t.image_url).length, 1);
  await page.getByText("garden", { exact: true }).click();
  const size = notes.length;
  await page.getByText("manage categories", { exact: true }).click();
  await page
    .getByLabel("Manage category", { exact: true })
    .selectOption("Films");
  await page.getByLabel("Category name").fill("Screen stories");
  await page.getByText("merge categories", { exact: true }).click();
  await page.getByRole("checkbox", { name: "TV Shows" }).check();
  await page.getByText("merge into Screen stories", { exact: true }).click();
  await page.getByRole("button", { name: /Screen stories.*3/ }).waitFor();
  await page.getByText("manage categories", { exact: true }).click();
  await page
    .getByLabel("Manage category", { exact: true })
    .selectOption("Screen stories");
  await page.getByText("delete category", { exact: true }).click();
  await pending.waitFor();
  assert.equal(notes.length, size);
  assert.equal(notes.filter((t) => t.group_title === "").length, 3);
  const before = crosses.length;
  settings.daily.at = Date.now() - 86400001;
  settings.daily.lease = 0;
  notes.push(
    ...["Design", "Nature", "Startup Ideas", "Reading", "Recipes"].map(
      (group_title, i) => ({
        id: String(500 + i),
        group_title,
        group_manual: true,
        content: "Topic " + i,
        created_at: new Date().toISOString(),
        revision: 0,
      }),
    ),
  );
  await page.reload();
  await crossover
    .getByText("Combined insight " + (before + 1))
    .first()
    .waitFor({ state: "attached" });
  assert.ok(crosses.at(-1).length > 2);
  await page.reload();
  await crossover.locator("summary").waitFor();
  await page.getByRole("button", { name: "another", exact: true }).click();
  assert.equal(crosses.length, before + 1);
  await page.setViewportSize({ width: 360, height: 740 });
  await picker.locator("summary").click();
  for (const n of [3, 5]) {
    for (let i = 0; i < n; i++)
      await picker.getByRole("checkbox").nth(i).check();
    await picker.getByText(/Generate Crossover/).click();
    await picker.getByText(/Combined insight/).waitFor();
    assert.equal(crosses.at(-1).length, n);
    assert.equal(settings.daily.text, "Combined insight " + (before + 1));
    if (n === 5) {
      await picker.getByText("regenerate").click();
      await picker
        .getByText("Combined insight " + (before + 4), { exact: true })
        .waitFor();
      const saved = page.waitForResponse(
        (response) =>
          response.url().includes("/rest/v1/thoughts") &&
          response.request().method() === "POST",
      );
      await picker.getByText("+ plant idea").click();
      assert.ok((await saved).ok());
      assert.equal(notes[0].content, "Combined insight " + (before + 4));
      assert.equal(settings.daily.text, "Combined insight " + (before + 1));
    }
    await picker.getByText("dismiss").click();
  }
  failCross = true;
  await crossover.locator("summary").click();
  await crossover.getByText("regenerate").click();
  await page.getByText(/Crossover unavailable/).waitFor();
  assert.equal(settings.daily.text, "Combined insight " + (before + 1));
  await page.locator("summary").filter({ hasText: "account" }).click();
  await page.getByText("sign out", { exact: true }).click();
  await page.getByText("sign in", { exact: true }).waitFor();
  assert.equal(await page.locator("article").count(), 0);
  await page.goto("about:blank");
  await page.goto(
    base +
      "/#access_token=fixture&refresh_token=fixture&expires_in=3600&token_type=bearer&type=recovery",
  );
  await page.getByText("set new password", { exact: true }).waitFor();
  await page.getByLabel("password", { exact: true }).fill("replacement");
  await page.getByText("set new password", { exact: true }).click();
  await input.waitFor();
  assert.ok(updated);
  assert.deepEqual(alerts, []);
  console.log(
    "Passed: fixture registration, recovery, login, logout, responsive layout, browser PWA installability, pinning, image upload and repeated OCR, non-AI capture, favourite, duplicate, restore, edit, reload, delete, Workbench fallback, migration, ambiguous input, semantic parent lookup, moving and editing grouped entries",
  );
} finally {
  server.kill();
  await browser.close();
}
