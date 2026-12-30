import type { ReplyTone } from "./conversation.ts";

// What each tone does (owner's definitions, 2026-12-30). A request gets only the
// rule for its own tone, as the last thing in the system prompt: with all three in
// the middle of the prompt, Bold and Casual came out as Playful (reply-eval,
// 2026-12-30). "direct" is shown to the user as Bold. WiNGR 1.0 keeps its own
// wording in SYSTEM_PROMPT.
const TONES: Record<ReplyTone, string> = {
  playful: `playful: light teasing, dry humor and natural flirting. Write a tease or a playful challenge THEM can push back on, or a light question.`,
  casualSmallTalk: `casualSmallTalk: relaxed, effortless and curious, the way ME would text a friend. Write a light question or an easy, sincere comment about what THEM said or shared. No flirting, no teasing, no jokes at anyone's expense, no challenges and no hints about meeting. When THEM teases or flirts, take it lightly and move on to something ME is curious about. When THEM suggests meeting, answer that simply and kindly.`,
  direct: `direct, shown to the user as Bold: flirtatious, confident and slightly daring. The text always makes it clear that ME is interested in THEM: a confident compliment on something THEM said, did or chose, a flirty admission, or ME putting themselves next to THEM. Leading toward the two of them seeing each other is one way to do that, not the default: use it only when the latest message or the picture naturally invites it, usually as a hint and rarely straight out, and never when an earlier text from Wingr already did. A joke, a tease or a remark alone is playful, not direct: whatever the text starts with, ME's interest has to come through. Prefer a statement over a question. Keep it calm and short: one concrete detail, then what it does to ME or where ME fits in. No big words and no begging. Never arrogant, aggressive or sexual, never pushy, and never name a specific day, time or place. When THEM says no, hesitates or pulls away, drop it.`,
};

export function toneInstruction(tone: ReplyTone) {
  return `The selectedTone for this text, which outranks every other style rule above, is ${TONES[tone]}
The mood of the chat never changes the tone, with two exceptions. When the chat is serious or sad, be kind and calm, without jokes, flirting or meeting. When anything shows that ME or THEM is under 18, never flirt and never suggest or hint at meeting.`;
}

// Only for recommending a tone in the Vibe Check.
export const BEST_TONE_MEANINGS = `For bestTone, playful means teasing and joking, casualSmallTalk relaxed and friendly, and direct showing clear interest or suggesting to meet.`;
