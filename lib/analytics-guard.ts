// The last check before anything leaves the device for PostHog. Every event,
// including the SDK's own, passes through `sanitizeAnalyticsEvent` (PostHog's
// `before_send`), which enforces three allowlists:
//
//   1. the event name: WiNGR's own events and the SDK's app lifecycle events;
//      anything else (taps, screens, exceptions, future SDK events) is dropped;
//   2. the property names: WiNGR's own properties and the SDK's `$` context
//      (device model, OS, app version, …), minus anything that can carry UI text
//      or page content;
//   3. the property values: WiNGR's own properties may only be numbers,
//      booleans or short codes (letters, digits, `_ . : -`, no spaces), so no
//      screenshot, photo, conversation text, context, reply, vibe check or
//      opener can ever be sent, even by mistake.
//
// To track something new, add its event and property names here. The tests
// fail if the app captures an event this file does not allow.

export const ANALYTICS_EVENTS = [
  // Onboarding
  "onboarding_started",
  "onboarding_step_viewed",
  "onboarding_step_advanced",
  "onboarding_answers_submitted",
  "onboarding_page_viewed",
  "onboarding_game_move",
  "onboarding_game_scanned",
  "onboarding_game_sent",
  "onboarding_upload_skipped",
  "onboarding_completed",
  // Choosing a screenshot (onboarding, Get Replies and Openers)
  "screenshot_upload_pressed",
  "photo_permission_denied",
  "image_picker_opened",
  "image_picker_cancelled",
  // AI consent (Privacy step and the consent popup)
  "ai_consent_shown",
  "ai_consent_accepted",
  "ai_consent_declined",
  "ai_consent_save_failed",
  // Get Replies
  "screenshot_selected",
  "screenshot_analysis_started",
  "screenshot_analysis_completed",
  "screenshot_analysis_failed",
  "reply_generation_started",
  "reply_generated",
  "reply_generation_failed",
  "reply_tone_changed",
  "reply_copied",
  // Openers
  "opener_screenshot_selected",
  "opener_starters_started",
  "opener_starters_completed",
  "opener_starters_failed",
  "opener_generation_started",
  "opener_generated",
  "opener_generation_failed",
  "opener_tone_changed",
  "opener_copied",
  // Paywall
  "paywall_plan_selected",
  "paywall_prices_unavailable",
  "paywall_purchase_started",
  "paywall_purchase_completed",
  "paywall_purchase_cancelled",
  "paywall_cancel_reason_shown",
  "paywall_cancel_reason_selected",
  "paywall_cancel_reason_skipped",
  "paywall_purchase_failed",
  "paywall_purchase_missing_entitlement",
  "paywall_restore_started",
  "paywall_restore_failed",
  "paywall_restore_missing_entitlement",
  // App lifecycle, captured by the SDK (retention and active users).
  "Application Installed",
  "Application Updated",
  "Application Opened",
  "Application Became Active",
  "Application Backgrounded",
] as const;

const ALLOWED_EVENTS: ReadonlySet<string> = new Set(ANALYTICS_EVENTS);

// WiNGR's own properties, plus the version fields of the lifecycle events. The
// lifecycle `url` (the link that opened the app) is deliberately not allowed.
export const ANALYTICS_PROPERTIES = [
  // The welcome questions: answer ids, never the label text.
  "age_range",
  "hoped_change",
  "onboarding_flow",
  "struggle",
  // The onboarding game: ids from onboarding/welcome/flows.ts.
  "move_id",
  "outcome",
  "page_id",
  "can_ask_again",
  "duration_ms",
  "error_code",
  "failure_reason",
  "flow",
  "http_status",
  "method",
  "output_contract",
  "plan",
  "previous_tone",
  // Why a purchase was cancelled: an id from lib/paywall-cancel.ts.
  "reason",
  "source",
  "step_id",
  "step_index",
  "tone",
  "total_steps",
  "version",
  "build",
  "previous_version",
  "previous_build",
] as const;

const ALLOWED_PROPERTIES: ReadonlySet<string> = new Set(ANALYTICS_PROPERTIES);

// SDK context properties that could carry what is on screen.
const BLOCKED_SDK_PROPERTY = /^\$(el_|elements|exception|screenshot|snapshot)/;

// A code, an enum value or a version: never a sentence.
const SAFE_STRING = /^[A-Za-z0-9_.:-]{1,64}$/;

function isSafeValue(value: unknown) {
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value === "boolean") return true;
  return typeof value === "string" && SAFE_STRING.test(value);
}

type AnalyticsEvent = {
  event: string;
  properties?: Record<string, unknown>;
};

export function sanitizeAnalyticsEvent<T extends AnalyticsEvent>(
  event: T | null,
): T | null {
  if (!event || !ALLOWED_EVENTS.has(event.event)) return null;
  const properties: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(event.properties ?? {})) {
    if (key.startsWith("$")) {
      if (!BLOCKED_SDK_PROPERTY.test(key)) properties[key] = value;
    } else if (ALLOWED_PROPERTIES.has(key) && isSafeValue(value)) {
      properties[key] = value;
    }
  }
  return { ...event, properties };
}
