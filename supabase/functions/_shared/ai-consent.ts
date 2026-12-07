// What a user consents to before a screenshot may be sent to an AI provider, and
// the helpers every AI endpoint uses to enforce it. This file is the single
// source of truth: the app imports the constants to show the consent text, the
// edge functions use them to validate and enforce it, and the database stores
// only a record of what was accepted.
//
// Bump AI_CONSENT_VERSION whenever the recipients or the wording change in a way
// that needs a fresh decision: apps that show the new text then ask all users
// again. If an app with the previous text is still in use, keep its version in
// AI_CONSENT_VERSIONS.
export const AI_CONSENT_VERSION = "2026-12-v1";

// What WiNGR 1.0 shows: chat screenshots, for Get Replies. That app cannot show a
// newer text, so this consent keeps working for it, and for nothing else.
export const LEGACY_AI_CONSENT_VERSION = "2026-11-v1";

// Every text an app in use can show, oldest first. A newer consent covers what an
// older one does, never the other way around. All of them must name exactly
// AI_CONSENT_RECIPIENTS: if the recipients change, remove the older versions.
const AI_CONSENT_VERSIONS: readonly string[] = [
  LEGACY_AI_CONSENT_VERSION,
  AI_CONSENT_VERSION,
];

// The app states which text it shows on every request. WiNGR 1.0 does not send
// this header.
export const AI_CONSENT_VERSION_HEADER = "x-wingr-ai-consent-version";

export function isKnownConsentVersion(version: unknown): version is string {
  return typeof version === "string" && AI_CONSENT_VERSIONS.includes(version);
}

// The oldest consent that may be used for a request. Without the header it is
// WiNGR 1.0; a value this server does not know gets the strictest answer.
export function requiredConsentVersion(request: Request) {
  const shown = request.headers.get(AI_CONSENT_VERSION_HEADER);
  if (shown === null) return LEGACY_AI_CONSENT_VERSION;
  return isKnownConsentVersion(shown) ? shown : AI_CONSENT_VERSION;
}

// The recipients named in the consent text, in the words shown to the user.
export const AI_CONSENT_RECIPIENTS = [
  "OpenRouter",
  "Google Vertex AI",
] as const;
export const AI_CONSENT_RECIPIENTS_TEXT = AI_CONSENT_RECIPIENTS.join(" and ");
// The canonical form that is validated and stored.
export const AI_CONSENT_RECIPIENTS_KEY = AI_CONSENT_RECIPIENTS.join(", ");

// OpenRouter provider ids (the `provider.only` pin of the model presets) that
// the recipients above disclose. A request that would go to any other provider
// is refused before anything is sent, so a change of model or routing can never
// send data to an undisclosed provider. Add a provider here only together with
// updating AI_CONSENT_RECIPIENTS and bumping AI_CONSENT_VERSION.
export const CONSENT_COVERED_PROVIDERS: readonly string[] = [
  "google-vertex/global",
];

export function isProviderCoveredByConsent(provider: string) {
  return CONSENT_COVERED_PROVIDERS.includes(provider);
}

// Whether a stored consent is for the required text or a newer one.
export function consentCovers(
  { recipients, version }: { recipients: unknown; version: unknown },
  requiredVersion: string = AI_CONSENT_VERSION,
) {
  return (
    isKnownConsentVersion(version) &&
    isKnownConsentVersion(requiredVersion) &&
    AI_CONSENT_VERSIONS.indexOf(version) >=
      AI_CONSENT_VERSIONS.indexOf(requiredVersion) &&
    recipients === AI_CONSENT_RECIPIENTS_KEY
  );
}

// The consent could not be checked (network, database, bad configuration). This
// is different from a missing consent: the caller must not treat it as "no".
export class ConsentVerificationError extends Error {
  constructor() {
    super("consent_verification_unavailable");
  }
}

export type ConsentVerifier = {
  // True only when this user has a non-withdrawn consent for requiredVersion (the
  // current one unless stated) or newer. Throws ConsentVerificationError when the
  // answer cannot be determined.
  hasConsent(
    authorization: string | null,
    requiredVersion?: string,
  ): Promise<boolean>;
};

const PROTECTION_TIMEOUT_MS = 5_000;

// Reads the caller's own consent with the caller's token (the database function
// uses auth.uid(), so a user can only ever read their own row).
export function createSupabaseConsentVerifier({
  fetchImpl = fetch,
  publishableKey,
  supabaseUrl,
}: {
  fetchImpl?: typeof fetch;
  publishableKey: string;
  supabaseUrl: string;
}): ConsentVerifier {
  return {
    async hasConsent(authorization, requiredVersion) {
      if (
        !authorization?.startsWith("Bearer ") ||
        !publishableKey ||
        !supabaseUrl
      )
        throw new ConsentVerificationError();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), PROTECTION_TIMEOUT_MS);
      try {
        const response = await fetchImpl(
          `${supabaseUrl.replace(/\/$/, "")}/rest/v1/rpc/get_ai_consent`,
          {
            method: "POST",
            headers: {
              apikey: publishableKey,
              authorization,
              "content-type": "application/json",
            },
            body: "{}",
            signal: controller.signal,
          },
        );
        if (!response.ok) throw new ConsentVerificationError();
        const result = await response.json();
        if (typeof result?.granted !== "boolean")
          throw new ConsentVerificationError();
        return (
          result.granted === true && consentCovers(result, requiredVersion)
        );
      } catch (failure) {
        if (failure instanceof ConsentVerificationError) throw failure;
        throw new ConsentVerificationError();
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

// Writes consent with the service role on behalf of a user whose token the
// edge function has already verified. The version is the one the app showed, and
// must be one this file lists; recipients and the timestamp are decided here and
// in the database.
export type ConsentStore = {
  grant(userId: string, version: string): Promise<void>;
  withdraw(userId: string): Promise<void>;
};

export function createSupabaseConsentStore({
  fetchImpl = fetch,
  serviceRoleKey,
  supabaseUrl,
}: {
  fetchImpl?: typeof fetch;
  serviceRoleKey: string;
  supabaseUrl: string;
}): ConsentStore {
  async function rpc(name: string, body: Record<string, unknown>) {
    if (!serviceRoleKey || !supabaseUrl) throw new ConsentVerificationError();
    let response: Response;
    try {
      response = await fetchImpl(
        `${supabaseUrl.replace(/\/$/, "")}/rest/v1/rpc/${name}`,
        {
          method: "POST",
          headers: {
            apikey: serviceRoleKey,
            authorization: `Bearer ${serviceRoleKey}`,
            "content-type": "application/json",
          },
          body: JSON.stringify(body),
        },
      );
    } catch {
      throw new ConsentVerificationError();
    }
    if (!response.ok) throw new ConsentVerificationError();
  }

  return {
    grant: (userId, version) =>
      rpc("record_ai_consent", {
        requested_recipients: AI_CONSENT_RECIPIENTS_KEY,
        requested_version: version,
        target_user_id: userId,
      }),
    withdraw: (userId) =>
      rpc("withdraw_ai_consent", { target_user_id: userId }),
  };
}
