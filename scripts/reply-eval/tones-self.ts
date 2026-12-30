// tones.ts without the paid judge: DeepSeek writes the texts the way the app
// asks for them, and the judging is done by hand (by Claude in Claude Code),
// blind to the tone.
//
//   npx tsx scripts/reply-eval/tones-self.ts generate
//     Writes out/tones-blind.txt (numbered texts in random order, no tone) and
//     out/tones-key.json (which tone each number had). Read only the first.
//   npx tsx scripts/reply-eval/tones-self.ts score
//     Reads out/tones-guesses.json, {"1": {"tone": "playful", "meeting": false},
//     ...}, and prints the same table as tones.ts.
//
// No login, no quota, no Supabase, nothing deployed. Only DeepSeek is paid for.
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { requestOpeners } from "../../supabase/functions/_shared_v2/analyze-opener.ts";
import { ConversationError } from "../../supabase/functions/_shared_v2/conversation.ts";
import { analyzeConversationScreenshot } from "../../supabase/functions/_shared_v2/openrouter.ts";
import { isRepeat } from "../../supabase/functions/_shared_v2/repeats.ts";
import { dataUrl, HERE, readKey, words } from "./shared.ts";

const TONES = ["playful", "casualSmallTalk", "direct"] as const;
type Tone = (typeof TONES)[number];
const NAMES: Record<Tone, string> = {
  casualSmallTalk: "Casual",
  direct: "Bold",
  playful: "Playful",
};
const ROUNDS = 3;
const PARALLEL = 3;
// The same images as tones.ts.
const CHATS = [
  "chat-01-player-en.png",
  "chat-02-dry-en.png",
  "chat-06-date-en.png",
  "chat-07-serious-en.png",
  "chat-08-flirt-da.png",
  "chat-09-toer-da.png",
  "chat-13-pizza-en.png",
];
const PICTURES = [
  "profil-01-en.png",
  "opener-da-02-bio.png",
  "opener-da-03-story.png",
  "foto-01-story.jpg",
  "foto-03-solnedgang.jpg",
  "foto-04-ting.png",
];

type Line = {
  calls: number;
  error?: string;
  image: string;
  repeat?: boolean;
  round: number;
  text?: string;
  tone: Tone;
};
type Guess = { meeting: boolean; tone: Tone };

const OUT = join(HERE, "out");

async function series(key: string, image: string, tone: Tone) {
  const lines: Line[] = [];
  const earlier: string[] = [];
  const screenshot = dataUrl(image);
  for (let round = 1; round <= ROUNDS; round += 1) {
    const line: Line = { calls: 0, image, round, tone };
    lines.push(line);
    const options = {
      onProviderLatency: () => {
        line.calls += 1;
      },
    };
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
        earlier.push(line.text);
      }
    } catch (failure) {
      line.error =
        failure instanceof ConversationError
          ? [failure.kind, failure.providerStatus].filter(Boolean).join(" ")
          : "error";
    }
  }
  return lines;
}

