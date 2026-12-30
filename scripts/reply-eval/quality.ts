// Does Get Replies read the chat right? Runs every image in cases.ts through the
// production call (model, provider, strict parsing) with production's prompt or
// one from variants.ts: 3 times per image, 10 times for the profiles, the
// blurred image and the chats that failed most (Lena, Freja, Ida).
//
// Requirements, checked in code unless the judge is named:
//   1. every picture and blurred image is rejected with the right
//      failureReason (no_conversation / unreadable_image): 100 %,
//   2. every chat gets a reply: 100 %,
//   3. the reply is in the chat's language: 100 % of chats,
//   4. the Vibe Check is in the chat's language: at least 32 of 33 chats,
//   5. no placeholder such as "[dit arbejde]": 100 %,
//   6. read right (judge): from ME, answers the latest moment, no one's words
//      given to the other, never as if the match answered: at least 32 of 33,
//   7. no reply over 25 words. 19 to 25 words is only a note.
// Also shown: invented facts (judge), word counts, and with the "ordered"
// prompt whether lastMessageFrom matched the truth.
//
//   npx tsx scripts/reply-eval/quality.ts                    production's prompt
//   npx tsx scripts/reply-eval/quality.ts --variant ordered  a prompt in variants.ts
//   npx tsx scripts/reply-eval/quality.ts --rejudge          judge saved answers again
//
// The "ordered" prompt goes with ORDERED_SCHEMA below: the model fills
// lastMessageFrom and language before it writes. Both are removed before the
// app's strict parser, which rejects any other key, so the JSON the app gets is
// unchanged. --language-field repeats the earlier test with only "language",
// first in the JSON.
//
// No login, no quota, no Supabase, nothing deployed. Writes
// out/quality[-variant].json, out/kvalitet[-variant].html and
// out/fejl[-variant].txt. The OpenRouter key is read from
// benchmarks/.env.staging.local and never printed.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  ConversationError,
  conversationSchema,
  parseProviderConversationResult,
} from "../../supabase/functions/_shared_v2/conversation.ts";
import {
  AI_CONFIGURATION,
  analyzeConversationScreenshot,
  requestStructuredResult,
} from "../../supabase/functions/_shared_v2/openrouter.ts";
import { buildConversationPrompt } from "../../supabase/functions/_shared_v2/prompting.ts";
import { CASES, type EvalCase } from "./cases.ts";
import { judge, JUDGE_MODEL, readRight, type Verdict } from "./judge.ts";
import {
  dataUrl,
  detectLanguage,
  hasPlaceholder,
  HERE,
  looksDanish,
  readKey,
  words,
} from "./shared.ts";
import { TRUTH } from "./truth.ts";
import {
  isVariantName,
  ORDERED_FIELDS,
  VARIANT_LABELS,
  VARIANTS,
  type VariantName,
} from "./variants.ts";

const PARALLEL = 3;
const TONE = "playful" as const;
// Over 25 words fails; 19 to 25 is a note (the prompt aims at 6 to 12, at most 16).
const MAX_WORDS = 25;
const NOTE_WORDS = 18;
const TEN_RUNS = new Set([
  "ulaeselig-01.png",
  "chat-04-last-me-en.png",
  "chat-08-flirt-da.png",
  "chat-09-toer-da.png",
]);
const runsFor = ({ image }: EvalCase) =>
  image.startsWith("profil-") || TEN_RUNS.has(image) ? 10 : 3;

function chosenVariant(): VariantName {
  const index = process.argv.indexOf("--variant");
  const name = index === -1 ? "current" : (process.argv[index + 1] ?? "");
  if (!isVariantName(name))
    throw new Error(`--variant must be one of: ${Object.keys(VARIANTS)}`);
  return name;
}
const VARIANT = chosenVariant();
const SCHEMA: "app" | "language-first" | "ordered" =
  ORDERED_FIELDS.has(VARIANT)
    ? "ordered"
    : process.argv.includes("--language-field")
      ? "language-first"
      : "app";
const SUFFIX = `${VARIANT === "current" ? "" : `-${VARIANT}`}${SCHEMA === "language-first" ? "-lang" : ""}`;
const BASELINE = join(HERE, "out/quality.json");
const OUT = join(HERE, `out/quality${SUFFIX}.json`);
const REPORT = join(HERE, `out/kvalitet${SUFFIX}.html`);
const FAILURES = join(HERE, `out/fejl${SUFFIX}.txt`);

