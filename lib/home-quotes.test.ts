import assert from "node:assert/strict";
import test from "node:test";
import { createQuoteDeck, HOME_QUOTES } from "./home-quotes";

test("every quote shows once before any repeats", () => {
  const next = createQuoteDeck(HOME_QUOTES);
  const round = HOME_QUOTES.map(() => next());
  assert.deepEqual([...round].sort(), [...HOME_QUOTES].sort());
});

test("the same quote never shows twice in a row, across rounds too", () => {
  // A fixed "random" gives the same order every round, which would put the
  // last quote of one round first in the next without the guard.
  for (const value of [0, 0.5, 0.999]) {
    const next = createQuoteDeck(["a", "b", "c"], () => value);
    let previous = next();
    for (let i = 0; i < 30; i += 1) {
      const quote = next();
      assert.notEqual(quote, previous);
      previous = quote;
    }
  }
});

test("a single quote still works", () => {
  const next = createQuoteDeck(["only"]);
  assert.equal(next(), "only");
  assert.equal(next(), "only");
});
