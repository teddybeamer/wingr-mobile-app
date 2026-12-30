// The two flows after the welcome questions (Figma "onboarding dec 28"). Where he
// usually loses them (LOSE_QUESTION) decides which one he gets, see flowFor:
// - "chat" (a → b → c): Emma has replied.
// - "story" (a1 → b2 → b3/b4): opening on Emma's story.
// He can lose: two of the three replies get him left on read. Either way he then
// screenshots the chat, WiNGR writes one line, he sends it and Emma opens up
// (GamePage). Both end on the same wrap-up (d), whose 2nd and 3rd messages speak
// to where he loses them and to what better texting would change.
//
// All copy lives here; the pages only render it. Nothing calls the AI.

export type FlowKind = "chat" | "story";

export type Move = {
  // Sent to PostHog (move_id), so a short code, never the text.
  id: string;
  // The reply the user can pick (and then sends).
  text: string;
  // Emma's answer to it; null when she only reads it.
  answer: string | null;
  outcome: "seen" | "replied";
  // WiNGR on why it died or worked.
  verdict: string;
};

// WiNGR's line, Emma's answer to it, and why it worked: a short first line, then
// the reason.
export type Rescue = { answer: string; feedback: string; reply: string };

export type Flow = {
  kind: FlowKind;
  // a / a1: WiNGR recalls the situation.
  recall: string[];
  // b / b2: what Emma sent (chat) or posted (story caption).
  opener: string;
  moves: Move[];
  // By how the user's own move went.
  rescues: Record<Move["outcome"], Rescue>;
};

const RECALL_FIRST = "remember the situation I talked about earlier?";
const RECALL_LAST = "time to cook 🔥";

export const FLOWS: Record<FlowKind, Flow> = {
  chat: {
    kind: "chat",
    recall: [RECALL_FIRST, "she’s cute. she’s flirting.", RECALL_LAST],
    opener: "you give off player vibes",
    moves: [
      {
        id: "why",
        text: "why would you say that?",
        answer: null,
        outcome: "seen",
        verdict: "bro... she was teasing. you took it to court",
      },
      {
        id: "mom",
        text: "damn my mom would be devastated",
        answer: "hahaha stop 😭",
        outcome: "replied",
        verdict: "she’s laughing. keep going.",
      },
      {
        id: "other-guys",
        text: "i’m not like other guys",
        answer: "that’s what they all say",
        outcome: "seen",
        verdict: "nah bro... that’s exactly what a player would say",
      },
    ],
    rescues: {
      replied: {
        reply: "for real though, i just know when i like someone",
        answer: "okay that’s actually kinda sweet",
        feedback:
          "Smooth. You made it personal.\nBeing genuine and direct shows interest without trying too hard.",
      },
      seen: {
        reply: "only at uno. my grandma still won’t talk to me",
        answer: "hahaha what did you do to her 😭",
        feedback:
          "Look at you. She’s hooked.\nYou laughed off the player thing, and now she’s the one asking questions.",
      },
    },
  },
  story: {
    kind: "story",
    recall: [RECALL_FIRST, "she’s cute. she just posted a story", RECALL_LAST],
    opener: "Finally tried the new place",
    moves: [
      {
        id: "emoji",
        text: "😍",
        answer: null,
        outcome: "seen",
        verdict: "she got 40 of those today.",
      },
      {
        id: "any-good",
        text: "was it any good?",
        answer: "yesss actually really good!",
        outcome: "seen",
        verdict: "nice question. dead end.",
      },
      {
        id: "first-date",
        text: "is it first date material or are we going somewhere else?",
        answer: "hahaha already planning our first date?",
        outcome: "replied",
        verdict: "she said date first. don’t blow it.",
      },
    ],
    rescues: {
      replied: {
        reply: "planning? i already picked dessert",
        answer: "hahaha ok where are we going?",
        feedback:
          "Smooth. She’s playing along.\nA little confidence and playful flirting give her something to build on.",
      },
      seen: {
        reply: "cute. now we just need a spot for dessert",
        answer: "we? already planning our first date? 👀",
        feedback:
          "See what you did there?\nYou turned small talk into flirting by playfully suggesting a date. Now she’s playing along.",
      },
    },
  },
};

// Where he loses them -> the situation he gets to play.
const FLOW_BY_ANSWER: Record<string, FlowKind> = {
  dates: "story",
  "keeping-alive": "chat",
  overthinking: "chat",
  starting: "story",
};

export function flowFor(struggleId: string | null): Flow {
  return FLOWS[(struggleId && FLOW_BY_ANSWER[struggleId]) || "chat"];
}

// d: WiNGR's wrap-up. The 2nd message calms or motivates about the struggle,
// the 3rd picks up what they hope better texting changes.
const WRAP_UP_FIRST = "see how easy that was?";

const STRUGGLE_LINES: Record<string, string> = {
  starting: "the first message is the scariest part. you just nailed it.",
  "keeping-alive": "no more chats dying after three messages.",
  overthinking: "no more overthinking every reply. you’ve got this.",
  dates: "small talk to date talk in one message. you can do this.",
};

const CHANGE_LINES: Record<string, string> = {
  confident: "just be you. i’ll bring the confidence 🔥",
  dates: "just be you. i’ll help you land the date 🔥",
  overthinking: "just be you. i’ll help with the words 🔥",
  flirt: "just be you. i’ll keep the flirting smooth 🔥",
  "someone-special": "just be you. i’ll help you find your person 🔥",
};

// Figma's own lines, for when an answer is missing.
const DEFAULT_STRUGGLE_LINE = "no more overthinking or holding back";
const DEFAULT_CHANGE_LINE = "just be you. i’ll help with the words 🔥";

export function wrapUpMessages(
  struggleId: string | null,
  changeId: string | null,
): string[] {
  return [
    WRAP_UP_FIRST,
    (struggleId && STRUGGLE_LINES[struggleId]) ?? DEFAULT_STRUGGLE_LINE,
    (changeId && CHANGE_LINES[changeId]) ?? DEFAULT_CHANGE_LINE,
  ];
}
