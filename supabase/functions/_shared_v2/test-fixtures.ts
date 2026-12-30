export const input = {
  screenshot: "data:image/png;base64,iVBORw0KGgo=",
  selectedTone: "playful" as const,
};
export const result = {
  replyable: true,
  vibeCheck: {
    interestLevel: "High" as const,
    conversationEnergy: "De er med på planen.",
    bestTone: "direct" as const,
    risk: "Hold det enkelt.",
    summary: "Foreslå et sted.",
  },
  replies: ["Skal vi finde en café ved søerne?"],
};

export const providerResult = { ...result, failureReason: null };
// The same answer as WiNGR 1.1's ordered schema returns it.
export const orderedProviderResult = {
  ...providerResult,
  lastMessageFrom: "match",
  language: "da",
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// The model's answer in the shape the request asked for: WiNGR 1.1's ordered
// schema adds lastMessageFrom and language, WiNGR 1.0's schema has neither.
export function inRequestedShape(value: unknown, init?: RequestInit) {
  const schema = init?.body
    ? JSON.parse(String(init.body))?.response_format?.json_schema?.schema
    : undefined;
  if (
    !schema?.required?.includes("lastMessageFrom") ||
    !isRecord(value) ||
    "lastMessageFrom" in value
  )
    return value;
  const replyable = value.replyable === true;
  return {
    ...value,
    lastMessageFrom: replyable ? "match" : null,
    language: replyable ? "da" : null,
  };
}

export function asProviderResult(value: unknown, init?: RequestInit) {
  if (!isRecord(value) || !("replyable" in value) || "failureReason" in value)
    return inRequestedShape(value, init);
  return inRequestedShape(
    {
      ...value,
      failureReason: value.replyable === true ? null : "unknown",
    },
    init,
  );
}
