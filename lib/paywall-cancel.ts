import {
  getDefaultStorage,
  type OnboardingProgressStorage,
} from "./onboarding-progress";

// The question asked when someone backs out of Apple's purchase sheet. Only the
// id is sent to PostHog (paywall_cancel_reason_selected), so it must stay a
// short code, never the label text.
export const CANCEL_REASONS = [
  { id: "too-expensive", label: "too expensive" },
  { id: "try-first", label: "want to try it first" },
  { id: "cannot-pay", label: "can’t pay with this account" },
  { id: "just-looking", label: "just looking" },
] as const;
export type CancelReasonId = (typeof CANCEL_REASONS)[number]["id"];

// The question is asked once per device, answered or not.
export const CANCEL_REASON_ASKED_KEY = "wingr.paywall.cancel-reason-asked.v1";

// True the first time only. When storage fails, nobody is asked: a missing
// answer is better than asking the same person every time.
export async function claimCancelReasonQuestion(
  storage?: OnboardingProgressStorage,
): Promise<boolean> {
  try {
    const resolved = storage ?? (await getDefaultStorage());
    if (await resolved.getItem(CANCEL_REASON_ASKED_KEY)) return false;
    await resolved.setItem(CANCEL_REASON_ASKED_KEY, "true");
    return true;
  } catch {
    return false;
  }
}
