// The loading screen is a small chat: a typing indicator ("...") shows for a
// moment, becomes a message that is typed out letter by letter, then a new
// indicator appears for the next message. After the last message the indicator
// stays until the answer arrives. This file is the pure timeline; the screen
// only runs timers and draws it.

import { createQuoteDeck } from "./home-quotes";

// The lines for each step of the chat, in order: hello, looking, finding,
// confidence, done. One line per step is shown, so the story stays the same
// while the words change from time to time.
export const REPLY_LOADING_STEPS: readonly (readonly string[])[] = [
  [
    "Let’s cook something up...",
    "Alright, I’m on it...",
    "Leave this one to me...",
    "Okay, wingman mode on...",
  ],
  [
    "Reading the vibe...",
    "Reading between the lines...",
    "Catching up on the chat...",
    "Checking the energy here...",
  ],
  [
    "Finding your opening...",
    "Looking for the right angle...",
    "Picking the perfect moment...",
    "Working out your next move...",
  ],
  [
    "Trust the process...",
    "No dry texts on my watch...",
    "Adding a little charm...",
    "Keeping it smooth...",
  ],
  [
    "Yep. This is the one...",
    "Oh, this is good...",
    "You’re going to like this...",
    "Okay, I’d reply to that...",
  ],
];

// Start Conversation's lines while the image is being read. It can show a
// person, a place or a thing, so no line says "who" or "what".
export const OPENER_LOADING_STEPS: readonly (readonly string[])[] = [
  [
    "Yup. I can work with this...",
    "Ooh, this looks interesting...",
    "Ooh, okay. Let’s take a look...",
    "Oh, this is going to be fun...",
  ],
  [
    "Reading the picture...",
    "Zooming in on the details...",
    "Taking it all in...",
    "Having a closer look...",
  ],
  [
    "Finding something worth talking about...",
    "Looking for the perfect way in...",
    "Spotting the little things...",
    "There’s a good story in here...",
  ],
  [
    "Skipping the boring openers...",
    "No “hey, how are you” here...",
    "Adding a little charm...",
    "Making it hard to ignore...",
  ],
  [
    "Okay, I’ve got a few ideas...",
    "Yep. That’s your opener...",
    "Oh, this is good...",
    "You’re going to like this...",
  ],
];

// Deals one line per step. Every step has its own shuffled deck, so each line is
// used once before it repeats, and never twice in a row.
export function createLoadingChat(
  steps: readonly (readonly string[])[],
  random?: () => number,
) {
  const decks = steps.map((lines) => createQuoteDeck(lines, random));
  return () => decks.map((nextLine) => nextLine());
}

// One set of decks for the app session.
export const nextReplyLoadingChat = createLoadingChat(REPLY_LOADING_STEPS);
export const nextOpenerLoadingChat = createLoadingChat(OPENER_LOADING_STEPS);

// How long the typing indicator shows before the first message, and before
// each later one.
export const FIRST_INDICATOR_MS = 1000;
export const NEXT_INDICATOR_MS = 700;
export const TYPING_MS_PER_LETTER = 26.7;
// Pause after a message is fully typed.
export const HOLD_MS = 600;

export type ChatState =
  // `shown` messages are done; the indicator is about to become message `shown`.
  | { phase: "indicator"; shown: number }
  // Message `shown` is being typed; `typed` of its letters are visible.
  | { phase: "typing"; shown: number; typed: number }
  // Every message is done: the indicator stays until the screen goes away.
  | { phase: "waiting"; shown: number };

export const INITIAL_CHAT_STATE: ChatState = { phase: "indicator", shown: 0 };

// Milliseconds until the next step, or null when the timeline has ended.
export function getChatStepDelay(
  state: ChatState,
  messages: readonly string[],
) {
  switch (state.phase) {
    case "indicator":
      return state.shown === 0 ? FIRST_INDICATOR_MS : NEXT_INDICATOR_MS;
    case "typing":
      return state.typed < messages[state.shown].length
        ? TYPING_MS_PER_LETTER
        : HOLD_MS;
    case "waiting":
      return null;
  }
}

export function advanceChat(
  state: ChatState,
  messages: readonly string[],
): ChatState {
  switch (state.phase) {
    case "indicator":
      return { phase: "typing", shown: state.shown, typed: 0 };
    case "typing": {
      if (state.typed < messages[state.shown].length) {
        return { ...state, typed: state.typed + 1 };
      }
      const shown = state.shown + 1;
      return shown < messages.length
        ? { phase: "indicator", shown }
        : { phase: "waiting", shown };
    }
    case "waiting":
      return state;
  }
}