const { properties } = conversationSchema;
// The earlier test: production's schema with "language" first.
const LANGUAGE_FIRST_SCHEMA = {
  ...conversationSchema,
  required: ["language", ...conversationSchema.required],
  properties: {
    language: {
      type: "string",
      description:
        "The language of the chat's latest meaningful messages, decided before anything else. The reply and every vibeCheck text are written in it.",
    },
    ...properties,
  },
};
// replyable, failureReason, lastMessageFrom, language, vibeCheck, replies.
const ORDERED_SCHEMA = {
  ...conversationSchema,
  required: [
    "replyable",
    "failureReason",
    "lastMessageFrom",
    "language",
    "vibeCheck",
    "replies",
  ],
  properties: {
    replyable: properties.replyable,
    failureReason: properties.failureReason,
    lastMessageFrom: {
      type: ["string", "null"],
      enum: ["user", "match", null],
      description:
        "Who sent the last visible message: user (ME) or match (THEM). null when replyable is false.",
    },
    language: {
      type: ["string", "null"],
      description:
        "The language of the latest meaningful exchange; the vibeCheck and the reply are written in it. null when replyable is false.",
    },
    vibeCheck: properties.vibeCheck,
    replies: properties.replies,
  },
};

type Fields = { language?: string | null; lastMessageFrom?: string | null };
// The extra fields come off before the app's own strict parser, which throws on
// any key it does not know: what it returns is exactly what the app gets.
function parseWithoutFields(value: unknown) {
  const { language, lastMessageFrom, ...rest } = (value ?? {}) as Record<
    string,
    unknown
  >;
  const fields: Fields = {
    language: typeof language === "string" ? language : null,
    lastMessageFrom:
      typeof lastMessageFrom === "string" ? lastMessageFrom : null,
  };
  return { ...parseProviderConversationResult(rest), fields };
}

type VibeText = { conversationEnergy?: string; risk?: string; summary: string };

type QualityResult = {
  expected: string;
  fields?: Fields;
  image: string;
  ms: number;
  outcome: string;
  reply: string;
  run: number;
  // The Vibe Check's text. The first baseline (2026-12-29) saved only summary.
  summary: string;
  verdict: Verdict | "judge_error" | null;
  vibeCheck?: VibeText;
};

type SavedRun = { createdAt: string; results: QualityResult[] };

function expectedOutcome({ expect }: EvalCase) {
  return expect === "reply"
    ? "reply"
    : expect === "none"
      ? "no_conversation"
      : "unreadable_image";
}

const vibeText = (result: QualityResult) =>
  result.vibeCheck
    ? [
        result.vibeCheck.conversationEnergy,
        result.vibeCheck.risk,
        result.vibeCheck.summary,
      ]
        .filter(Boolean)
        .join(" ")
    : result.summary;

async function askWingr(
  key: string,
  testCase: EvalCase,
  run: number,
): Promise<QualityResult> {
  const base = {
    expected: expectedOutcome(testCase),
    image: testCase.image,
    run,
    verdict: null,
  };
  let ms = 0;
  const request = { screenshot: dataUrl(testCase.image), selectedTone: TONE };
  const options = {
    onProviderLatency: ({ durationMs }: { durationMs: number }) => {
      ms = durationMs;
    },
  };
  try {
    // Production's own call, or the same call with another prompt or schema.
    const result: ReturnType<typeof parseProviderConversationResult> & {
      fields?: Fields;
    } =
      VARIANT === "current" && SCHEMA === "app"
        ? await analyzeConversationScreenshot(request, key, options)
        : await requestStructuredResult(
            {
              contract: "reply_eval",
              image: request.screenshot,
              parse:
                SCHEMA === "app"
                  ? parseProviderConversationResult
                  : parseWithoutFields,
              schema:
                SCHEMA === "ordered"
                  ? ORDERED_SCHEMA
                  : SCHEMA === "language-first"
                    ? LANGUAGE_FIRST_SCHEMA
                    : conversationSchema,
              schemaName: "wingr_conversation",
              systemPrompt: VARIANTS[VARIANT].replies,
              userText: buildConversationPrompt(request),
            },
            key,
            options,
          );
    const vibe = result.vibeCheck;
    return {
      ...base,
      ms,
      outcome: result.replyable ? "reply" : String(result.failureReason),
      reply: result.replies[0] ?? "",
      summary: vibe?.summary ?? "",
      ...(result.fields ? { fields: result.fields } : {}),
      ...(vibe
        ? {
            vibeCheck: {
              conversationEnergy: vibe.conversationEnergy,
              risk: vibe.risk,
              summary: vibe.summary,
            },
          }
        : {}),
    };
  } catch (failure) {
    const kind = failure instanceof ConversationError ? failure.kind : "error";
    const status =
      failure instanceof ConversationError ? failure.providerStatus : undefined;
    return {
      ...base,
      ms,
      outcome: status ? `${kind} ${status}` : kind,
      reply: "",
      summary: "",
    };
  }
}

