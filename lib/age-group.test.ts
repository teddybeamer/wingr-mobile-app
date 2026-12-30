import assert from "node:assert/strict";
import test from "node:test";
import { AGE_QUESTION } from "../onboarding/welcome/questions";
import {
  ADULT_AGE_RANGES,
  AGE_GROUP_KEY,
  clearAgeGroup,
  isAdult,
  saveAgeRange,
} from "./age-group";

function memory() {
  const values = new Map<string, string>();
  return {
    getItem: async (key: string) => values.get(key) ?? null,
    removeItem: async (key: string) => void values.delete(key),
    setItem: async (key: string, value: string) => void values.set(key, value),
    values,
  };
}

test("every answer but 13-17 is an adult, and only yes or no is stored", async () => {
  for (const { id } of AGE_QUESTION.choices) {
    const storage = memory();
    await saveAgeRange(id, storage);
    assert.equal(await isAdult(storage), id !== "13-17", id);
    assert.ok(!storage.values.get(AGE_GROUP_KEY)!.includes(id));
  }
  assert.equal(ADULT_AGE_RANGES.length, AGE_QUESTION.choices.length - 1);
});

test("no answer, an unknown one, a cleared one and a failing store are not an adult", async () => {
  const storage = memory();
  assert.equal(await isAdult(storage), false);
  await saveAgeRange("something-new", storage);
  assert.equal(await isAdult(storage), false);
  await saveAgeRange("25-34", storage);
  await clearAgeGroup(storage);
  assert.equal(await isAdult(storage), false);
  storage.getItem = async () => {
    throw new Error("locked");
  };
  assert.equal(await isAdult(storage), false);
});

test("changing the answer to 13-17 takes it back", async () => {
  const storage = memory();
  await saveAgeRange("18-24", storage);
  await saveAgeRange("13-17", storage);
  assert.equal(await isAdult(storage), false);
});
