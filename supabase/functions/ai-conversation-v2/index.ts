import { createClient } from "npm:@supabase/supabase-js@2";
import { handleConversationRequest } from "../_shared_v2/analyze-conversation.ts";
import { createSupabaseConsentVerifier } from "../_shared/ai-consent.ts";
import { createRevenueCatEntitlementVerifier } from "../_shared/revenuecat-entitlement.ts";
import {
  parseFeatureModel,
  parseReasoningEffort,
} from "../_shared_v2/openrouter.ts";
import { createSupabaseUsageLimiter } from "../_shared_v2/usage-limit.ts";
import {
  createDeviceCheckOnboardingTrialManager,
  createSupabaseOnboardingTrialStore,
} from "../_shared_v2/onboarding-device-trial.ts";
import { createTrialCipher } from "../_shared/onboarding-device-trial.ts";
import { createAppleDeviceCheckClient } from "../_shared/devicecheck.ts";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const publishableKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const usageLimiter = createSupabaseUsageLimiter({
  publishableKey,
  supabaseUrl,
});
const entitlementVerifier = createRevenueCatEntitlementVerifier({
  apiKey: Deno.env.get("REVENUECAT_V2_SECRET_API_KEY") ?? "",
  monthlyProductResourceId:
    Deno.env.get("REVENUECAT_MONTHLY_PRODUCT_RESOURCE_ID") ?? "",
  proEntitlementResourceId:
    Deno.env.get("REVENUECAT_PRO_ENTITLEMENT_RESOURCE_ID") ?? "",
  projectId: Deno.env.get("REVENUECAT_PROJECT_ID") ?? "",
  weeklyProductResourceId:
    Deno.env.get("REVENUECAT_WEEKLY_PRODUCT_RESOURCE_ID") ?? "",
});

function createOnboardingTrialManager() {
  const environment = Deno.env.get("APPLE_DEVICECHECK_ENVIRONMENT");
  const keyId = Deno.env.get("APPLE_DEVICECHECK_KEY_ID");
  const privateKey = Deno.env.get("APPLE_DEVICECHECK_PRIVATE_KEY");
  const teamId = Deno.env.get("APPLE_DEVICECHECK_TEAM_ID");
  const encryptionKey = Deno.env.get("ONBOARDING_TRIAL_RESULT_ENCRYPTION_KEY");
  if (
    !serviceRoleKey ||
    (environment !== "development" && environment !== "production") ||
    !keyId ||
    !privateKey ||
    !teamId ||
    !encryptionKey
  )
    return undefined;
  try {
    return createDeviceCheckOnboardingTrialManager({
      cipher: createTrialCipher(encryptionKey),
      deviceCheck: createAppleDeviceCheckClient({
        environment,
        keyId,
        privateKey,
        teamId,
      }),
      store: createSupabaseOnboardingTrialStore({
        serviceRoleKey,
        supabaseUrl,
      }),
    });
  } catch {
    // iOS onboarding fails closed when this security configuration is absent.
    return undefined;
  }
}

const onboardingTrialManager = createOnboardingTrialManager();
const consentVerifier = createSupabaseConsentVerifier({
  publishableKey,
  supabaseUrl,
});
// This client has no administrative credentials. getClaims verifies the caller's
// JWT before its subject is used as the RevenueCat App User ID.
const callerClient = createClient(supabaseUrl, publishableKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

Deno.serve((request) =>
  handleConversationRequest(request, Deno.env.get("OPENROUTER_API_KEY") ?? "", {
    consentVerifier,
    entitlementVerifier,
    async getVerifiedUserId(accessToken) {
      const { data, error } = await callerClient.auth.getClaims(accessToken);
      if (error || typeof data?.claims?.sub !== "string") return null;
      return data.claims.sub;
    },
    onboardingTrialManager,
    // Gemini unless AI_MODEL_REPLIES (or else the shared AI_MODEL) names another
    // preset. The consent check still refuses a provider the consent text does
    // not name.
    model: parseFeatureModel(
      Deno.env.get("AI_MODEL_REPLIES"),
      Deno.env.get("AI_MODEL"),
    ),
    // Defaults to low; only the exact value "medium" changes it.
    reasoningEffort: parseReasoningEffort(Deno.env.get("AI_REASONING_EFFORT")),
    usageLimiter,
  }),
);
