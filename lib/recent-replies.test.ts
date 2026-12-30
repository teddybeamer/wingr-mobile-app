import assert from "node:assert/strict";
import test from "node:test";
import { imageKey, recentReplies, rememberReplies } from "./recent-replies";

test("the same image is recognised, another one is not, and the key holds no image", () => {
  const image = `data:image/png;base64,${"abcdefgh".repeat(20_000)}`;
  assert.equal(imageKey(image), imageKey(`${image}`));
  assert.notEqual(imageKey(image), imageKey(`${image}x`));
  assert.notEqual(imageKey("aaaa"), imageKey("aaab"));
  assert.ok(imageKey(image).length < 600);
});

test("the latest replies per image are kept, and only for the latest images", () => {
  rememberReplies("a", ["one"], 3);
  rememberReplies("a", ["two", "three", "four"], 3);
  assert.deepEqual(recentReplies("a"), ["two", "three", "four"]);
  assert.deepEqual(recentReplies("b"), []);
  for (let index = 0; index < 10; index += 1)
    rememberReplies(`image-${index}`, ["reply"], 3);
  assert.deepEqual(recentReplies("a"), []);
  assert.deepEqual(recentReplies("image-0"), ["reply"]);
});
