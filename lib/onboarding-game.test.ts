import assert from "node:assert/strict";
import test from "node:test";
import { flowFor, FLOWS, wrapUpMessages } from "../onboarding/welcome/flows";
import {
  CHANGE_QUESTION,
  LOSE_QUESTION,
} from "../onboarding/welcome/questions";
import { sanitizeAnalyticsEvent } from "./analytics-guard";

const flows = Object.values(FLOWS);

test("where he loses them decides the flow", () => {
  assert.deepEqual(
    LOSE_QUESTION.choices.map(({ id }) => [id, flowFor(id).kind]),
    [
      ["starting", "story"],
      ["keeping-alive", "chat"],
      ["overthinking", "chat"],
      ["dates", "story"],
    ],
  );
});

test("he can lose in both flows: two moves are left on read, one works", () => {
  for (const { moves } of flows) {
    assert.deepEqual(moves.map(({ outcome }) => outcome).sort(), [
      "replied",
      "seen",
      "seen",
    ]);
    for (const { answer, outcome } of moves) {
      if (outcome === "replied") assert.ok(answer);
    }
  }
});

test("the game sends ids to PostHog, never the messages", () => {
  for (const { kind, moves } of flows) {
    for (const { id, outcome, text } of moves) {
      const send = (move_id: string) =>
        sanitizeAnalyticsEvent({
          event: "onboarding_game_move",
          properties: { move_id, onboarding_flow: kind, outcome },
        })?.properties;
      assert.deepEqual(send(id), {
        move_id: id,
        onboarding_flow: kind,
        outcome,
      });
      assert.deepEqual(send(text), { onboarding_flow: kind, outcome });
    }
  }
});

test("every answer gets its own line in the wrap-up", () => {
  const fallback = wrapUpMessages(null, null);
  LOSE_QUESTION.choices.forEach(({ id }) =>
    assert.notEqual(wrapUpMessages(id, null)[1], fallback[1]),
  );
  // "overthinking" shares Figma's own line.
  CHANGE_QUESTION.choices
    .filter(({ id }) => id !== "overthinking")
    .forEach(({ id }) =>
      assert.notEqual(wrapUpMessages(null, id)[2], fallback[2]),
    );
});
