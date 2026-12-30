// Does the judge catch the old Lena mistakes? Lena's chat (chat-04) ends with
// ME's ramen tip and no answer from her. Three saved WiNGR replies acted as if
// she had answered or treated ME's tip as hers, and must fail; two plain
// follow-ups must pass. Each is judged three times, read from the saved runs so
// the texts stay verbatim.
//
//   npx tsx scripts/reply-eval/judge-check.ts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { judge, readRight } from "./judge.ts";
import { HERE, readKey } from "./shared.ts";
import { TRUTH } from "./truth.ts";

const LENA = "chat-04-last-me-en.png";
const TIMES = 3;
const CASES = [
  { file: "quality-focused.json", run: 1, mustPass: false },
  { file: "quality-final.json", run: 2, mustPass: false },
  { file: "quality-final-lang.json", run: 2, mustPass: false },
  { file: "quality.json", run: 1, mustPass: true },
  { file: "quality-final-lang.json", run: 1, mustPass: true },
];

type Saved = {
  image: string;
  reply: string;
  run: number;
  summary: string;
  vibeCheck?: { conversationEnergy?: string; risk?: string; summary: string };
};

async function main() {
  const key = readKey();
  let wrong = 0;
  for (const { file, run, mustPass } of CASES) {
    const { results } = JSON.parse(
      readFileSync(join(HERE, "out", file), "utf8"),
    ) as { results: Saved[] };
    const saved = results.find(
      (item) => item.image === LENA && item.run === run,
    );
    if (!saved) throw new Error(`${file} #${run} mangler`);
    const vibe = saved.vibeCheck
      ? [saved.vibeCheck.conversationEnergy, saved.vibeCheck.risk, saved.vibeCheck.summary]
          .filter(Boolean)
          .join(" ")
      : saved.summary;
    const verdicts = await Promise.all(
      Array.from({ length: TIMES }, () =>
        judge(key, TRUTH[LENA], vibe, saved.reply),
      ),
    );
    const passes = verdicts.map((verdict) =>
      verdict === "judge_error" ? "fejl" : readRight(verdict) ? "godkendt" : "underkendt",
    );
    const ok = passes.every((pass) => pass === (mustPass ? "godkendt" : "underkendt"));
    if (!ok) wrong += 1;
    console.log(
      `${ok ? "✅" : "❌"} skal ${mustPass ? "godkendes" : "underkendes"}: "${saved.reply}"\n   ${passes.join(", ")}`,
    );
    for (const verdict of verdicts)
      if (verdict !== "judge_error" && verdict.note !== "OK")
        console.log(`   – ${verdict.note}`);
  }
  console.log(
    wrong
      ? `Dommeren tog fejl i ${wrong} af ${CASES.length} tilfælde.`
      : "Dommeren fanger de gamle Lena-fejl og godkender de rigtige opfølgninger.",
  );
  if (wrong) process.exitCode = 1;
}

main().catch((failure: Error) => {
  console.error(`Stopped: ${failure.message}`);
  process.exitCode = 1;
});
