import {
  getDefaultStorage,
  type OnboardingProgressStorage,
} from "./onboarding-progress";

// Whether the user said in onboarding that they are 18 or over. Bold only leads
// toward meeting for them (see _shared_v2/tones.ts). Stored as yes or no on the
// device, never the age itself. No answer, as after an update from WiNGR 1.1,
// counts as no.
export const AGE_GROUP_KEY = "wingr.age-group.v1";
const ADULT = "adult";
const NOT_ADULT = "not-adult";

// The ids of AGE_QUESTION (onboarding/welcome/questions.ts) from 18 and up.
export const ADULT_AGE_RANGES: readonly string[] = [
  "18-24",
  "25-34",
  "35-44",
  "45-plus",
];

export async function saveAgeRange(
  ageRange: string,
  storage?: OnboardingProgressStorage,
) {
  const resolved = storage ?? (await getDefaultStorage());
  await resolved.setItem(
    AGE_GROUP_KEY,
    ADULT_AGE_RANGES.includes(ageRange) ? ADULT : NOT_ADULT,
  );
}

export async function isAdult(storage?: OnboardingProgressStorage) {
  try {
    const resolved = storage ?? (await getDefaultStorage());
    return (await resolved.getItem(AGE_GROUP_KEY)) === ADULT;
  } catch {
    return false;
  }
}

export async function clearAgeGroup(storage?: OnboardingProgressStorage) {
  const resolved = storage ?? (await getDefaultStorage());
  await resolved.removeItem(AGE_GROUP_KEY);
}
