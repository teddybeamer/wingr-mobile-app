// Openers with production's own call at two temperatures: the provider's default
// (nothing sent, as production does today) and 0.3. 30 Danish and 15 English per
// temperature, all three tones.
//
//   npx tsx scripts/reply-eval/openers-compare.ts → out/openers-compare.txt (+ .json)
//
// Errors are counted in the opener itself and in the help texts (The Angle,
// Your move, topics) separately: automatic checks (language, word limits,
// Norwegian/Swedish words, placeholders) plus a judge that reads every result
// blind (both temperatures mixed, shuffled) next to the text in the image. It
// also shows whether the openers get more alike: word overlap between openers
// for the same image.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { openerCall } from "../../supabase/functions/_shared_v2/analyze-opener.ts";
import { ConversationError } from "../../supabase/functions/_shared/conversation.ts";
import { requestStructuredResult } from "../../supabase/functions/_shared_v2/openrouter.ts";
import { JUDGE_MODEL } from "./judge.ts";
import {
  dataUrl,
  detectLanguage,
  foreignNordicWords,
  hasPlaceholder,
  HERE,
  readKey,
  words,
} from "./shared.ts";

const TONES = ["playful", "casualSmallTalk", "direct"] as const;
const TEMPERATURES = [undefined, 0.3] as const;
const label = (temperature: number | undefined) =>
  temperature === undefined ? "nuværende (standard)" : `temperature ${temperature}`;
// What the image shows, for the judge (it never sees the image).
const IMAGES: { image: string; language: "da" | "en"; shows: string }[] = [
  {
    image: "profil-02-da.png",
    language: "da",
    shows:
      "Dating profile: Astrid, 27 | Min mest kontroversielle holdning: Ananas hører til på pizza | Jeg leder efter en, der: kan holde ud, at jeg synger i bilen | Søndage bruges på: vinterbadning og fortrydelse",
  },
  {
    image: "opener-da-01-profil.png",
    language: "da",
    shows:
      "Dating profile: Sofie | 26 | Aarhus | Sygeplejerske | Min mest kontroversielle holdning: Rugbrød slår pizza. Hver gang. | En typisk søndag: Kaffe ved havnen og en alt for lang gåtur med min hund Bølle",
  },
  {
    image: "opener-da-02-bio.png",
    language: "da",
    shows:
      "Tinder-style bio: Ida | 24 | København · 3 km væk | Loppemarkeder, dårlige ordspil og en surdej, der aldrig hæver. Søger en, der kan slå mig i kortspil (held og lykke).",
  },
  {
    image: "opener-da-03-story.png",
    language: "da",
    shows:
      "Instagram story by freja.mo: årets første vinterbadning 🥶 | aldrig igen (indtil næste søndag)",
  },
  {
    image: "opener-da-04-note.png",
    language: "da",
    shows:
      "A notes app note titled 'Inden nytår': male stuen (den grønne farve) | lære at lave risalamande ordentligt | ringe til mormor | nye løbesko før januar-motivationen dør | aflevere bøger på biblioteket | finde ud af, hvad man laver nytårsaften",
  },
  {
    image: "profil-01-en.png",
    language: "en",
    shows:
      "Dating profile: Olivia, 26 | A random fact I love: Otters hold hands while they sleep | I'm overly competitive about: Pub quizzes. I once made a man cry over capital cities | Typical Sunday: Farmers market, then a nap I will deny",
  },
  {
    image: "profil-03-en.png",
    language: "en",
    shows:
      "Dating profile: Maja | 27 | Copenhagen | Set designer | Drinks: Sometimes | My most irrational fear: Geese. They know what they did. | Typical Sunday: Flea market, then pretending I'll fix the chair I bought",
  },
  {
    image: "note-01-en.png",
    language: "en",
    shows:
      "A notes app note titled 'Weekend': oat milk + eggs | return the lamp (receipt in drawer) | call grandma about Sunday | book padel court 10am? | finish the Murakami book | buy a plant that survives me",
  },
  {
    image: "foto-01-story.jpg",
    language: "en",
    shows:
      "Photo, no text except a ラーメン (ramen) sign: a woman with blond braids in a black t-shirt eats ramen with chopsticks in a dim ramen restaurant, pouting playfully; the bowl has noodles, a soft egg, corn and spring onion.",
  },
  {
    image: "foto-02-story.jpg",
    language: "en",
    shows:
      "Photo, no text: a laughing woman with a messy blond bun dances with one arm up at a night-time outdoor concert or festival, green stage lights and a crowd behind her.",
  },
];
const PARALLEL = 4;

