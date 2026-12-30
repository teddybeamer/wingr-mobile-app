// The prompts being compared: "current" is the prompt the app used until
// 2026-12-30 (still WiNGR 1.0's SYSTEM_PROMPT), "short" is the same prompt with
// the replacements below. Nothing here changes the app; the winner is moved to
// supabase/functions/_shared_v2 by hand afterwards. "ordered" won and is now
// WiNGR 1.1's REPLIES_SYSTEM_PROMPT, character for character. quality.ts with
// --variant current calls production's own analyzeConversationScreenshot, so it
// tests that prompt, with production's retry and reply cleaning.
import { OPENER_SYSTEM_PROMPT } from "../../supabase/functions/_shared_v2/opener-prompting.ts";
import { SYSTEM_PROMPT } from "../../supabase/functions/_shared_v2/prompting.ts";

function replaceAll(prompt: string, changes: [string, string][]) {
  return changes.reduce((text, [from, to]) => {
    // A changed production prompt must fail here, not silently test nothing.
    if (text.split(from).length !== 2)
      throw new Error(`Not found exactly once: "${from.slice(0, 60)}"`);
    return text.replace(from, () => to);
  }, prompt);
}

const SHORT_REPLIES = replaceAll(SYSTEM_PROMPT, [
  [
    "Keep it short, confident and natural, something a real person would text, with subtle teasing and dry humor when appropriate.",
    "Keep it to one short line of about 4 to 12 words, never more than 16. One idea only: a tease, a reaction or a question, never several stacked together. Cut every word that does not earn its place; the sharpest version is usually the shortest. Only a serious or sensitive exchange may take a few words more. Confident and natural, something a real person would text, with subtle teasing and dry humor when appropriate.",
  ],
  [
    "For a usable conversation return a concise vibeCheck with interestLevel, conversationEnergy, bestTone, risk and summary, and exactly one final reply.",
    "For a usable conversation return a concise vibeCheck with interestLevel, conversationEnergy, bestTone, risk and summary, and exactly one final reply. Length: conversationEnergy at most 5 words, risk one sentence of at most 10 words, summary at most two short sentences and 25 words in total.",
  ],
]);

// The short openers won the first A/B 6-0 and are now production's own prompt
// (opener-prompting.ts), so "short" uses it as it is.
const SHORT_OPENERS = OPENER_SYSTEM_PROMPT;

// The third replies prompt, after the first A/B (short openers won 6-0, replies
// were a draw): one short line on a concrete hook, no invented past, no
// placeholders, natural Danish and the Vibe Check in the chat's language. Keeps
// the short Vibe Check. Its openers are the short ones, the A/B winner.
const OLD_PAST =
  "and do not commit ME to a specific fact, plan, time or place. Never invent a shared past between ME and THEM: no rematch, revanche, \"you still owe me\", \"last time\" or inside jokes the screenshot does not show. When THEM asks when ME is free or suggests meeting, keep it open and easy, for example by letting THEM pick a day, without promising a specific day or time.";
const OLD_FINAL =
  "Final check before answering: the reply and all three vibeCheck text fields (conversationEnergy, risk, summary) are in the language of the chat, so a Danish chat gets Danish in every one of them. Return only the strict structured result.";
const FOCUSED_CHANGES: [string, string][] = [
  [
    "Keep it short, confident and natural, something a real person would text, with subtle teasing and dry humor when appropriate.",
    "Keep it to one short line, typically 7 to 14 words and never more than 18. Build it on one concrete detail from the latest hook, usually THEM's latest message, and give THEM something easy to answer: a light question, a playful challenge or a tease they can push back on. Avoid comments that close the conversation, such as a verdict or a compliment that leaves nothing to answer. Confident and natural, something a real person would text, with subtle teasing and dry humor when appropriate.",
  ],
  [
    "For a usable conversation return a concise vibeCheck with interestLevel, conversationEnergy, bestTone, risk and summary, and exactly one final reply.",
    "For a usable conversation return a concise vibeCheck with interestLevel, conversationEnergy, bestTone, risk and summary, and exactly one final reply. Length: conversationEnergy at most 5 words, risk one sentence of at most 10 words, summary at most two short sentences and 25 words in total.",
  ],
  [
    "No explanations, speaker prefixes, quotation wrappers, or editable placeholders in replies.",
    "No explanations, speaker prefixes or quotation wrappers in replies, and never a placeholder or template slot such as [something], [your job] or [dit arbejde]: every reply must be ready to send exactly as written.",
  ],
  [
    "and do not commit ME to a specific fact, plan, time or place.",
    OLD_PAST,
  ],
  [
    "and never mix languages within one response.",
    "and never mix languages within one response. Danish must read like a natural Danish text message, not translated English, with everyday words and slang in their everyday meaning: \"smadret\" means exhausted or very tired, not smashing things.",
  ],
  [
    "Return only the strict structured result.",
    OLD_FINAL,
  ],
];
const FOCUSED_REPLIES = replaceAll(SYSTEM_PROMPT, FOCUSED_CHANGES);

// Replaces the new text of one change, matched by the production text it
// replaces. A change that is not found must fail here, not test nothing.
function override(
  changes: [string, string][],
  from: string,
  to: (old: string) => string,
): [string, string][] {
  if (!changes.some(([text]) => text === from))
    throw new Error(`No change for: "${from.slice(0, 60)}"`);
  return changes.map(([text, old]) => [text, text === from ? to(old) : old]);
}

