import { test } from "node:test";
import assert from "node:assert/strict";
import { duplicate, forgotten, localMatches } from "../services/discovery.ts";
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
test("recently shown and young notes excluded", () => {
  assert.equal(forgotten([a, b], ["a"], Date.parse("2026-01-15")), undefined);
  assert.equal(forgotten([a, b], [], Date.parse("2026-01-15")), a);
});