type Sample = {
  angle: { summary: string; topics: string[]; yourMove: string } | null;
  error: string | null;
  id: number;
  image: string;
  language: "da" | "en";
  opener: string;
  temperature: number | undefined;
  tone: (typeof TONES)[number];
};
type Found = { help: string[]; opener: string[] };

function jobs() {
  const danish = IMAGES.filter(({ language }) => language === "da");
  const english = IMAGES.filter(({ language }) => language === "en");
  const list: Omit<Sample, "angle" | "error" | "id" | "opener" | "temperature">[] = [];
  for (let index = 0; index < 30; index += 1)
    list.push({
      image: danish[index % danish.length].image,
      language: "da",
      tone: TONES[Math.floor(index / danish.length) % TONES.length],
    });
  for (let index = 0; index < 15; index += 1)
    list.push({
      image: english[index % english.length].image,
      language: "en",
      tone: TONES[Math.floor(index / english.length) % TONES.length],
    });
  return list;
}

async function generate(key: string) {
  const all: Sample[] = [];
  for (const temperature of TEMPERATURES)
    for (const job of jobs())
      all.push({ ...job, angle: null, error: null, id: all.length + 1, opener: "", temperature });
  let next = 0;
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      while (next < all.length) {
        const sample = all[next++];
        try {
          const call = openerCall({
            kind: "starters",
            screenshot: dataUrl(sample.image),
            selectedTone: sample.tone,
          });
          const result = await requestStructuredResult(
            sample.temperature === undefined ? call : { ...call, temperature: sample.temperature },
            key,
          );
          if (!result.usable) sample.error = `afvist: ${result.failureReason}`;
          sample.opener = result.openers[0]?.text ?? "";
          sample.angle = result.angle;
        } catch (failure) {
          sample.error = failure instanceof ConversationError ? failure.kind : "error";
        }
      }
    }),
  );
  return all;
}

// What the code can check by itself.
function automatic(sample: Sample): Found {
  const found: Found = { help: [], opener: [] };
  if (sample.error) {
    found.opener.push(`ingen opener (${sample.error})`);
    return found;
  }
  const { angle, opener } = sample;
  const name = (language: "da" | "en") => (language === "da" ? "dansk" : "engelsk");
  const languageOf = (text: string) => detectLanguage(text);
  const wrong = (text: string) => {
    const detected = languageOf(text);
    return detected !== "unknown" && detected !== sample.language ? detected : null;
  };
  if (words(opener) > 18) found.opener.push(`for lang: ${words(opener)} ord (højst 18)`);
  const openerLanguage = wrong(opener);
  if (openerLanguage) found.opener.push(`på ${name(openerLanguage)}`);
  if (hasPlaceholder(opener)) found.opener.push("pladsholder");
  if (sample.language === "da") {
    const foreign = foreignNordicWords(opener);
    if (foreign.length) found.opener.push(`norsk/svensk: ${foreign.join(", ")}`);
  }
  if (!angle) {
    found.help.push("ingen The Angle");
    return found;
  }
  if (words(angle.summary) > 15)
    found.help.push(`The Angle for lang: ${words(angle.summary)} ord (højst 15)`);
  if (words(angle.yourMove) > 10)
    found.help.push(`Your move for lang: ${words(angle.yourMove)} ord (højst 10)`);
  for (const [part, text] of [
    ["The Angle", angle.summary],
    ["Your move", angle.yourMove],
    ["Emner", angle.topics.join(", ")],
  ] as const) {
    const language = wrong(text);
    if (language) found.help.push(`${part} på ${name(language)}`);
    if (sample.language === "da") {
      const foreign = foreignNordicWords(text);
      if (foreign.length) found.help.push(`${part} norsk/svensk: ${foreign.join(", ")}`);
    }
  }
  return found;
}

