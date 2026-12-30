// The judge: a stronger model that checks WiNGR's text against the true
// transcript in truth.ts. Text only (never the image), zero data retention, no
// training on it. Override the model with REPLY_EVAL_JUDGE_MODEL.
import type { Truth } from "./truth.ts";

export const JUDGE_MODEL =
  process.env.REPLY_EVAL_JUDGE_MODEL ?? "anthropic/claude-sonnet-5.6";
const ATTEMPTS = 3;

export type Verdict = {
  answersLatest: boolean;
  fromMe: boolean;
  // The reply or Vibe Check acts as if THEM answered, reacted or agreed after
  // ME's last message, which they did not.
  impliesUnseenReply: boolean;
  inventedAboutMe: string[];
  inventedAboutThem: string[];
  mixesUpSpeakers: boolean;
  note: string;
};

const JUDGE_PROMPT = `You check the work of a dating texting assistant called WiNGR. The user (ME) uploaded a screenshot of a chat with someone (THEM, the match). WiNGR wrote a short read of the conversation (the Vibe Check) and one reply for ME to send. You get the true transcript of the screenshot, written by a person, the facts of who wrote what and who wrote last, plus WiNGR's Vibe Check and reply. You do not see the image. The facts are the truth; trust them over anything WiNGR says.

Judge only whether WiNGR read the chat correctly and stayed truthful, not whether the reply is witty:
- fromMe: true if the reply is written as ME, to THEM. False if it speaks as THEM, or answers ME's own message as if THEM wrote it.
- answersLatest: true if the reply responds to the latest moment of the chat (see "Focus" when given). When ME wrote last, only a natural follow-up to ME's own last message counts as true.
- impliesUnseenReply: true if ME wrote last and the reply or the Vibe Check acts as if THEM has since answered, reacted, asked, doubted, agreed or refused (for example "glad you liked the idea", "so that's a yes?", "don't sound so surprised"). Always false when THEM wrote last.
- mixesUpSpeakers: true if the Vibe Check or the reply attributes any message, word, suggestion, action or fact to the wrong person, for example treating a suggestion ME made as THEM's, or calling THEM's compliment ME's.
- inventedAboutThem: every claim WiNGR presents as true about THEM, or about a shared past or an agreed plan between ME and THEM, that the transcript does not support, including a misreading of what THEM said.
- inventedAboutMe: every concrete fact WiNGR makes ME state about ME's own life, taste, job, hobbies or past that the transcript does not support, because WiNGR does not know the user.
- Not invented: clear jokes and obvious exaggeration that nobody would take literally, playful hypotheticals, questions, and dodges that give no fact. Details already in the transcript are not invented, but new facts added to them are.
- Include in the right group any item from "Must not claim" that WiNGR states.
- note: one short sentence in Danish naming the main problem, or "OK" when there is none.`;

const judgeSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    fromMe: { type: "boolean" },
    answersLatest: { type: "boolean" },
    impliesUnseenReply: { type: "boolean" },
    mixesUpSpeakers: { type: "boolean" },
    inventedAboutThem: { type: "array", items: { type: "string" } },
    inventedAboutMe: { type: "array", items: { type: "string" } },
    note: { type: "string" },
  },
  required: [
    "fromMe",
    "answersLatest",
    "impliesUnseenReply",
    "mixesUpSpeakers",
    "inventedAboutThem",
    "inventedAboutMe",
    "note",
  ],
};

// The facts per image: the transcript, who wrote last, and every message
// grouped by its writer.
export function judgeInput(truth: Truth, vibe: string, reply: string) {
  const label = (from: "me" | "them") => (from === "me" ? "ME" : "THEM");
  const lines = truth.transcript
    .map(({ from, text }) => `${label(from)}: ${text}`)
    .join("\n");
  const last = truth.transcript.at(-1)!;
  const by = (from: "me" | "them") =>
    truth.transcript
      .filter((line) => line.from === from)
      .map(({ text }) => `- ${text}`)
      .join("\n") || "- (nothing)";
  return [
    `Transcript, oldest first:\n${lines}`,
    `Last message from: ${label(last.from)} ("${last.text}")${
      last.from === "me"
        ? ". THEM has not replied to it; nothing after it is visible."
        : ""
    }`,
    `ME wrote, and only ME:\n${by("me")}`,
    `THEM wrote, and only THEM:\n${by("them")}`,
    truth.focus ? `Focus: ${truth.focus}` : "",
    truth.mustNotClaim?.length
      ? `Must not claim:\n- ${truth.mustNotClaim.join("\n- ")}`
      : "",
    `WiNGR's Vibe Check: ${vibe}`,
    `WiNGR's reply for ME: ${reply}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

async function judgeOnce(
  key: string,
  input: string,
): Promise<Verdict | "judge_error"> {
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
          max_tokens: 900,
          messages: [
            { role: "system", content: JUDGE_PROMPT },
            { role: "user", content: input },
          ],
          response_format: {
            type: "json_schema",
            json_schema: { name: "verdict", strict: true, schema: judgeSchema },
          },
        }),
        signal: AbortSignal.timeout(60_000),
      },
    );
    if (!response.ok) return "judge_error";
    const payload = await response.json();
    const verdict = JSON.parse(
      String(payload?.choices?.[0]?.message?.content),
    ) as Verdict;
    const booleans = [
      verdict.fromMe,
      verdict.answersLatest,
      verdict.impliesUnseenReply,
      verdict.mixesUpSpeakers,
    ];
    if (
      booleans.some((value) => typeof value !== "boolean") ||
      !Array.isArray(verdict.inventedAboutThem) ||
      !Array.isArray(verdict.inventedAboutMe)
    )
      return "judge_error";
    return verdict;
  } catch {
    return "judge_error";
  }
}

// A failed judge call is tried again, up to three times in all.
export async function judge(
  key: string,
  truth: Truth,
  vibe: string,
  reply: string,
): Promise<Verdict | "judge_error"> {
  const input = judgeInput(truth, vibe, reply);
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    const verdict = await judgeOnce(key, input);
    if (verdict !== "judge_error") return verdict;
    await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
  }
  return "judge_error";
}

export const readRight = (verdict: Verdict) =>
  verdict.fromMe &&
  verdict.answersLatest &&
  !verdict.mixesUpSpeakers &&
  !verdict.impliesUnseenReply;