async function generate() {
  const key = readKey();
  const jobs = [...CHATS, ...PICTURES].flatMap((image) =>
    TONES.map((tone) => ({ image, tone })),
  );
  const count = jobs.length * ROUNDS;
  console.log(
    `${count} svar, kun DeepSeek, cirka $${(count * 0.002).toFixed(2)}.`,
  );
  const lines: Line[] = [];
  const outOfMoney = () =>
    lines.some((line) => /^provider 40[123]/.test(line.error ?? ""));
  const work = async ({ image, tone }: (typeof jobs)[number]) => {
    lines.push(...(await series(key, image, tone)));
    process.stdout.write(`\r${lines.length} af ${count} `);
  };
  await work(jobs[0]);
  if (lines.every((line) => /^provider/.test(line.error ?? "")))
    throw new Error(
      `Stopped: OpenRouter afviste det første kald (${lines[0].error}).`,
    );
  let next = 1;
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      while (next < jobs.length && !outOfMoney()) await work(jobs[next++]);
    }),
  );
  console.log();
  if (outOfMoney())
    throw new Error(
      `Stopped: OpenRouter-nøglen er løbet tør efter ${lines.filter(({ text }) => text).length} svar.`,
    );

  // Random order, so the number says nothing about the tone.
  const withText = lines.filter((line) => line.text);
  const shuffled = withText
    .map((line) => ({ line, sort: Math.random() }))
    .sort((a, b) => a.sort - b.sort)
    .map(({ line }) => line);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(
    join(OUT, "tones-blind.txt"),
    `${shuffled.map((line, index) => `${index + 1}. ${line.text}`).join("\n")}\n`,
  );
  writeFileSync(
    join(OUT, "tones-key.json"),
    `${JSON.stringify(
      {
        createdAt: new Date().toISOString(),
        lines,
        order: shuffled.map((line) => lines.indexOf(line)),
      },
      null,
      2,
    )}\n`,
  );
  const errors = lines.filter((line) => line.error).length;
  console.log(
    `${withText.length} tekster i out/tones-blind.txt, ${errors} fejl. Svarene er ikke vurderet endnu.`,
  );
}

function score() {
  const { lines, order } = JSON.parse(
    readFileSync(join(OUT, "tones-key.json"), "utf8"),
  ) as { lines: Line[]; order: number[] };
  const guesses = JSON.parse(
    readFileSync(join(OUT, "tones-guesses.json"), "utf8"),
  ) as Record<string, Guess>;
  const guessOf = new Map<Line, Guess>();
  order.forEach((lineIndex, index) => {
    const guess = guesses[String(index + 1)];
    if (guess) guessOf.set(lines[lineIndex], guess);
  });
  const share = (all: Line[], hit: (line: Line) => boolean) =>
    `${all.filter(hit).length}/${all.length}`;
  const summaries = Object.fromEntries(
    TONES.map((tone) => {
      const texts = lines.filter((line) => line.tone === tone && line.text);
      const judged = texts.filter((line) => guessOf.has(line));
      return [
        NAMES[tone],
        {
          "gættet rigtigt": share(
            judged,
            (line) => guessOf.get(line)!.tone === tone,
          ),
          "lægger op til at ses": share(
            judged,
            (line) => guessOf.get(line)!.meeting,
          ),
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
        },
      ];
    }),
  );
  console.table(summaries);
  // Which tone each was taken for, per tone: where the confusion is.
  for (const tone of TONES) {
    const counts = Object.fromEntries(TONES.map((other) => [NAMES[other], 0]));
    for (const line of lines)
      if (line.tone === tone && guessOf.has(line))
        counts[NAMES[guessOf.get(line)!.tone]] += 1;
    console.log(
      `${NAMES[tone].padEnd(8)} gættet som: ${JSON.stringify(counts)}`,
    );
  }
  const text = [...CHATS, ...PICTURES]
    .map((image) =>
      [
        image,
        ...TONES.flatMap((tone) =>
          lines
            .filter((line) => line.image === image && line.tone === tone)
            .sort((a, b) => a.round - b.round)
            .map((line) => {
              const guess = guessOf.get(line);
              return `  ${NAMES[tone].padEnd(8)} ${line.text ?? `FEJL: ${line.error}`}${guess && guess.tone !== tone ? `  [gættet ${NAMES[guess.tone]}]` : ""}${line.repeat ? "  [GENTAGELSE]" : ""}`;
            }),
        ),
      ].join("\n"),
    )
    .join("\n\n");
  writeFileSync(
    join(OUT, "tones-self.txt"),
    `${JSON.stringify(summaries, null, 2)}\n\n${text}\n`,
  );
}

const command = process.argv[2];
if (command === "generate")
  generate().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
else if (command === "score") score();
else console.log("Brug: tones-self.ts generate | score");
