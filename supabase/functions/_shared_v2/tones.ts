import type { ReplyTone } from "./conversation.ts";

// What each tone does (owner's definitions, 2026-12-30). A request gets only the
// rule for its own tone, as the last thing in the system prompt: with all three in
// the middle of the prompt, Bold and Casual came out as Playful (reply-eval,
// 2026-12-30). "direct" is shown to the user as Bold. WiNGR 1.0 keeps its own
// wording in SYSTEM_PROMPT.
const TONES: Record<ReplyTone, string> = {
  playful: `playful: light teasing, dry humor and natural flirting. Write a tease or a playful challenge THEM can push back on, or a light question.`,
  casualSmallTalk: `casualSmallTalk: relaxed, effortless and curious, the way ME would text a friend. Write a light question or an easy, sincere comment about what THEM said or shared. No flirting, no teasing, no jokes at anyone's expense, no challenges and no hints about meeting. When THEM teases or flirts, take it lightly and move on to something ME is curious about. When THEM suggests meeting, answer that simply and kindly.`,
  direct: `direct, shown to the user as Bold: flirtatious, confident and slightly daring. The text always makes it clear that ME is interested in THEM: a confident compliment on something THEM said, did or chose, or a flirty admission. A joke, a tease or a remark alone is playful, not direct: whatever the text starts with, ME's interest has to come through. Prefer a statement over a question. Keep it calm and short: one concrete detail, then what it does to ME. No big words and no begging. Never arrogant, aggressive or sexual, and never pushy. When THEM says no, hesitates or pulls away, drop it.`,
};

// Added to Bold, and only for a user who has said they are 18 or over.
const BOLD_MEETING = `Leading toward ME and THEM seeing each other is one more way for direct to show interest, not the default: use it only when the latest message or the picture naturally invites it, usually as a hint and rarely straight out, and never when an earlier text from Wingr already did. Never name a specific day, time or place.`;
// Everyone else: 13-17, and apps that do not say (WiNGR 1.1).
const NO_MEETING = `Never be the one to bring up ME and THEM meeting or seeing each other: no suggestion, no invitation and no hint. When THEM has brought it up, the rule for that above applies.`;

// The app sends this header with the value "1" when the user said in onboarding
// that they are 18 or over. Without it the user counts as under 18.
export const ADULT_HEADER = "x-wingr-adult";
export const saysAdult = (request: Request) =>
  request.headers.get(ADULT_HEADER) === "1";

// A request together with what the header said.
export type AgeAware<T> = T & { adult?: boolean };

export function toneInstruction(tone: ReplyTone, adult = false) {
  return `The selectedTone for this text, which outranks every other style rule above, is ${TONES[tone]}
${adult && tone === "direct" ? `${BOLD_MEETING}\n` : ""}${adult ? "" : `${NO_MEETING}\n`}The mood of the chat never changes the tone, with two exceptions. When the chat is serious or sad, be kind and calm, without jokes, flirting or meeting. When anything shows that ME or THEM is under 18, never flirt and never suggest or hint at meeting.`;
}

// Only for recommending a tone in the Vibe Check.
export const BEST_TONE_MEANINGS = `For bestTone, playful means teasing and joking, casualSmallTalk relaxed and friendly, and direct showing clear interest.`;
