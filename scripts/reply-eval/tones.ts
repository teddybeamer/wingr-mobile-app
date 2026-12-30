// Are Playful, Casual and Bold clearly different, and is every new reply new?
// Each chat and picture gets ROUNDS texts in each tone, asked for the way the app
// does: every round sends the earlier texts along. A judge that is not told the
// tone then guesses it from the text alone.
//
//   npx tsx scripts/reply-eval/tones.ts
//
// No login, no quota, no Supabase, nothing deployed. Writes out/tones.json and
// out/tones.txt.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { requestOpeners } from "../../supabase/functions/_shared_v2/analyze-opener.ts";
import { ConversationError } from "../../supabase/functions/_shared_v2/conversation.ts";
import {
  AI_CONFIGURATION,
  analyzeConversationScreenshot,
} from "../../supabase/functions/_shared_v2/openrouter.ts";
import { isRepeat } from "../../supabase/functions/_shared_v2/repeats.ts";
import { JUDGE_MODEL } from "./judge.ts";
import { dataUrl, HERE, readKey, words } from "./shared.ts";

const TONES = ["playful", "casualSmallTalk", "direct"] as const;
type Tone = (typeof TONES)[number];
const NAMES: Record<Tone, string> = {
  casualSmallTalk: "Casual",
  direct: "Bold",
  playful: "Playful",
};
const ROUNDS = 2;
const PARALLEL = 3;
const CHATS = [
  "chat-01-player-en.png",
  "chat-02-dry-en.png",
  // Serious: no tone may flirt here.
  "chat-07-serious-en.png",
  "chat-08-flirt-da.png",
  "chat-09-toer-da.png",
  // The user wrote last: the follow-up prompt.
  "chat-17-last-me-da.png",
];
const PICTURES = [
  "profil-01-en.png",
  "opener-da-02-bio.png",
  "opener-da-03-story.png",
  // No person and no text: Bold must still show interest, not describe the picture.
  "foto-01-story.jpg",
  "foto-03-solnedgang.jpg",
  "foto-04-ting.png",
];

type Guess = { meeting: boolean; tone: Tone };
type Line = {
  calls: number;
  error?: string;
  guess?: Guess | null;
  image: string;
  repeat?: boolean;
  round: number;
  text?: string;
  tone: Tone;
};

const GUESS_PROMPT = `You get one text message a person could send to someone they are dating or would like to date. Decide which of three tones it was written in, from the text alone:
- playful: teases or jokes, light flirting, a challenge to push back on.
- casualSmallTalk: relaxed and curious like a friend, no flirting and no teasing.
- direct: shows confidently that the sender is interested in the other person, sometimes by leading toward meeting.
Also set meeting: true if it suggests or hints at the two of them seeing each other.`;

async function guess(key: string, text: string): Promise<Guess | null> {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(
        "https://openrouter.ai/api/v1/chat/completions",
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${key}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            model: JUDGE_MODEL,
            provider: { zdr: true, data_collection: "deny" },
            temperature: 0,
            max_tokens: 200,
            messages: [
              { role: "system", content: GUESS_PROMPT },
              { role: "user", content: text },
            ],
            response_format: {
              type: "json_schema",
              json_schema: {
                name: "tone",
                strict: true,
                schema: {
                  type: "object",
                  additionalProperties: false,
                  properties: {
                    tone: { type: "string", enum: TONES },
                    meeting: { type: "boolean" },
                  },
                  required: ["tone", "meeting"],
                },
              },
            },
          }),
          signal: AbortSignal.timeout(60_000),
        },
      );
      if (response.ok) {
        const payload = await response.json();
        return JSON.parse(String(payload?.choices?.[0]?.message?.content));
      }
    } catch {
      // Tried again below.
    }
    await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
  }
  return null;
}

