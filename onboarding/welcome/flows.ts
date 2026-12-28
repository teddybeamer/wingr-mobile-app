// The two flows after the welcome questions (Figma "onboarding dec 28"). The
// struggle picked on WelcomeScreen4 decides which one the user gets:
// - "chat" (a → b → c): the reply simulator, Emma's chat.
// - "story" (a1 → b2 → b3/b4): opening on Emma's story.
// Both end on the same wrap-up (d), whose 2nd and 3rd WiNGR messages speak to
// the struggle and to what the user said better texting would change.
//
// All copy lives here; the pages only render it.

export type FlowKind = "chat" | "story";

export type Move = {
  // The reply the user can pick (and then sends).
  text: string;
  // Emma's answer to it.
  answer: string;
  // WiNGR's feedback: a short first line, then why it worked.
  feedback: string;
};

export type Flow = {
  kind: FlowKind;
  // a / a1: WiNGR recalls the situation.
  recall: string[];
  // b / b2: what Emma sent (chat) or posted (story caption).
  opener: string;
  moves: Move[];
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
        text: "nah i just know when i like someone",
        answer: "okay that’s actually kinda sweet",
        feedback:
          "Smooth. You made it personal.\nBeing genuine and direct shows interest without trying too hard.",
      },
      {
        text: "damn my mom would be devastated",
        answer: "hahaha stop 😭",
        feedback:
          "Nice. You flipped the vibe.\nA little self-aware humor turns skepticism into playful banter.",
      },
      {
        text: "guess you’ll have to get to know me then",
        answer: "haha maybe i will",
        feedback:
          "Look at you. She’s curious.\nYou stayed confident and gave her an opening to get closer.",
      },
    ],
  },
  story: {
    kind: "story",
    recall: [RECALL_FIRST, "she’s cute. she just posted a story", RECALL_LAST],
    opener: "Finally tried the new place",
    moves: [
      {
        text: "was it any good?",
        answer: "yesss actually really good!",
        feedback:
          "Nice, you’re in.\nYou got a reply, now a little teasing could turn small talk into flirting.",
      },
      {
        text: "is it first date material or are we going somewhere else?",
        answer: "hahaha already planning our first date?",
        feedback:
          "Smooth. She’s playing along.\nA little confidence and playful flirting give her something to build on.",
      },
      {
        text: "cute. now we just need a spot for dessert",
        answer: "we? already planning our first date? 👀",
        feedback:
          "See what you did there?\nYou turned small talk into flirting by playfully suggesting a date. Now she’s playing along.",
      },
    ],
  },
};

// Struggles (WelcomeScreen4) that open on her story; the rest get the chat.
const STORY_STRUGGLES = new Set(["starting", "flirting", "dates"]);

export function flowFor(struggleId: string | null): Flow {
  return struggleId !== null && STORY_STRUGGLES.has(struggleId)
    ? FLOWS.story
    : FLOWS.chat;
}

// d: WiNGR's wrap-up. The 2nd message calms or motivates about the struggle,
// the 3rd picks up what they hope better texting changes.
const WRAP_UP_FIRST = "see how easy that was?";

const STRUGGLE_LINES: Record<string, string> = {
  starting: "the first message is the scariest part. you just nailed it.",
  "keeping-alive": "no more chats dying after three messages.",
  flirting: "flirting isn’t a talent you’re born with. you just did it.",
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
