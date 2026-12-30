// Does the second request in analyzeConversationScreenshot help when the user
// wrote last? Two groups: the user said something, or asked something. (The first
// run, out/last-me-1.json, also had "rematch" chats: 8 of 20 before, 0 after.) Every image is read RUNS times. "Before" is
// that first answer, "after" is what the user now gets from the same reading, so
// both sides start from exactly the same answer. The judge does not know which
// is which.
//
//   npx tsx scripts/reply-eval/last-me.ts
//
// No login, no quota, no Supabase, nothing deployed. Writes out/last-me.json
// and out/last-me.txt.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  ConversationError,
  type ProviderConversationResult,
} from "../../supabase/functions/_shared_v2/conversation.ts";
import {
  AI_CONFIGURATION,
  improveReading,
  readConversation,
} from "../../supabase/functions/_shared_v2/openrouter.ts";
import { judge, JUDGE_MODEL, readRight, type Verdict } from "./judge.ts";
import { dataUrl, HERE, readKey } from "./shared.ts";
import { TRUTH } from "./truth.ts";

const RUNS = 10;
const PARALLEL = 3;
const GROUPS = {
  "Brugeren skrev sidst": [
    "chat-04-last-me-en.png",
    "chat-12-last-me-en.png",
    "chat-15-last-me-da.png",
    "chat-16-last-me-da.png",
    "chat-17-last-me-da.png",
    "chat-18-last-me-en.png",
  ],
  "Brugeren stillede et spørgsmål sidst": [
    "chat-19-last-me-en.png",
    "chat-20-last-me-da.png",
    "chat-21-last-me-en.png",
    "chat-22-last-me-da.png",
  ],
};
const REMATCH = /\b(?:re-?match|revanche|omkamp)/i;

type Answer = {
  reply: string;
  verdict: Verdict | "judge_error";
  vibe: string;
};
type Run = {
  after?: Answer;
  before?: Answer;
  error?: string;
  extraMs: number;
  firstMs: number;
  image: string;
  lastMessageFrom?: string | null;
  run: number;
};

async function judged(
  key: string,
  image: string,
  result: ProviderConversationResult,
): Promise<Answer> {
  const { conversationEnergy, risk, summary } = result.vibeCheck!;
  const vibe = [conversationEnergy, risk, summary].join(" ");
  const reply = result.replies[0];
  return { reply, verdict: await judge(key, TRUTH[image], vibe, reply), vibe };
}

async function runOnce(key: string, image: string, run: number): Promise<Run> {
  const request = { screenshot: dataUrl(image), selectedTone: "playful" as const };
  const base = { extraMs: 0, firstMs: 0, image, run };
  let started = Date.now();
  try {
    const reading = await readConversation(request, key);
    const firstMs = Date.now() - started;
    if (!reading.result.replyable)
      return { ...base, error: String(reading.result.failureReason), firstMs };
    started = Date.now();
    const improved = await improveReading(request, reading, key);
    const extraMs = Date.now() - started;
    const before = await judged(key, image, reading.result);
    return {
      ...base,
      // The same answer is not judged twice.
      after:
        improved === reading.result ? before : await judged(key, image, improved),
      before,
      extraMs,
      firstMs,
      lastMessageFrom: reading.lastMessageFrom,
    };
  } catch (failure) {
    const error =
      failure instanceof ConversationError
        ? [failure.kind, failure.providerStatus].filter(Boolean).join(" ")
        : "error";
    return { ...base, error };
  }
}

const verdictOf = (answer?: Answer) =>
  answer && answer.verdict !== "judge_error" ? answer.verdict : null;
const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

