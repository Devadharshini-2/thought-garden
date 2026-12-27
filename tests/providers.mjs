// Opt-in paid smoke test. Synthetic strings only, no real Supabase connection.
import { POST } from "../app/api/garden/route.ts";
import { createServer } from "node:http";
import assert from "node:assert/strict";
const server = createServer((req, res) => {
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(req.headers.authorization === "Bearer test-owner"));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
process.env.NEXT_PUBLIC_SUPABASE_URL =
  "http://127.0.0.1:" + server.address().port;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test";
function request(action, input, token) {
  return POST(
    new Request("http://localhost/api/garden", {
      method: "POST",
      headers: token ? { Authorization: "Bearer " + token } : {},
      body: JSON.stringify({ action, input }),
    }),
  );
}
async function call(action, input) {
  const response = await request(action, input, "test-owner");
  assert.equal(response.status, 200, action + " unavailable");
  return response.json();
}
try {
  assert.equal((await request("embed", "test")).status, 401);
  assert.equal((await request("embed", "test", "not-owner")).status, 429);
  const batch = await call("group", {
    entries: [
      "Interstellar",
      "Inception",
      "Young Sheldon",
      "Gilmore Girls",
    ].map((content, number) => ({ number, content })),
  });
  const titles = [0, 1, 2, 3].map(
    (n) =>
      batch.entries.find((e) => e.number === n && e.confidence >= 0.85)?.group,
  );
  assert.ok(titles.every(Boolean));
  assert.equal(titles[0], titles[1]);
  assert.equal(titles[2], titles[3]);
  assert.notEqual(titles[0], titles[2]);
  console.log("Grouped films and TV separately:", titles);
  const connections = await call("connect", {
    content: "Measure rooftop solar output with an ESP32 sensor",
    sources: [
      {
        id: "s",
        content: "Use an ESP32 to track changing light levels on the roof.",
      },
    ],
  });
  assert.ok(connections.links.some((link) => link.id === "s" && link.reason));
  console.log("Related thought returned with a reason");
  const first = "Consistency matters more than motivation.";
  const second =
    "Being disciplined every day is more important than feeling motivated.";
  const query = "What have I learned about discipline?";
  const plant = "Plants respond to environmental changes.";
  const sensor = "ESP32 can collect sensor data.";
  const vectors = [];
  for (const text of [first, second, query, plant])
    vectors.push(await call("embed", text));
  function cosine(a, b) {
    const dot = (u, v) => u.reduce((n, x, i) => n + x * v[i], 0);
    return dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b));
  }
  const [a, b, q, p] = vectors;
  console.log(
    "paraphrase, question, unrelated:",
    cosine(a, b),
    cosine(a, q),
    cosine(p, q),
  );
  assert.ok(cosine(a, q) > cosine(p, q));
  const sources = [{ id: "a", number: 1, content: first }];
  for (const [action, input] of [
    ["organize", { content: second, categories: ["habits", "books"], sources }],
    [
      "answer",
      {
        topic: query,
        sources: [...sources, { id: "p", number: 2, content: plant }],
      },
    ],
    [
      "synthesis",
      {
        topic: "discipline",
        sources: [...sources, { id: "b", number: 2, content: second }],
      },
    ],
    [
      "crossover",
      {
        sources: [
          { id: "p", content: plant },
          { id: "s", content: sensor },
        ],
      },
    ],
  ]) {
    const result = await call(action, input);
    console.log(action, result);
    if (action === "answer") assert.deepEqual(result.ids, ["a"]);
    assert.ok(action === "organize" ? result.tag : result.text);
  }
} finally {
  server.close();
}
