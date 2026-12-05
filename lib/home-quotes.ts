// Quotes for the bubble next to the logo on Home. A new one shows each time
// Home appears.
export const HOME_QUOTES = [
  "What if it works out",
  "Bold moves. Good stories",
  "Fortune favors the bold",
  "Nothing ventured, nothing gained",
  "Take the chance. Tell the story",
  "A little risk never hurt the plot",
  "Life’s too short for what-ifs",
  "You’ll never know unless you try",
  "Never force the vibe",
  "Imperfect is interesting",
  "Courage before comfort",
  "Take chances, not notes",
  "The magic is in the trying",
  "It’s a conversation, not an audition",
  "Connection over perfection",
  "Give luck a chance",
] as const;

// Deals the quotes in a shuffled order: every quote once before any repeats,
// and never the same one twice in a row (also across reshuffles).
export function createQuoteDeck(
  quotes: readonly string[],
  random: () => number = Math.random,
) {
  let deck: string[] = [];
  let previous: string | null = null;

  const shuffle = () => {
    const next = [...quotes];
    for (let i = next.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [next[i], next[j]] = [next[j], next[i]];
    }
    // Do not open the new round with the quote that closed the last one.
    if (next.length > 1 && next[0] === previous) {
      [next[0], next[1]] = [next[1], next[0]];
    }
    return next;
  };

  return () => {
    if (deck.length === 0) deck = shuffle();
    const quote = deck.shift() as string;
    previous = quote;
    return quote;
  };
}

// One deck for the app session, so each visit to Home gets the next quote.
export const nextHomeQuote = createQuoteDeck(HOME_QUOTES);
