// Compares the prompts in variants.ts on the images in cases.ts, with the model,
// provider and strict parsing the app uses. No login, no quota, no Supabase, and
// nothing is deployed. Writes out/results.json and a blind A/B page.
//
//   npx tsx scripts/reply-eval/run.ts                         current vs short
//   npx tsx scripts/reply-eval/run.ts --compare current,focused --only replies
//
// The OpenRouter key is read from benchmarks/.env.staging.local and never printed.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openerCall } from "../../supabase/functions/_shared_v2/analyze-opener.ts";
import {
  ConversationError,
  conversationSchema,
  parseProviderConversationResult,
} from "../../supabase/functions/_shared_v2/conversation.ts";
import {
  requestStructuredResult,
  type StructuredCall,
} from "../../supabase/functions/_shared_v2/openrouter.ts";
import { buildConversationPrompt } from "../../supabase/functions/_shared_v2/prompting.ts";
import { CASES, type EvalCase } from "./cases.ts";
import { blindPage } from "./page.ts";
import { dataUrl, HERE, looksDanish, readKey } from "./shared.ts";
import {
  isVariantName,
  VARIANT_LABELS,
  VARIANTS,
  type VariantName,
} from "./variants.ts";

const RUNS = 2;
const argument = (name: string) => {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
};
const COMPARED = (argument("--compare") ?? "current,short").split(",");
if (COMPARED.length !== 2 || !COMPARED.every(isVariantName))
  throw new Error(`--compare needs two of: ${Object.keys(VARIANT_LABELS)}`);
const [FIRST, SECOND] = COMPARED as [VariantName, VariantName];
const ONLY = argument("--only");
if (ONLY && ONLY !== "replies" && ONLY !== "openers")
  throw new Error("--only must be replies or openers");
const FEATURES = (ONLY ? [ONLY] : ["replies", "openers"]) as (
  | "openers"
  | "replies"
)[];
const PARALLEL = 3;
const TONE = "playful" as const;

export type EvalResult = {
  feature: "openers" | "replies";
  image: string;
  insight: string;
  ms: number;
  // "reply", a failure reason, or the kind of a technical error.
  outcome: string;
  run: number;
  text: string;
  variant: VariantName;
};

async function runOne(
  key: string,
  testCase: EvalCase,
  feature: EvalResult["feature"],
  variant: VariantName,
  run: number,
): Promise<EvalResult> {
  const base = { feature, image: testCase.image, run, variant };
  const screenshot = dataUrl(testCase.image);
  let ms = 0;
  const options = {
    onProviderLatency: ({ durationMs }: { durationMs: number }) => {
      ms = durationMs;
    },
  };
  try {
    if (feature === "openers") {
      const result = await requestStructuredResult(
        {
          ...openerCall({ kind: "starters", screenshot, selectedTone: TONE }),
          systemPrompt: VARIANTS[variant].openers,
        },
        key,
        options,
      );
      return {
        ...base,
        insight: result.angle
          ? `${result.angle.summary} → ${result.angle.yourMove}`
          : "",
        ms,
        outcome: result.usable ? "reply" : String(result.failureReason),
        text: result.openers[0]?.text ?? "",
      };
    }
    const request = { screenshot, selectedTone: TONE };
    const call: StructuredCall<
      ReturnType<typeof parseProviderConversationResult>
    > = {
      contract: "reply_eval",
      image: screenshot,
      parse: parseProviderConversationResult,
      schema: conversationSchema,
      schemaName: "wingr_conversation",
      systemPrompt: VARIANTS[variant].replies,
      userText: buildConversationPrompt(request),
    };
    const result = await requestStructuredResult(call, key, options);
    const vibe = result.vibeCheck;
    return {
      ...base,
      insight: vibe
        ? `${vibe.conversationEnergy} · ${vibe.risk} · ${vibe.summary}`
        : "",
      ms,
      outcome: result.replyable ? "reply" : String(result.failureReason),
      text: result.replies[0] ?? "",
    };
  } catch (failure) {
    const kind = failure instanceof ConversationError ? failure.kind : "error";
    // Closed labels only: never the provider's own text.
    const detail =
      failure instanceof ConversationError
        ? [failure.providerStatus, failure.providerReason]
        : [];
    return {
      ...base,
      insight: "",
      ms,
      outcome: [kind, ...detail].filter(Boolean).join(" "),
      text: "",
    };
  }
}