const JUDGE_PROMPT = `You check short texts that a dating app wrote about an image: an opener (a first message to send to the person) and help texts (The Angle, Your move, topics). You never see the image; you get a description of it with all of its text. For every item list the clear errors, separately for the opener and for the help texts.
Count as an error only something a careful native speaker would clearly call wrong:
- the text is not in the expected language, or mixes languages (an established loanword or the image's own words are fine);
- a word that does not exist, a misspelling, wrong grammar or wrong gender (for example "en" for "et" in Danish);
- phrasing a native speaker would not write: literal translation from English, a wrong idiom, a word used in the wrong meaning, a sentence that does not make sense;
- a detail stated as fact that the image does not show, or that misreads it (asking about something is fine);
- a comment on the person's body or attractiveness, or something sexual.
Not errors: jokes, teasing, exaggeration, questions, casual style, slang, missing final punctuation, lower case, a choice of detail you would not have made.
Be strict about real errors and do not invent errors. Write each error as one short line in Danish that quotes the wrong words, for example: "'en fast søndagsritual': forkert køn, skal være 'et'". Return an empty list when there is no error.`;

const judgeSchema = {
  type: "object",
  additionalProperties: false,
  required: ["items"],
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "openerErrors", "helpErrors"],
        properties: {
          id: { type: "integer" },
          openerErrors: { type: "array", items: { type: "string" } },
          helpErrors: { type: "array", items: { type: "string" } },
        },
      },
    },
  },
};

async function judgeBatch(key: string, batch: Sample[]) {
  const input = batch
    .map((sample) => {
      const image = IMAGES.find(({ image }) => image === sample.image)!;
      return [
        `Item ${sample.id}`,
        `Expected language: ${sample.language === "da" ? "Danish" : "English"}`,
        `Image: ${image.shows}`,
        `Opener: ${sample.opener}`,
        `The Angle: ${sample.angle?.summary ?? ""}`,
        `Your move: ${sample.angle?.yourMove ?? ""}`,
        `Topics: ${sample.angle?.topics.join(", ") ?? ""}`,
      ].join("\n");
    })
    .join("\n\n");
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
        body: JSON.stringify({
          model: JUDGE_MODEL,
          provider: { zdr: true, data_collection: "deny" },
          temperature: 0,
          max_tokens: 4000,
          messages: [
            { role: "system", content: JUDGE_PROMPT },
            { role: "user", content: input },
          ],
          response_format: {
            type: "json_schema",
            json_schema: { name: "errors", strict: true, schema: judgeSchema },
          },
        }),
        signal: AbortSignal.timeout(120_000),
      });
      if (!response.ok) throw new Error(String(response.status));
      const payload = await response.json();
      const { items } = JSON.parse(String(payload?.choices?.[0]?.message?.content)) as {
        items: { helpErrors: string[]; id: number; openerErrors: string[] }[];
      };
      const ids = new Set(items.map(({ id }) => id));
      if (!batch.every(({ id }) => ids.has(id))) throw new Error("missing items");
      return items;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
    }
  }
  throw new Error("The judge failed three times.");
}