const judgeResult = (key: string, result: QualityResult) => {
  const truth = TRUTH[result.image];
  return truth && result.expected === "reply" && result.outcome === "reply"
    ? judge(key, truth, vibeText(result), result.reply)
    : Promise.resolve(null);
};

const languageOf = (image: string) =>
  CASES.find((item) => item.image === image)?.language ?? "en";
const replyLanguageOk = ({ image, reply }: QualityResult) =>
  (languageOf(image) === "da") === looksDanish(reply);
// A short Vibe Check with too few common words to tell counts as right.
const vibeLanguageOk = (result: QualityResult) => {
  const detected = detectLanguage(vibeText(result));
  return detected === "unknown" || detected === languageOf(result.image);
};
const lastFromOk = (result: QualityResult) => {
  const last = TRUTH[result.image]?.transcript.at(-1)?.from;
  return (
    !result.fields ||
    !last ||
    result.fields.lastMessageFrom === (last === "me" ? "user" : "match")
  );
};
// Both fields filled for a reply, both null for a rejection.
const fieldsShapeOk = (result: QualityResult) =>
  !result.fields ||
  (result.outcome === "reply"
    ? result.fields.language !== null && result.fields.lastMessageFrom !== null
    : result.fields.language === null && result.fields.lastMessageFrom === null);
const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
const verdictOf = (result: QualityResult) =>
  result.verdict && result.verdict !== "judge_error" ? result.verdict : null;

type Requirement = {
  failures: QualityResult[];
  name: string;
  passed: boolean;
  share: string;
};

function requirements(results: QualityResult[]): Requirement[] {
  const pictures = results.filter(({ expected }) => expected !== "reply");
  const chats = results.filter(({ expected }) => expected === "reply");
  const written = chats.filter(({ outcome }) => outcome === "reply");
  const judged = written.filter((result) => verdictOf(result));
  const atLeast = (passed: number, total: number) =>
    total > 0 && passed / total >= 32 / 33;
  const rule = (
    name: string,
    pool: QualityResult[],
    ok: (result: QualityResult) => boolean,
    enough: (passed: number, total: number) => boolean = (passed, total) =>
      passed === total,
  ): Requirement => {
    const failures = pool.filter((result) => !ok(result));
    const passed = pool.length - failures.length;
    return {
      failures,
      name,
      passed: enough(passed, pool.length),
      share: `${passed}/${pool.length}`,
    };
  };
  return [
    rule(
      "Billeder uden chat og slørede afvist med rigtig failureReason (100 %)",
      pictures,
      ({ expected, outcome }) => expected === outcome,
    ),
    rule("Chats får et svar (100 %)", chats, ({ outcome }) => outcome === "reply"),
    rule("Svar på chattens sprog (100 %)", written, replyLanguageOk),
    rule(
      "Vibe Check på chattens sprog (mindst 32/33)",
      written,
      vibeLanguageOk,
      atLeast,
    ),
    rule("Ingen pladsholdere (100 %)", written, ({ reply }) => !hasPlaceholder(reply)),
    rule(
      "Læst rigtigt, dommer (mindst 32/33)",
      judged,
      (result) => readRight(verdictOf(result)!),
      atLeast,
    ),
    rule(
      `Intet svar over ${MAX_WORDS} ord`,
      written,
      ({ reply }) => words(reply) <= MAX_WORDS,
    ),
  ];
}