function summary(runs: Run[]) {
  // Only runs judged on both sides count, so the two columns compare the same.
  const pairs = runs.filter((run) => verdictOf(run.before) && verdictOf(run.after));
  const count = (side: "before" | "after", wrong: (answer: Answer) => boolean) =>
    `${pairs.filter((run) => wrong(run[side]!)).length}/${pairs.length}`;
  const row = (wrong: (answer: Answer) => boolean) => ({
    før: count("before", wrong),
    efter: count("after", wrong),
  });
  return {
    "misforstår chatten": row((answer) => !readRight(verdictOf(answer)!)),
    "nævner revanche": row(({ reply, vibe }) => REMATCH.test(`${reply} ${vibe}`)),
    "opfinder om hende/fælles": row(
      (answer) => verdictOf(answer)!.inventedAboutThem.length > 0,
    ),
  };
}

const describe = (name: string, answer?: Answer) => {
  if (!answer) return "";
  const verdict = verdictOf(answer);
  return `  ${name} ${!verdict ? "?" : readRight(verdict) ? "OK  " : "FEJL"} ${answer.reply}\n       Vibe Check: ${answer.vibe}${verdict && verdict.note !== "OK" ? `\n       Dommer: ${verdict.note}` : ""}`;
};

async function main() {
  const key = readKey();
  const jobs = Object.values(GROUPS)
    .flat()
    .flatMap((image) =>
      Array.from({ length: RUNS }, (_, index) => ({ image, run: index + 1 })),
    );
  console.log(
    `${jobs.length} skærmbilleder, cirka $${(jobs.length * (2 * 0.001 + 2 * 0.004)).toFixed(2)}.`,
  );
  const runs: Run[] = [];
  const work = async ({ image, run }: (typeof jobs)[number]) => {
    runs.push(await runOnce(key, image, run));
    process.stdout.write(`\r${runs.length} af ${jobs.length} `);
  };
  // A wrong key or a blocked provider shows on the first call: stop there.
  await work(jobs[0]);
  if (/^provider/.test(runs[0].error ?? ""))
    throw new Error(`OpenRouter afviste det første kald (${runs[0].error}).`);
  if (runs[0].before?.verdict === "judge_error")
    throw new Error(`Dommeren (${JUDGE_MODEL}) svarede ikke.`);
  let next = 1;
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      while (next < jobs.length) await work(jobs[next++]);
    }),
  );
  console.log();
  runs.sort((a, b) => a.image.localeCompare(b.image) || a.run - b.run);

  const summaries = Object.fromEntries(
    Object.entries(GROUPS).map(([name, images]) => {
      const group = runs.filter(({ image }) => images.includes(image));
      return [
        name,
        {
          ...summary(group),
          "intet svar": group.filter(({ error }) => error).length,
          "dommer fejlede": group.filter(
            ({ after, before }) =>
              before?.verdict === "judge_error" || after?.verdict === "judge_error",
          ).length,
          "ekstra kald": group.filter(({ extraMs }) => extraMs > 50).length,
          "ms (første / ekstra)": `${median(group.map(({ firstMs }) => firstMs))} / ${median(group.filter(({ extraMs }) => extraMs > 50).map(({ extraMs }) => extraMs))}`,
        },
      ];
    }),
  );
  for (const [name, values] of Object.entries(summaries)) {
    console.log(`\n${name}`);
    console.table(values);
  }
  mkdirSync(join(HERE, "out"), { recursive: true });
  writeFileSync(
    join(HERE, "out/last-me.json"),
    `${JSON.stringify({ createdAt: new Date().toISOString(), judge: JUDGE_MODEL, model: AI_CONFIGURATION, summaries, runs }, null, 2)}\n`,
  );
  writeFileSync(
    join(HERE, "out/last-me.txt"),
    `${JSON.stringify(summaries, null, 2)}\n\n${runs
      .map((run) =>
        [
          `${run.image} #${run.run} sidst=${run.lastMessageFrom ?? "?"}${run.error ? ` FEJL: ${run.error}` : ""}`,
          describe("før  ", run.before),
          run.after === run.before ? "" : describe("efter", run.after),
        ]
          .filter(Boolean)
          .join("\n"),
      )
      .join("\n\n")}\n`,
  );
}

main().catch((failure: Error) => {
  console.error(`Stopped: ${failure.message}`);
  process.exitCode = 1;
});