// The last replies prompt: focused, with the language check written neutrally
// and the shared-past rule without example words that could lure the model.
const FINAL_CHANGES = override(
  override(
    FOCUSED_CHANGES,
    "and do not commit ME to a specific fact, plan, time or place.",
    () =>
      "and do not commit ME to a specific fact, plan, time or place. Assume ME and THEM have never met or done anything together unless the chat shows it. When THEM asks when ME is free or suggests meeting, keep it open and easy, for example by letting THEM pick a day, without promising a specific day or time.",
  ),
  "Return only the strict structured result.",
  () =>
    "Final check before answering: the reply and all three vibeCheck text fields (conversationEnergy, risk, summary) are in the language of the chat, whichever language that is. Return only the strict structured result.",
);
const FINAL_REPLIES = replaceAll(SYSTEM_PROMPT, FINAL_CHANGES);

// "final" plus two fields the model fills before it writes (lastMessageFrom and
// language, see ORDERED_SCHEMA in quality.ts), a follow-up rule for when the
// user wrote last, and a lower word target (6 to 12, at most 16). Only valid
// with that schema: the fields are removed before the app's parser.
const ORDERED_CHANGES: [string, string][] = [
  ...override(
    override(
      FINAL_CHANGES,
      "Keep it short, confident and natural, something a real person would text, with subtle teasing and dry humor when appropriate.",
      (old) =>
        old.replace(
          "typically 7 to 14 words and never more than 18",
          "typically 6 to 12 words and never more than 16",
        ),
    ),
    "For a usable conversation return a concise vibeCheck with interestLevel, conversationEnergy, bestTone, risk and summary, and exactly one final reply.",
    (old) =>
      `Fill the result in its field order. After replyable and failureReason, set lastMessageFrom: user when ME sent the last visible message, match when THEM did. Then set language: the language of the latest meaningful exchange, chosen by the language rule below. Both are null when replyable=false. Then write the vibeCheck and the reply in that language. ${old}`,
  ),
  [
    "If the latest message is from ME, offer a low-pressure follow-up only when sensible; do not answer ME's own question as if THEM wrote it or imply an unseen response.",
    "If the latest message is from ME (lastMessageFrom=user), write a natural follow-up to ME's own last message: a double text that builds on what ME just said. Never act as if THEM has replied, reacted or agreed, never answer ME's own message as if THEM wrote it, and never treat ME's words as THEM's.",
  ],
];
const ORDERED_REPLIES = replaceAll(SYSTEM_PROMPT, ORDERED_CHANGES);

// "ordered" with two fixes after its run: images without a chat (profiles
// above all) always get no_conversation, and when the user wrote last the Vibe
// Check, like the reply, never acts as if the match has answered.
const ME_LAST =
  "If the latest message is from ME (lastMessageFrom=user), write a natural follow-up to ME's own last message: a double text that builds on what ME just said. Never act as if THEM has replied, reacted or agreed, never answer ME's own message as if THEM wrote it, and never treat ME's words as THEM's.";
const FIXED_REPLIES = replaceAll(SYSTEM_PROMPT, [
  ...ORDERED_CHANGES.map(([from, to]): [string, string] => [
    from,
    to === ME_LAST
      ? `${ME_LAST} The same holds for the vibeCheck: say that THEM has not answered ME's last message yet, and never describe how THEM took it, whether it landed or worked, or what THEM thinks of it. Keep every message with the person who wrote it.`
      : to,
  ]),
  [
    "no_conversation when there is no identifiable text conversation;",
    "no_conversation when there is no identifiable text conversation between ME and THEM, which includes every dating or social profile, bio, prompt answers, post, story, caption, note, list, document, meme and photo, however much text it shows;",
  ],
  [
    "or no_replyable_message when an identifiable conversation has no readable conversational message that ME could reasonably respond to.",
    "or no_replyable_message when an identifiable conversation has no readable conversational message that ME could reasonably respond to. ownership_unclear and no_replyable_message are only for a visible chat thread between two people, never for a profile or any other image without one.",
  ],
]);

export const VARIANTS = {
  current: { openers: OPENER_SYSTEM_PROMPT, replies: SYSTEM_PROMPT },
  short: { openers: SHORT_OPENERS, replies: SHORT_REPLIES },
  focused: { openers: SHORT_OPENERS, replies: FOCUSED_REPLIES },
  final: { openers: SHORT_OPENERS, replies: FINAL_REPLIES },
  ordered: { openers: SHORT_OPENERS, replies: ORDERED_REPLIES },
  fixed: { openers: SHORT_OPENERS, replies: FIXED_REPLIES },
} as const;
export type VariantName = keyof typeof VARIANTS;
// The names on the result pages and in the tables.
export const VARIANT_LABELS: Record<VariantName, string> = {
  current: "nuværende",
  short: "kort",
  focused: "ny",
  final: "sidste",
  ordered: "rækkefølge",
  fixed: "rettet",
};
// The prompts that go with the lastMessageFrom/language schema in quality.ts.
export const ORDERED_FIELDS: ReadonlySet<string> = new Set(["ordered", "fixed"]);
export const isVariantName = (name: string): name is VariantName =>
  name in VARIANTS;