export const words = (text: string) =>
  text.trim() ? text.trim().split(/\s+/).length : 0;
const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

function expectedOutcome({ expect }: EvalCase, feature: string) {
  if (feature === "openers" || expect === "reply") return "reply";
  return expect === "none" ? "no_conversation" : "unreadable_image";
}

function summarise(results: EvalResult[]) {
  const rows = [];
  for (const feature of FEATURES) {
    for (const variant of [FIRST, SECOND]) {
      const all = results.filter(
        (item) => item.feature === feature && item.variant === variant,
      );
      const written = all.filter(({ outcome }) => outcome === "reply");
      const caseOf = ({ image }: EvalResult) =>
        CASES.find((item) => item.image === image)!;
      rows.push({
        test: feature,
        prompt: VARIANT_LABELS[variant],
        "ord (typisk)": median(written.map(({ text }) => words(text))),
        "ord (flest)": Math.max(0, ...written.map(({ text }) => words(text))),
        "ord i analyse": median(written.map(({ insight }) => words(insight))),
        "sekunder (typisk)": +(median(all.map(({ ms }) => ms)) / 1000).toFixed(
          1,
        ),
        "rigtigt udfald": `${all.filter((item) => item.outcome === expectedOutcome(caseOf(item), feature)).length}/${all.length}`,
        "rigtigt sprog": `${written.filter((item) => (caseOf(item).language === "da") === looksDanish(item.text)).length}/${written.length}`,
      });
    }
  }
  return rows;
}

async function main() {
  const key = readKey();
  const jobs: (() => Promise<EvalResult>)[] = [];
  for (let run = 1; run <= RUNS; run += 1) {
    for (const testCase of CASES) {
      for (const variant of [FIRST, SECOND]) {
        if (FEATURES.includes("replies"))
          jobs.push(() => runOne(key, testCase, "replies", variant, run));
        if (testCase.opener && FEATURES.includes("openers"))
          jobs.push(() => runOne(key, testCase, "openers", variant, run));
      }
    }
  }
  console.log(
    `${jobs.length} AI-kald, cirka $${(jobs.length * 0.0008).toFixed(2)}.`,
  );
  const first = await jobs[0]();
  // A wrong key or a blocked provider shows on the first call: stop there.
  if (/^provider/.test(first.outcome))
    throw new Error(`OpenRouter afviste det første kald (${first.outcome}).`);
  const results = [first];
  let next = 1;
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      while (next < jobs.length) {
        results.push(await jobs[next++]());
        process.stdout.write(`\r${results.length} af ${jobs.length} `);
      }
    }),
  );

  const summary = summarise(results);
  console.log();
  console.table(summary);
  mkdirSync(join(HERE, "out"), { recursive: true });
  writeFileSync(
    join(HERE, "out/results.json"),
    `${JSON.stringify({ createdAt: new Date().toISOString(), results, summary }, null, 2)}\n`,
  );
  writeFileSync(join(HERE, "out/vaelg.html"), blindPage(results, dataUrl, [FIRST, SECOND]));
  console.log("Siden med valgene åbner nu.");
}

main().catch((failure: Error) => {
  console.error(`Stopped: ${failure.message}`);
  mkdirSync(join(HERE, "out"), { recursive: true });
  writeFileSync(join(HERE, "out/error.txt"), `${failure.message}\n`);
  process.exitCode = 1;
});