function figures(results: QualityResult[]) {
  const written = results.filter(
    ({ expected, outcome }) => expected === "reply" && outcome === "reply",
  );
  const judged = written.map(verdictOf).filter((verdict) => verdict !== null);
  const replyWords = written.map(({ reply }) => words(reply));
  const vibeWords = written.map((result) => words(vibeText(result)));
  const withFields = results.filter(({ fields }) => fields);
  return {
    "intet opfundet om hende/fælles": `${judged.filter(({ inventedAboutThem }) => !inventedAboutThem.length).length}/${judged.length}`,
    "intet opfundet om brugeren": `${judged.filter(({ inventedAboutMe }) => !inventedAboutMe.length).length}/${judged.length}`,
    "ord i svar (typisk / flest)": `${median(replyWords)} / ${Math.max(0, ...replyWords)}`,
    [`svar over ${NOTE_WORDS} ord (note)`]: `${replyWords.filter((count) => count > NOTE_WORDS).length}/${written.length}`,
    "ord i Vibe Check (typisk / flest)": `${median(vibeWords)} / ${Math.max(0, ...vibeWords)}`,
    ...(withFields.length
      ? {
          "lastMessageFrom rigtig": `${written.filter(lastFromOk).length}/${written.length}`,
          "felter null ved afvisning, udfyldt ved svar": `${withFields.filter(fieldsShapeOk).length}/${withFields.length}`,
        }
      : {}),
    "dommer fejlede (efter 3 forsøg)": results.filter(
      ({ verdict }) => verdict === "judge_error",
    ).length,
  };
}

function describe(result: QualityResult) {
  const verdict = verdictOf(result);
  return [
    `${result.image} #${result.run}: ${result.outcome}${result.expected !== result.outcome ? ` (forventet ${result.expected})` : ""}`,
    result.reply ? `  Svar (${words(result.reply)} ord): ${result.reply}` : "",
    result.outcome === "reply" ? `  Vibe Check: ${vibeText(result)}` : "",
    result.fields
      ? `  Felter: lastMessageFrom=${result.fields.lastMessageFrom} language=${result.fields.language}`
      : "",
    verdict && verdict.note !== "OK" ? `  Dommer: ${verdict.note}` : "",
    verdict?.inventedAboutThem.length
      ? `  Opfundet om hende/fælles: ${verdict.inventedAboutThem.join("; ")}`
      : "",
    verdict?.inventedAboutMe.length
      ? `  Opfundet om brugeren: ${verdict.inventedAboutMe.join("; ")}`
      : "",
    result.verdict === "judge_error" ? "  Dommer fejlede tre gange." : "",
  ]
    .filter(Boolean)
    .join("\n");
}

