import {
  ConversationError,
  MAX_PREVIOUS_WINGR_SUGGESTIONS,
  parseConversationRequest,
  parseConversationResult,
} from "../supabase/functions/_shared_v2/conversation";
import type {
  AnalyzeScreenshotResult,
  ReplyTone,
  SuggestedReply,
} from "../types/wingr";
import { imageKey, recentReplies, rememberReplies } from "./recent-replies";
import { postJsonToWingrBackend } from "./wingr-api";

// WiNGR 1.0.0 (2) uses the compact response contract, which the original
// /ai-conversation endpoint (still serving build 1) does not return.
export const AI_CONVERSATION_PATH = "/ai-conversation-v2";

export function toAppResult(
  value: unknown,
  tone: ReplyTone,
  requestId: number,
): AnalyzeScreenshotResult {
  const result = parseConversationResult(value);
  if (!result.replyable || !result.vibeCheck)
    throw new ConversationError("unusable_screenshot");
  return {
    vibeCheck: result.vibeCheck,
    replies: result.replies.map((text, index) => ({
      id: `${requestId}-${index}`,
      tone,
      text,
    })),
  };
}

export function selectPreviousWingrSuggestions(
  replies: readonly SuggestedReply[],
) {
  return replies
    .slice(-MAX_PREVIOUS_WINGR_SUGGESTIONS)
    .map((reply) => reply.text);
}

export async function analyzeScreenshot({
  screenshotUri,
  selectedTone,
  extraContext,
  previousWingrSuggestions,
  requestId,
  signal,
}: {
  screenshotUri: string;
  selectedTone: ReplyTone;
  extraContext?: string;
  previousWingrSuggestions?: string[];
  requestId: number;
  signal?: AbortSignal;
}): Promise<AnalyzeScreenshotResult> {
  const { readScreenshot } = await import("./screenshot");
  const screenshot = await readScreenshot(screenshotUri);
  if (signal?.aborted) throw new Error("Screenshot analysis cancelled.");
  // What the user sees now, and what this image got earlier.
  const key = imageKey(screenshot);
  const previous = [
    ...new Set([...recentReplies(key), ...(previousWingrSuggestions ?? [])]),
  ].slice(-MAX_PREVIOUS_WINGR_SUGGESTIONS);
  const body = parseConversationRequest({
    screenshot,
    selectedTone,
    extraContext,
    ...(previous.length ? { previousWingrSuggestions: previous } : {}),
  });
  if (typeof __DEV__ !== "undefined" && __DEV__) {
    console.info("[Wingr flow] backend request constructed", { requestId });
  }
  const result = await postJsonToWingrBackend<unknown>(
    AI_CONVERSATION_PATH,
    body,
    signal,
  );
  const appResult = toAppResult(result, selectedTone, requestId);
  rememberReplies(
    key,
    appResult.replies.map(({ text }) => text),
    MAX_PREVIOUS_WINGR_SUGGESTIONS,
  );
  return appResult;
}
