import {
  getDefaultStorage,
  type OnboardingProgressStorage,
} from "./onboarding-progress";

// The App Store rating prompt is shown once per device, after the user has
// copied this many generations. Replies and openers count together.
export const COPIES_BEFORE_REVIEW = 3;

// How many generations have been copied, then "asked".
export const REVIEW_PROMPT_KEY = "wingr.review-prompt.v1";
const ASKED = "asked";

// Lets the card show "Copied" before the prompt covers it.
const PROMPT_DELAY_MS = 1200;

// Resolves to true when the system was asked to show its prompt. iOS decides
// whether it really appears, and never says so or what the user answered.
async function requestStoreReview(): Promise<boolean> {
  await new Promise((resolve) => setTimeout(resolve, PROMPT_DELAY_MS));
  // Imported here so a build without the native module still runs.
  const StoreReview = await import("expo-store-review");
  // False on TestFlight, where the prompt never appears.
  if (!(await StoreReview.isAvailableAsync())) return false;
  const { AppState } = await import("react-native");
  // Already left to paste the reply: the next copy tries again.
  if (AppState.currentState !== "active") return false;
  await StoreReview.requestReview();
  return true;
}

export function createReviewPrompt({
  requestReview = requestStoreReview,
  storage,
}: {
  requestReview?: () => Promise<boolean>;
  storage?: OnboardingProgressStorage;
} = {}) {
  // Copying the same card again is not a new generation. The cards themselves
  // are compared because their ids start over at every launch.
  const counted = new WeakSet<object>();
  let queue = Promise.resolve();

  const record = async (generation: object) => {
    const resolved = storage ?? (await getDefaultStorage());
    const stored = await resolved.getItem(REVIEW_PROMPT_KEY);
    if (stored === ASKED) return;
    let copies = Number(stored) || 0;
    if (!counted.has(generation)) {
      counted.add(generation);
      copies += 1;
      await resolved.setItem(REVIEW_PROMPT_KEY, String(copies));
    }
    if (copies < COPIES_BEFORE_REVIEW) return;
    if (await requestReview()) await resolved.setItem(REVIEW_PROMPT_KEY, ASKED);
  };

  // One at a time, so quick copies are all counted and never ask twice. A
  // failure must never reach the copy button.
  return (generation: object): Promise<void> => {
    queue = queue.then(() => record(generation)).catch(() => {});
    return queue;
  };
}

/** Call when a generated reply or opener has been copied. */
export const recordCopiedGeneration = createReviewPrompt();
