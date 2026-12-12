// What a user consents to before a screenshot may be sent to an AI provider, and
// the helpers every AI endpoint uses to enforce it. This file is the single
// source of truth: the app imports the constants to show the consent text, the
// edge functions use them to validate and enforce it, and the database stores
// only a record of what was accepted.
//
// Bump AI_CONSENT_VERSION whenever the recipients or the wording change in a way
// that needs a fresh decision: apps that show the new text then ask all users
// again.
//
// Each consent text names its recipients and covers exactly one provider. A
// stored consent counts only for the very text it was given to, so a consent can
// never send data to a provider its text does not name.
export const AI_CONSENT_VERSION = "2026-12-v2";

// TEMPORARY, until WiNGR 1.1 is released and 1.0 is retired: the text WiNGR 1.0
// shows (OpenRouter and Google Vertex AI, chat screenshots, Get Replies only).
// Its requests are answered by Gemini (see LEGACY_AI_CONFIGURATION in
// _shared_v2/openrouter.ts). Remove both together with Gemini.
export const LEGACY_AI_CONSENT_VERSION = "2026-11-v1";

const CONSENT_TEXTS: Readonly<
  Record<string, { provider: string; recipients: readonly string[] }>
> = {
  [AI_CONSENT_VERSION]: {
    provider: "mistral/fp8",
    recipients: ["OpenRouter", "Mistral AI"],
  },
  [LEGACY_AI_CONSENT_VERSION]: {
    provider: "google-vertex/global",
    recipients: ["OpenRouter", "Google Vertex AI"],
  },
};

// The app states which text it shows on every request. WiNGR 1.0 does not send
// this header.
export const AI_CONSENT_VERSION_HEADER = "x-wingr-ai-consent-version";

export function isKnownConsentVersion(version: unknown): version is string {
  return typeof version === "string" && Object.hasOwn(CONSENT_TEXTS, version);
}

// The consent a request needs: the text the app shows. Without the header it is
// WiNGR 1.0; a value this server does not know needs the current text.
export function requiredConsentVersion(request: Request) {
  const shown = request.headers.get(AI_CONSENT_VERSION_HEADER);
  if (shown === null) return LEGACY_AI_CONSENT_VERSION;
  return isKnownConsentVersion(shown) ? shown : AI_CONSENT_VERSION;
}

// The recipients named in the current consent text, in the words shown to the
// user.
export const AI_CONSENT_RECIPIENTS = ["OpenRouter", "Mistral AI"] as const;
export const AI_CONSENT_RECIPIENTS_TEXT = AI_CONSENT_RECIPIENTS.join(" and ");

// The canonical form of a text's recipients that is validated and stored.
export function consentRecipientsKey(version: string = AI_CONSENT_VERSION) {
  return isKnownConsentVersion(version)
    ? CONSENT_TEXTS[version].recipients.join(", ")
    : null;
}
export const AI_CONSENT_RECIPIENTS_KEY = consentRecipientsKey()!;

// The OpenRouter providers (the `provider.only` pin) a consent text discloses.
// A request that would go to any other provider is refused before anything is
// sent, so a change of model or routing can never send data to an undisclosed
// provider.
export function providersCoveredByConsent(
  version: string = AI_CONSENT_VERSION,
): readonly string[] {
  return isKnownConsentVersion(version) ? [CONSENT_TEXTS[version].provider] : [];
}

export function isProviderCoveredByConsent(
  provider: string,
  version: string = AI_CONSENT_VERSION,
) {
  return providersCoveredByConsent(version).includes(provider);
}

// Whether a stored consent was given to exactly the required text.
export function consentCovers(
  { recipients, version }: { recipients: unknown; version: unknown },
  requiredVersion: string = AI_CONSENT_VERSION,
) {
  return (
    isKnownConsentVersion(requiredVersion) &&
    version === requiredVersion &&
    recipients === consentRecipientsKey(requiredVersion)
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
        requested_recipients: consentRecipientsKey(version),
        requested_version: version,
        target_user_id: userId,
      }),
    withdraw: (userId) =>
      rpc("withdraw_ai_consent", { target_user_id: userId }),
  };
}
