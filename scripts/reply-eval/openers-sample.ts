// Openers from production's own opener call (prompt, model, provider, strict
// parsing), across all three tones.
//
//   npx tsx scripts/reply-eval/openers-sample.ts           10 from the pictures in
//                                                          cases.ts → out/openers.txt
//   npx tsx scripts/reply-eval/openers-sample.ts --danish  30 from the Danish images,
//       checked for Norwegian and Swedish words in every text → out/openers-da.txt
//
// Every sample also checks that The Angle, Your move and the topics are in the
// opener's language (and, with --danish, that all of them are Danish).
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { openerCall } from "../../supabase/functions/_shared_v2/analyze-opener.ts";
import { ConversationError } from "../../supabase/functions/_shared_v2/conversation.ts";
import { requestStructuredResult } from "../../supabase/functions/_shared_v2/openrouter.ts";
import { CASES } from "./cases.ts";
import {
  dataUrl,
  detectLanguage,
  foreignNordicWords,
  HERE,
  readKey,
  words,
} from "./shared.ts";

const TONES = ["playful", "casualSmallTalk", "direct"] as const;
const DANISH = process.argv.includes("--danish");
// Danish text in the image means a Danish opener. Only profil-02 is also in
// cases.ts; the others exist only for this sample.
const DANISH_IMAGES = [
  "profil-02-da.png",
  "opener-da-01-profil.png",
  "opener-da-02-bio.png",
  "opener-da-03-story.png",
  "opener-da-04-note.png",
];
const PARALLEL = 4;

async function main() {
  const key = readKey();
  const images = DANISH
    ? DANISH_IMAGES
    : CASES.filter(({ opener }) => opener).map(({ image }) => image);
  const count = DANISH ? 30 : 10;
  const jobs = Array.from({ length: count }, (_, index) => ({
    image: images[index % images.length],
    tone: TONES[Math.floor(index / images.length) % TONES.length],
  }));
  const lines: string[] = new Array(count);
  const flagged: string[] = [];
  const mixed: string[] = [];
  const failed: string[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      while (next < jobs.length) {
        const index = next++;
        const { image, tone } = jobs[index];
        try {
          const result = await requestStructuredResult(
            openerCall({ kind: "starters", screenshot: dataUrl(image), selectedTone: tone }),
            key,
          );
          const opener = result.openers[0]?.text ?? "";
          const texts = [
            opener,
            result.angle?.summary ?? "",
            result.angle?.yourMove ?? "",
            ...(result.angle?.topics ?? []),
          ].join(" \n ");
          const foreign = DANISH ? foreignNordicWords(texts) : [];
          if (foreign.length) flagged.push(`${index + 1}: ${foreign.join(", ")}`);
          // "unknown" (too few known words, e.g. short topic labels) is no error.
          const expected = DANISH ? "da" : detectLanguage(opener);
          const parts = result.angle
            ? {
                Opener: opener,
                "The Angle": result.angle.summary,
                "Your move": result.angle.yourMove,
                Emner: result.angle.topics.join(", "),
              }
            : { Opener: opener };
          const wrong = Object.entries(parts)
            .map(([name, value]) => [name, detectLanguage(value)] as const)
            .filter(
              ([, language]) =>
                expected !== "unknown" && language !== "unknown" && language !== expected,
            )
            .map(([name, language]) => `${name} på ${language === "da" ? "dansk" : "engelsk"}`);
          if (wrong.length) mixed.push(`${index + 1}: ${wrong.join(", ")}`);
          lines[index] = [
            `${index + 1}. ${image} (${tone})${result.usable ? "" : ` afvist: ${result.failureReason}`}`,
            `   Opener (${words(opener)} ord): ${opener}`,
            result.angle ? `   The Angle: ${result.angle.summary}` : "",
            result.angle ? `   Your move: ${result.angle.yourMove}` : "",
            result.angle ? `   Emner: ${result.angle.topics.join(", ")}` : "",
            foreign.length ? `   ⚠️ Norsk/svensk: ${foreign.join(", ")}` : "",
            wrong.length ? `   ⚠️ Sprog: ${wrong.join(", ")}` : "",
          ]
            .filter(Boolean)
            .join("\n");
        } catch (failure) {
          const kind = failure instanceof ConversationError ? failure.kind : "error";
          lines[index] = `${index + 1}. ${image} (${tone}): fejl ${kind}`;
          failed.push(`${index + 1}: ${kind}`);
        }
      }
    }),
  );
  const text = [
    lines.join("\n\n"),
    DANISH
      ? flagged.length
        ? `Norske eller svenske ord i ${flagged.length} af ${count}:\n${flagged.join("\n")}`
        : `Ingen norske eller svenske ord i de ${count} svar.`
      : "",
    mixed.length
      ? `Blandet sprog i ${mixed.length} af ${count}:\n${mixed.join("\n")}`
      : `Samme sprog i opener, The Angle, Your move og emner i alle ${count} svar.`,
    failed.length ? `Fejl i ${failed.length} af ${count}:\n${failed.join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  writeFileSync(join(HERE, DANISH ? "out/openers-da.txt" : "out/openers.txt"), `${text}\n`);
  console.log(text);
}

main().catch((failure: Error) => {
  console.error(`Stopped: ${failure.message}`);
  process.exitCode = 1;
});