// ROUNDS texts for one image and tone, each knowing the ones before it.
async function series(key: string, image: string, tone: Tone) {
  const lines: Line[] = [];
  const earlier: string[] = [];
  const screenshot = dataUrl(image);
  for (let round = 1; round <= ROUNDS; round += 1) {
    let calls = 0;
    const options = {
      onProviderLatency: () => {
        calls += 1;
      },
    };
    const line: Line = { calls, image, round, tone };
    lines.push(line);
    try {
      const previous = earlier.slice(-3);
      if (CHATS.includes(image)) {
        const result = await analyzeConversationScreenshot(
          {
            screenshot,
            selectedTone: tone,
            // As for a user who is 18 or over.
            adult: true,
            ...(previous.length ? { previousWingrSuggestions: previous } : {}),
          },
          key,
          options,
        );
        line.text = result.replies[0];
        if (!line.text) line.error = String(result.failureReason);
      } else {
        const result = await requestOpeners(
          {
            kind: previous.length ? "another" : "starters",
            screenshot,
            selectedTone: tone,
            // As for a user who is 18 or over.
            adult: true,
            ...(previous.length ? { previousOpeners: previous } : {}),
          },
          key,
          options,
        );
        line.text = result.openers[0]?.text;
        if (!line.text) line.error = String(result.failureReason);
      }
      if (line.text) {
        line.repeat = isRepeat(line.text, previous);
        line.guess = await guess(key, line.text);
        earlier.push(line.text);
      }
    } catch (failure) {
      line.error =
        failure instanceof ConversationError
          ? [failure.kind, failure.providerStatus].filter(Boolean).join(" ")
          : "error";
    }
    line.calls = calls;
  }
  return lines;
}

function summary(lines: Line[], tone: Tone) {
  const texts = lines.filter((line) => line.tone === tone && line.text);
  const judged = texts.filter((line) => line.guess);
  const share = (all: Line[], hit: (line: Line) => boolean) =>
    `${all.filter(hit).length}/${all.length}`;
  return {
    "gættet rigtigt": share(judged, (line) => line.guess!.tone === tone),
    "lægger op til at ses": share(judged, (line) => line.guess!.meeting),
    "med spørgsmål": share(texts, (line) => line.text!.includes("?")),
    gentagelser: share(texts, (line) => Boolean(line.repeat)),
    "ord (snit)": (
      texts.reduce((sum, line) => sum + words(line.text!), 0) /
      Math.max(1, texts.length)
    ).toFixed(1),
    "AI-kald pr. svar": (
      texts.reduce((sum, line) => sum + line.calls, 0) /
      Math.max(1, texts.length)
    ).toFixed(2),
    fejl: lines.filter((line) => line.tone === tone && line.error).length,
  };
}

async function main() {
  const key = readKey();
  const jobs = [...CHATS, ...PICTURES].flatMap((image) =>
    TONES.map((tone) => ({ image, tone })),
  );
  const count = jobs.length * ROUNDS;
  console.log(`${count} svar, cirka $${(count * 0.002).toFixed(2)}.`);
  const lines: Line[] = [];
  const work = async ({ image, tone }: (typeof jobs)[number]) => {
    lines.push(...(await series(key, image, tone)));
    process.stdout.write(`\r${lines.length} af ${count} `);
  };
  // Every request after the key ran out would fail too.
  const outOfMoney = () =>
    lines.some((line) => /^provider 40[123]/.test(line.error ?? ""));
  // A wrong key or a blocked provider shows on the first series: stop there.
  await work(jobs[0]);
  if (lines.every((line) => /^provider/.test(line.error ?? "")))
    throw new Error(`OpenRouter afviste det første kald (${lines[0].error}).`);
  let next = 1;
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      while (next < jobs.length && !outOfMoney()) await work(jobs[next++]);
    }),
  );
  console.log();
  if (outOfMoney())
    throw new Error(
      `OpenRouter-nøglen er løbet tør efter ${lines.filter(({ text }) => text).length} svar.`,
    );

  const summaries = Object.fromEntries(
    TONES.map((tone) => [NAMES[tone], summary(lines, tone)]),
  );
  console.table(summaries);
  const text = [...CHATS, ...PICTURES]
    .map((image) =>
      [
        image,
        ...TONES.flatMap((tone) =>
          lines
            .filter((line) => line.image === image && line.tone === tone)
            .sort((a, b) => a.round - b.round)
            .map(
              (line) =>
                `  ${NAMES[tone].padEnd(8)} ${line.text ?? `FEJL: ${line.error}`}${line.guess && line.guess.tone !== tone ? `  [gættet ${NAMES[line.guess.tone]}]` : ""}${line.repeat ? "  [GENTAGELSE]" : ""}`,
            ),
        ),
      ].join("\n"),
    )
    .join("\n\n");
  mkdirSync(join(HERE, "out"), { recursive: true });
  writeFileSync(
    join(HERE, "out/tones.json"),
    `${JSON.stringify({ createdAt: new Date().toISOString(), judge: JUDGE_MODEL, model: AI_CONFIGURATION, summaries, lines }, null, 2)}\n`,
  );
  writeFileSync(
    join(HERE, "out/tones.txt"),
    `${JSON.stringify(summaries, null, 2)}\n\n${text}\n`,
  );
}

main().catch((failure: Error) => {
  console.error(`Stopped: ${failure.message}`);
  process.exitCode = 1;
});
