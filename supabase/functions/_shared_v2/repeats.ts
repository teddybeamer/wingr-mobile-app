// Has WiNGR just written this? The model is told to avoid its earlier texts, but
// sometimes answers with the same one anyway, so the code checks.

const wordsOf = (text: string) =>
  new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);

// The share of words two texts have in common that counts as the same text.
// Different answers to one screenshot share about a fifth of their words, two in
// the same tone about a third (measured on scripts/reply-eval, 2026-12-30).
export const SAME_TEXT_SHARE = 0.6;

export function isRepeat(text: string, previous: readonly string[] = []) {
  const words = wordsOf(text);
  return previous.some((earlier) => {
    const earlierWords = wordsOf(earlier);
    if (!words.size || !earlierWords.size)
      return text.trim() === earlier.trim();
    const shared = [...words].filter((word) => earlierWords.has(word)).length;
    const all = words.size + earlierWords.size - shared;
    return shared / all >= SAME_TEXT_SHARE;
  });
}

// Added to the prompt when the first answer was a repeat.
export const NEW_ANGLE_RULE = `One more rule for this answer: your last attempt was almost the same as an earlier text from Wingr. Write something clearly different, in the same selectedTone: pick another detail or make another kind of move, and do not reuse the earlier texts' joke, question or opening words.`;

// Only for that one extra request: more variation than the provider's default.
export const NEW_ANGLE_TEMPERATURE = 0.9;
