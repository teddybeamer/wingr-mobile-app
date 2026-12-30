// Shared by run.ts (the A/B of two prompts) and quality.ts (the reading check).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "../..");

// The OpenRouter key is read from benchmarks/.env.staging.local and never printed.
export function readKey() {
  const values = new Map<string, string>();
  const file = join(ROOT, "benchmarks/.env.staging.local");
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (match) values.set(match[1], match[2].replace(/^['"]|['"]$/g, ""));
  }
  if (values.get("BENCHMARK_ENVIRONMENT") !== "staging")
    throw new Error("The benchmark environment must be staging.");
  const key = values.get("BENCHMARK_OPENROUTER_API_KEY");
  if (!key) throw new Error("BENCHMARK_OPENROUTER_API_KEY is missing.");
  return key;
}

export function dataUrl(image: string) {
  const type = image.endsWith(".png") ? "png" : "jpeg";
  const bytes = readFileSync(join(HERE, "cases", image));
  return `data:image/${type};base64,${bytes.toString("base64")}`;
}

export const looksDanish = (text: string) =>
  /[æøå]|\b(og|er|det|du|jeg|ikke|hvad|med|så|en|på|har|kan)\b/i.test(text);

// Danish or English, by counting common words of each. Used for the Vibe Check,
// which is longer than a reply and may be in English while the chat is Danish.
const DANISH_WORDS =
  /[æøå]|\b(og|er|det|du|jeg|ikke|hvad|med|så|en|et|på|har|kan|hun|han|til|af|lidt|bare|der|den|men)\b/gi;
const ENGLISH_WORDS =
  /\b(the|and|you|is|to|it|that|of|she|he|they|your|with|this|are|for|just|but|keep|so|their)\b/gi;
export function detectLanguage(text: string): "da" | "en" | "unknown" {
  const danish = text.match(DANISH_WORDS)?.length ?? 0;
  const english = text.match(ENGLISH_WORDS)?.length ?? 0;
  if (danish === english) return "unknown";
  return danish > english ? "da" : "en";
}

// A template left in the text, e.g. "[dit arbejde]", "{name}", "<job>", "___" or
// "(your job)".
export const hasPlaceholder = (text: string) =>
  /\[[^\]]*\]|\{[^}]*\}|<[^>]+>|_{3,}|\((?:dit|din|dine|your|insert|indsæt)\b[^)]*\)/i.test(
    text,
  );

export const words = (text: string) =>
  text.trim() ? text.trim().split(/\s+/).length : 0;

// Norwegian and Swedish words that are not Danish, for checking Danish text.
// Left out on purpose because Danes write them too: hva, nå, mer, sån, hej,
// venner, morsom, hyggelig, nydelig, roligt.
const NORWEGIAN = [
  "deg", "meg", "seg", "noe", "noen", "veldig", "kjempe", "gøy", "kanskje",
  "sånn", "hei", "takk", "sterk", "sterke", "sterkt", "mye", "dere", "jente",
  "gutt", "flott", "artig", "ikkje", "kva", "eg", "ditt", "mitt", "sitt",
  "etter", "fram", "snill", "kjære", "litt", "ute", "venn", "fortelle",
  "lage", "tenker", "kjøpe", "kjøre", "spennende", "spørsmål", "deilig",
];
const SWEDISH = [
  "och", "inte", "jag", "också", "mycket", "hur", "vad", "tjej", "kille",
  "säga", "någon", "något", "varför", "själv", "fika", "kanske", "vill",
  "ska", "hade", "vara", "gärna", "älskar", "tycker", "trevlig", "snygg", "bra",
];
const wordPattern = (list: string[]) =>
  new RegExp(`(?<!\\p{L})(${list.join("|")})(?!\\p{L})`, "giu");
export function foreignNordicWords(text: string) {
  const found = [
    ...[...text.matchAll(wordPattern(NORWEGIAN))].map(([word]) => `${word} (norsk)`),
    ...[...text.matchAll(wordPattern(SWEDISH))].map(([word]) => `${word} (svensk)`),
    // ä and ö are Swedish (and German); Danish has æ and ø.
    ...[...text.matchAll(/[äöÄÖ]/g)].map(([letter]) => `${letter} (svensk bogstav)`),
  ];
  return [...new Set(found.map((item) => item.toLowerCase()))];
}
