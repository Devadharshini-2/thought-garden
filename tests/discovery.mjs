import { test } from "node:test";
import assert from "node:assert/strict";
import {
  duplicate,
  forgotten,
  localMatches,
  due,
  DAY,
  nextSeed,
  crossoverSources,
  combination,
} from "../services/discovery.ts";
const a = {
  id: "a",
  content: "Consistency matters more than motivation.",
  created_at: "2025-12-10",
};
const b = {
  id: "b",
  content: "image",
  extracted_text: "ESP32 sensor",
  image_url: "original",
  created_at: "2026-01-12",
};
test("exact duplicate without AI", () =>
  assert.equal(duplicate(" " + a.content, [a], new Map()), a));
test("semantic match requires vector and model agreement", () => {
  const text =
    "Being disciplined every day is more important than feeling motivated.";
  const high = new Map([["a", 0.95]]);
  assert.equal(duplicate(text, [a], high), undefined);
  assert.equal(duplicate(text, [a], new Map([["a", 0.6]]), "a"), undefined);
  assert.equal(duplicate(text, [a], high, "a"), a);
  assert.equal(duplicate("image", [b], high), undefined);
});
test("OCR and calendar boundary", () => {
  assert.deepEqual(localMatches("esp32", [a, b]), [b]);
  assert.deepEqual(
    localMatches(
      "What ideas did I have last month?",
      [a, b],
      new Date(2026, 0, 20),
    ),
    [a],
  );
});
test("recently shown and raw photos excluded", () => {
  assert.equal(forgotten([a, b], ["a"], Date.parse("2026-01-15")), undefined);
  assert.equal(forgotten([a, b], [], Date.parse("2026-01-15")), a);
});

test("rolling interval and seed rotation", () => {
  const now = Date.parse("2026-01-15");
  assert.equal(due(now, now + DAY - 1), false);
  assert.equal(due(now, now + DAY), true);
  const young = {
    ...a,
    id: "young",
    created_at: "2026-01-13",
    is_favourite: true,
  };
  const pool = [a, young];
  const first = nextSeed(pool, [], {}, now);
  assert.equal(first[0].id, "a");
  const second = nextSeed(pool, first, {}, now + DAY);
  assert.equal(second[0].id, "young");
  assert.equal(nextSeed(pool, second, {}, now + 2 * DAY)[0].id, "a");
  assert.equal(nextSeed(pool, first, {}, now + 30 * DAY).length, 1);
  assert.deepEqual(nextSeed([], [], {}, now), []);
  assert.equal(nextSeed([young], [], {}, now)[0].id, "young");
});
test("diverse sets, capped at five, avoid recent combinations", () => {
  const pool = Array.from({ length: 6 }, (_, i) => ({
    ...a,
    id: String(i),
    content: String(i),
    group_title: String(i),
  }));
  for (const n of [2, 3, 4, 5, 6])
    assert.equal(crossoverSources(pool.slice(0, n), []).length, Math.min(5, n));
  const ids = ["0", "1", "2"];
  assert.notEqual(
    combination(crossoverSources(pool.slice(0, 3), [ids]).map((t) => t.id)),
    combination(ids),
  );
});

import { completedWeek } from "../services/discovery.ts";
test("completed local Monday week, across year and DST boundaries", () => {
  const note = (id, d) => ({ ...a, id, created_at: d.toISOString() });
  const week = completedWeek(
    [
      note("start", new Date(2025, 11, 29)),
      note("end", new Date(2026, 0, 4, 23, 59)),
      note("next", new Date(2026, 0, 5)),
    ],
    new Date(2026, 0, 6),
  );
  assert.equal(week.key, "2025-12-29");
  assert.deepEqual(
    week.notes.map((t) => t.id),
    ["start", "end"],
  );
  assert.equal(completedWeek([], new Date(2026, 2, 9)).key, "2026-03-02");
});
