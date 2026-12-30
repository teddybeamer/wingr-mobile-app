// The replies WiNGR has already written for a screenshot, so a new one for the
// same image is a different one, also when the user picks the image again. Only in
// memory: nothing is stored, and it is gone when the app closes.

const MAX_IMAGES = 10;
const SAMPLES = 256;

const recent = new Map<string, string[]>();

// Tells images apart without keeping them: the length and evenly spread
// characters of the encoded image.
export function imageKey(image: string) {
  const step = Math.max(1, Math.floor(image.length / SAMPLES));
  let key = `${image.length}:`;
  for (let index = step - 1; index < image.length; index += step)
    key += image[index];
  return key;
}

export function recentReplies(key: string): readonly string[] {
  return recent.get(key) ?? [];
}

export function rememberReplies(
  key: string,
  replies: readonly string[],
  max: number,
) {
  const all = [...recentReplies(key), ...replies].slice(-max);
  // Last used goes last, so the image that is dropped is the oldest.
  recent.delete(key);
  recent.set(key, all);
  if (recent.size > MAX_IMAGES) {
    const [oldest] = recent.keys();
    recent.delete(oldest);
  }
}