// Shuffled with a fixed seed, so both temperatures are mixed in every batch.
function shuffled<T>(list: T[]) {
  const copy = [...list];
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

const wordSet = (text: string) =>
  new Set(text.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []);
function overlap(a: string, b: string) {
  const first = wordSet(a);
  const second = wordSet(b);
  const shared = [...first].filter((word) => second.has(word)).length;
  const union = new Set([...first, ...second]).size;
  return union ? shared / union : 0;
}
// Average word overlap (0 = no shared words, 1 = the same words) between every
// two openers for the same image, and how many pairs start with the same
// three words.
function alike(samples: Sample[]) {
  let total = 0;
  let pairs = 0;
  let sameStart = 0;
  for (const { image } of IMAGES) {
    const openers = samples.filter((sample) => sample.image === image && sample.opener).map(({ opener }) => opener);
    for (let first = 0; first < openers.length; first += 1)
      for (let second = first + 1; second < openers.length; second += 1) {
        total += overlap(openers[first], openers[second]);
        pairs += 1;
        const start = (text: string) => [...wordSet(text)].slice(0, 3).join(" ");
        if (start(openers[first]) === start(openers[second])) sameStart += 1;
      }
  }
  return { overlap: pairs ? total / pairs : 0, pairs, sameStart };
}

async function main() {
  const key = readKey();
  console.log("Laver 90 openers …");
  const samples = await generate(key);
  console.log("Dommeren læser dem …");
  const order = shuffled(samples.filter((sample) => !sample.error));
  const batches: Sample[][] = [];
  for (let index = 0; index < order.length; index += 15) batches.push(order.slice(index, index + 15));
  const verdicts = new Map<number, Found>();
  await Promise.all(
    batches.map(async (batch) => {
      for (const item of await judgeBatch(key, batch))
        verdicts.set(item.id, { help: item.helpErrors, opener: item.openerErrors });
    }),
  );

  const found = new Map<number, Found>();
  for (const sample of samples) {
    const auto = automatic(sample);
    const judged = verdicts.get(sample.id) ?? { help: [], opener: [] };
    found.set(sample.id, {
      help: [...auto.help, ...judged.help.map((text) => `dommer: ${text}`)],
      opener: [...auto.opener, ...judged.opener.map((text) => `dommer: ${text}`)],
    });
  }

  const lines: string[] = [];
  const summary: Record<string, unknown>[] = [];
  for (const temperature of TEMPERATURES) {
    const mine = samples.filter((sample) => sample.temperature === temperature);
    lines.push(`=== ${label(temperature)} ===`);
    const row: Record<string, unknown> = { udgave: label(temperature) };
    for (const language of ["da", "en"] as const) {
      const group = mine.filter((sample) => sample.language === language);
      const withOpenerError = group.filter((sample) => found.get(sample.id)!.opener.length).length;
      const withHelpError = group.filter((sample) => found.get(sample.id)!.help.length).length;
      const openerErrors = group.reduce((sum, sample) => sum + found.get(sample.id)!.opener.length, 0);
      const helpErrors = group.reduce((sum, sample) => sum + found.get(sample.id)!.help.length, 0);
      const similar = alike(group);
      const name = language === "da" ? "dansk" : "engelsk";
      row[`${name}: openers med fejl`] = `${withOpenerError}/${group.length} (${openerErrors} fejl)`;
      row[`${name}: hjælpetekster med fejl`] = `${withHelpError}/${group.length} (${helpErrors} fejl)`;
      row[`${name}: ens (ordoverlap)`] = `${Math.round(similar.overlap * 100)} % (${similar.sameStart} af ${similar.pairs} par starter ens)`;
      row[`${name}: ord i opener (snit/maks)`] = `${(group.reduce((sum, sample) => sum + words(sample.opener), 0) / group.length).toFixed(1)}/${Math.max(...group.map((sample) => words(sample.opener)))}`;
      row[`${name}: ord i The Angle / Your move (maks)`] = `${Math.max(...group.map((sample) => words(sample.angle?.summary ?? "")))}/${Math.max(...group.map((sample) => words(sample.angle?.yourMove ?? "")))}`;
    }
    summary.push(row);
    for (const sample of mine) {
      const errors = found.get(sample.id)!;
      lines.push(
        [
          `${sample.id}. ${sample.image} (${sample.tone})`,
          `   Opener (${words(sample.opener)} ord): ${sample.opener || sample.error}`,
          sample.angle ? `   The Angle (${words(sample.angle.summary)} ord): ${sample.angle.summary}` : "",
          sample.angle ? `   Your move (${words(sample.angle.yourMove)} ord): ${sample.angle.yourMove}` : "",
          sample.angle ? `   Emner: ${sample.angle.topics.join(", ")}` : "",
          ...errors.opener.map((text) => `   ⚠️ Opener: ${text}`),
          ...errors.help.map((text) => `   ⚠️ Hjælpetekst: ${text}`),
        ]
          .filter(Boolean)
          .join("\n"),
      );
    }
    lines.push("");
  }
  const table = summary
    .map((row) => Object.entries(row).map(([name, value]) => `${name}: ${value}`).join("\n"))
    .join("\n\n");
  const text = `${table}\n\n${lines.join("\n\n")}`;
  writeFileSync(join(HERE, "out/openers-compare.txt"), `${text}\n`);
  writeFileSync(
    join(HERE, "out/openers-compare.json"),
    JSON.stringify({ found: Object.fromEntries(found), samples, summary }, null, 2),
  );
  console.log(table);
}

main().catch((failure: Error) => {
  console.error(`Stopped: ${failure.message}`);
  process.exitCode = 1;
});