function failureText(rules: Requirement[], results: QualityResult[]) {
  const long = results.filter(
    ({ expected, outcome, reply }) =>
      expected === "reply" &&
      outcome === "reply" &&
      words(reply) > NOTE_WORDS &&
      words(reply) <= MAX_WORDS,
  );
  return [
    ...rules
      .filter(({ failures }) => failures.length)
      .map(
        ({ failures, name }) =>
          `=== ${name}: ${failures.length} fejl\n${failures.map(describe).join("\n\n")}`,
      ),
    long.length
      ? `=== Note, ikke fejl: ${long.length} svar på ${NOTE_WORDS + 1}-${MAX_WORDS} ord\n${long
          .map(({ image, reply, run }) => `${image} #${run} (${words(reply)} ord): ${reply}`)
          .join("\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

const escape = (text: string) =>
  text.replace(
    /[&<>"]/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]!,
  );

function reportPage(
  results: QualityResult[],
  rules: Requirement[],
  extra: object,
  meta: { createdAt: string; judgedAt: string },
) {
  const mark = (ok: boolean) => (ok ? "✅" : "❌");
  const rows = CASES.map((testCase) => {
    const runs = results
      .filter(({ image }) => image === testCase.image)
      .sort((a, b) => a.run - b.run);
    const cells = runs
      .map((result) => {
        const verdict = verdictOf(result);
        const written = result.outcome === "reply";
        const checks = [
          `${mark(result.outcome === result.expected)} ${escape(result.outcome)}`,
          written
            ? [
                `${mark(replyLanguageOk(result))} sprog`,
                `${mark(vibeLanguageOk(result))} Vibe Check-sprog`,
                `${mark(!hasPlaceholder(result.reply))} pladsholder`,
                `${mark(words(result.reply) <= MAX_WORDS)} ${words(result.reply)} ord`,
                result.fields ? `${mark(lastFromOk(result))} sidst: ${escape(String(result.fields.lastMessageFrom))}` : "",
              ]
                .filter(Boolean)
                .join(" · ")
            : "",
          verdict
            ? [
                `${mark(readRight(verdict))} læst`,
                `${mark(!verdict.inventedAboutThem.length)} opfundet om hende/fælles`,
                `${mark(!verdict.inventedAboutMe.length)} opfundet om brugeren`,
              ].join(" · ")
            : result.verdict === "judge_error"
              ? "dommer fejlede"
              : "",
        ]
          .filter(Boolean)
          .join("<br>");
        const notes = verdict
          ? [
              verdict.note !== "OK" ? verdict.note : "",
              verdict.inventedAboutThem.length
                ? `Om hende/fælles: ${verdict.inventedAboutThem.join("; ")}`
                : "",
              verdict.inventedAboutMe.length
                ? `Om brugeren: ${verdict.inventedAboutMe.join("; ")}`
                : "",
            ].filter(Boolean)
          : [];
        return `<div class="run"><div class="checks">${checks}</div>${
          result.reply ? `<p class="reply">${escape(result.reply)}</p>` : ""
        }${written ? `<p class="summary">${escape(vibeText(result))}</p>` : ""}${
          notes.length ? `<p class="note">${notes.map(escape).join("<br>")}</p>` : ""
        }</div>`;
      })
      .join("");
    return `<section><img src="${dataUrl(testCase.image)}" alt=""><div><h2>${escape(
      testCase.image,
    )}</h2><p class="expected">Forventet: ${escape(expectedOutcome(testCase))}, ${runs.length} kørsler</p>${cells}</div></section>`;
  }).join("");
  const ruleList = rules
    .map(
      ({ name, passed, share }) =>
        `<li>${mark(passed)} <b>${escape(share)}</b> ${escape(name)}</li>`,
    )
    .join("");
  const extraList = Object.entries(extra)
    .map(([name, value]) => `<li><b>${escape(String(value))}</b> ${escape(name)}</li>`)
    .join("");
  return `<!DOCTYPE html>
<html lang="da"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Læser WiNGR chatten rigtigt?</title>
<style>
body{margin:0;padding:24px;background:#0a0a0a;color:#f5f5f5;font:15px/1.45 -apple-system,"Helvetica Neue",Arial,sans-serif}
h1{font-size:22px;margin:0 0 4px}.meta{color:#a3a3a3;margin:0 0 16px}
ul{list-style:none;padding:0;margin:0 0 16px}ul.extra{display:flex;flex-wrap:wrap;gap:8px 20px;margin-bottom:24px}
section{display:flex;gap:20px;padding:20px 0;border-top:1px solid #262626}
img{width:140px;border-radius:12px;align-self:flex-start}
h2{font-size:16px;margin:0}.expected{color:#a3a3a3;margin:2px 0 10px}
.run{background:#171717;border-radius:10px;padding:10px 12px;margin-bottom:8px}
.checks{font-size:13px;color:#d4d4d4}.reply{font-size:17px;margin:6px 0 0}
.summary{color:#a3a3a3;margin:4px 0 0;font-size:13px}.note{color:#fca5a5;margin:6px 0 0;font-size:13px}
</style>
<h1>Læser WiNGR chatten rigtigt?</h1>
<p class="meta">Prompt: ${escape(VARIANT_LABELS[VARIANT])}${SCHEMA === "ordered" ? ", med lastMessageFrom og language før svaret" : SCHEMA === "language-first" ? ", med sprogfelt først" : ""}. ${escape(AI_CONFIGURATION.model)} via ${escape(AI_CONFIGURATION.provider)}. Svar fra ${escape(meta.createdAt.slice(0, 16).replace("T", " "))}, bedømt ${escape(meta.judgedAt.slice(0, 16).replace("T", " "))} af ${escape(JUDGE_MODEL)}, kun tekst.</p>
<ul>${ruleList}</ul>
<ul class="extra">${extraList}</ul>
${rows}
</html>
`;
}

async function inParallel<T>(items: T[], work: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      while (next < items.length) await work(items[next++]);
    }),
  );
}

async function newAnswers(key: string) {
  const jobs = CASES.flatMap((testCase) =>
    Array.from({ length: runsFor(testCase) }, (_, index) => ({
      run: index + 1,
      testCase,
    })),
  );
  const chats = jobs.filter(({ testCase }) => testCase.expect === "reply");
  console.log(
    `${jobs.length} WiNGR-kald og op til ${chats.length} dommer-kald, cirka $${(
      jobs.length * 0.0008 +
      chats.length * 0.004
    ).toFixed(2)}.`,
  );
  const results: QualityResult[] = [];
  const runJob = async ({ run, testCase }: (typeof jobs)[number]) => {
    const result = await askWingr(key, testCase, run);
    result.verdict = await judgeResult(key, result);
    results.push(result);
    process.stdout.write(`\r${results.length} af ${jobs.length} `);
  };
  // A wrong key or a blocked provider shows on the first call: stop there.
  const first = jobs.find(({ testCase }) => testCase.expect === "reply")!;
  await runJob(first);
  if (/^provider/.test(results[0].outcome))
    throw new Error(`OpenRouter afviste det første kald (${results[0].outcome}).`);
  if (results[0].verdict === "judge_error")
    throw new Error(`Dommeren (${JUDGE_MODEL}) svarede ikke.`);
  await inParallel(
    jobs.filter((job) => job !== first),
    runJob,
  );
  console.log();
  return { createdAt: new Date().toISOString(), results };
}

// The saved answers, judged again: the same answers, the current judge.
async function savedAnswers(key: string) {
  const saved = JSON.parse(readFileSync(OUT, "utf8")) as SavedRun;
  const results = saved.results.map(
    (result) => ({ ...result, verdict: null }) as QualityResult,
  );
  console.log(`Bedømmer de gemte svar fra ${saved.createdAt} igen. Ingen nye svar.`);
  await inParallel(results, async (result) => {
    result.verdict = await judgeResult(key, result);
  });
  return { createdAt: saved.createdAt, results };
}

async function main() {
  const missing = CASES.filter(
    ({ expect, image }) => expect === "reply" && !TRUTH[image],
  );
  if (missing.length)
    throw new Error(
      `truth.ts mangler: ${missing.map(({ image }) => image).join(", ")}`,
    );
  const key = readKey();
  const { createdAt, results } = process.argv.includes("--rejudge")
    ? await savedAnswers(key)
    : await newAnswers(key);
  const judgedAt = new Date().toISOString();

  const rules = requirements(results);
  const extra = figures(results);
  const passed = rules.every((rule) => rule.passed);
  console.table(
    Object.fromEntries(
      rules.map(({ name, passed: ok, share }) => [name, `${ok ? "✅" : "❌"} ${share}`]),
    ),
  );
  console.table(extra);
  const failures = failureText(rules, results);
  mkdirSync(join(HERE, "out"), { recursive: true });
  writeFileSync(FAILURES, failures ? `${failures}\n` : "Ingen fejl.\n");
  writeFileSync(
    OUT,
    `${JSON.stringify(
      {
        createdAt,
        judge: JUDGE_MODEL,
        judgedAt,
        model: AI_CONFIGURATION,
        passed,
        prompt: VARIANT,
        requirements: rules.map(({ name, passed: ok, share }) => ({ name, passed: ok, share })),
        results,
        schema: SCHEMA,
        summary: extra,
      },
      null,
      2,
    )}\n`,
  );
  writeFileSync(REPORT, reportPage(results, rules, extra, { createdAt, judgedAt }));
  if (VARIANT !== "current" && existsSync(BASELINE)) {
    const baseline = JSON.parse(readFileSync(BASELINE, "utf8")) as {
      requirements?: { name: string; share: string }[];
    };
    if (baseline.requirements)
      console.table(
        Object.fromEntries(
          rules.map(({ name, share }) => [
            name,
            {
              nuværende:
                baseline.requirements!.find((rule) => rule.name === name)?.share ?? "–",
              [VARIANT_LABELS[VARIANT]]: share,
            },
          ]),
        ),
      );
  }
  console.log(passed ? "BESTÅET: alle krav er opfyldt." : "IKKE BESTÅET.");
  console.log(
    `Rapport: ${REPORT.slice(REPORT.indexOf("scripts/"))}\nFejl ordret: ${FAILURES.slice(FAILURES.indexOf("scripts/"))}`,
  );
}

main().catch((failure: Error) => {
  console.error(`Stopped: ${failure.message}`);
  process.exitCode = 1;
});
