import * as ImagePicker from "expo-image-picker";
import { useEffect, useRef, useState } from "react";
import {
  analyzeScreenshot as requestAnalysis,
  selectPreviousWingrSuggestions,
} from "../lib/wingr-ai";
import { posthog } from "../lib/posthog";
import {
  AI_OUTPUT_CONTRACT,
  ConversationError,
} from "../supabase/functions/_shared_v2/conversation";
import { getOnboardingDeviceCheck } from "../lib/devicecheck";
import { ConversationApiError, type BackendErrorCode } from "../lib/wingr-api";
import type { UnusableScreenshotReason } from "../supabase/functions/_shared_v2/conversation";
import {
  buildConversationFailureProperties,
  captureSafely,
} from "../lib/conversation-diagnostics";
import type { ReplyTone, SuggestedReply, VibeCheck } from "../types/wingr";

export type ConversationFlowError = {
  id: number;
  kind: "permission" | "analysis" | "replies";
  message: string;
  code?: BackendErrorCode;
  errorCode?: BackendErrorCode;
  failureReason?: UnusableScreenshotReason;
  httpStatus?: number;
  retryAt?: string;
};
export type AnalysisStatus = "idle" | "analyzing" | "ready" | "error";
export type RepliesStatus = "idle" | "generating" | "ready" | "error";

export type ConversationFlowName = "onboarding" | "pro";

export function useConversationFlow(flow: ConversationFlowName = "pro") {
  const [selectedScreenshotUri, setSelectedScreenshotUri] = useState<
    string | null
  >(null);
  const [extraContext, setExtraContext] = useState("");
  const [selectedTone, setSelectedTone] = useState<ReplyTone>("playful");
  const [generatedReplies, setGeneratedReplies] = useState<SuggestedReply[]>(
    [],
  );
  const [lastGeneratedReplyId, setLastGeneratedReplyId] = useState<
    string | null
  >(null);
  const [vibeCheck, setVibeCheck] = useState<VibeCheck | null>(null);
  const [analysisStatus, setAnalysisStatus] = useState<AnalysisStatus>("idle");
  const [repliesStatus, setRepliesStatus] = useState<RepliesStatus>("idle");
  const [error, setError] = useState<ConversationFlowError | null>(null);
  const toneRef = useRef<ReplyTone>("playful");
  const contextRef = useRef("");
  const requestIdRef = useRef(0);
  const errorIdRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);
  const screenshotRef = useRef<string | null>(null);

  useEffect(
    () => () => {
      controllerRef.current?.abort();
      requestIdRef.current += 1;
    },
    [],
  );

  const cancelRequest = () => {
    requestIdRef.current += 1;
    controllerRef.current?.abort();
    controllerRef.current = null;
  };
  const capture = (
    event: string,
    properties?: Parameters<typeof posthog.capture>[1],
  ) => {
    captureSafely(
      (name, values) => posthog.capture(name, values),
      event,
      properties,
    );
  };
  const resetGeneratedState = ({ preserveTone = false } = {}) => {
    cancelRequest();
    setVibeCheck(null);
    setGeneratedReplies([]);
    setLastGeneratedReplyId(null);
    if (!preserveTone) {
      toneRef.current = "playful";
      setSelectedTone("playful");
    }
    setAnalysisStatus("idle");
    setRepliesStatus("idle");
    setError(null);
  };
  const reset = () => {
    screenshotRef.current = null;
    setSelectedScreenshotUri(null);
    contextRef.current = "";
    setExtraContext("");
    resetGeneratedState();
  };
  const pickScreenshot = async ({ preserveTone = false } = {}) => {
    setError(null);
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        capture("photo_permission_denied", {
          can_ask_again: permission.canAskAgain,
          flow,
        });
        throw new Error("Photo access is needed to choose a chat screenshot.");
      }
      capture("image_picker_opened", { flow });
      const result = await ImagePicker.launchImageLibraryAsync({
        allowsEditing: false,
        mediaTypes: ["images"],
        quality: 1,
      });
      const uri = result.canceled ? null : result.assets[0]?.uri;
      if (!uri) {
        capture("image_picker_cancelled", { flow });
        return null;
      }
      screenshotRef.current = uri;
      setSelectedScreenshotUri(uri);
      contextRef.current = "";
      setExtraContext("");
      resetGeneratedState({ preserveTone });
      capture("screenshot_selected", { flow });
      return uri;
    } catch (failure) {
      setError({
        id: ++errorIdRef.current,
        kind: "permission",
        message:
          failure instanceof Error
            ? failure.message
            : "WiNGR could not open your photo library.",
      });
      return null;
    }
  };

  // Initial analysis and explicit refresh share one image-based generation path.
  const runAnalysis = async (
    uri: string | null,
    context: string,
    append: boolean,
    isOnboardingGeneration = false,
  ) => {
    if (!uri) {
      const error: ConversationFlowError = {
        id: ++errorIdRef.current,
        kind: "analysis",
        message: "Choose a screenshot first.",
      };
      setError(error);
      setAnalysisStatus("error");
      return { status: "error" as const, error };
    }
    // Ignore double taps; replacing a screenshot/reset still cancels this request.
    if (controllerRef.current) return "cancelled" as const;
    const tone = toneRef.current;
    const previousWingrSuggestions = append
      ? selectPreviousWingrSuggestions(generatedReplies)
      : undefined;
    const id = ++requestIdRef.current;
    const controller = new AbortController();
    controllerRef.current = controller;
    setError(null);
    setLastGeneratedReplyId(null);
    contextRef.current = context;
    setExtraContext(context);
    setRepliesStatus("generating");
    if (!append) {
      setAnalysisStatus("analyzing");
      setGeneratedReplies([]);
      setVibeCheck(null);
    }
    const startedAt = Date.now();
    capture(
      append ? "reply_generation_started" : "screenshot_analysis_started",
      { flow, output_contract: AI_OUTPUT_CONTRACT },
    );
    try {
      const onboardingDeviceCheck = isOnboardingGeneration
        ? await getOnboardingDeviceCheck()
        : undefined;
      const result = await requestAnalysis({
        screenshotUri: uri,
        selectedTone: tone,
        extraContext: context,
        isOnboardingGeneration,
        onboardingDeviceCheck,
        previousWingrSuggestions,
        requestId: id,
        signal: controller.signal,
      });
      if (id !== requestIdRef.current) return "cancelled" as const;
      setVibeCheck(result.vibeCheck);
      setGeneratedReplies((current) =>
        append ? [...current, ...result.replies] : result.replies,
      );
      setLastGeneratedReplyId(result.replies[0].id);
      setAnalysisStatus("ready");
      setRepliesStatus("ready");
      capture(append ? "reply_generated" : "screenshot_analysis_completed", {
        tone,
        duration_ms: Date.now() - startedAt,
        flow,
        output_contract: AI_OUTPUT_CONTRACT,
      });
      return "ready" as const;
    } catch (failure) {
      if (id !== requestIdRef.current) return "cancelled" as const;
      if (typeof __DEV__ !== "undefined" && __DEV__) {
        console.info("[Wingr flow] screenshot analysis failed", {
          errorName: failure instanceof Error ? failure.name : "unknown",
          isOnboardingGeneration,
          requestId: id,
        });
      }
      if (!append) setAnalysisStatus("error");
      setRepliesStatus(append ? "error" : "idle");
      const apiError =
        failure instanceof ConversationApiError ? failure : undefined;
      const errorCode =
        apiError?.errorCode ??
        (failure instanceof ConversationError ? failure.kind : undefined);
      const error: ConversationFlowError = {
        id: ++errorIdRef.current,
        kind: append ? "replies" : "analysis",
        code: errorCode,
        errorCode,
        failureReason: apiError?.failureReason,
        httpStatus: apiError?.httpStatus,
        retryAt:
          failure instanceof ConversationError ? failure.retryAt : undefined,
        message:
          failure instanceof ConversationError
            ? failure.message
            : append
              ? "WiNGR could not create another reply. Please try again."
              : "WiNGR could not analyze that screenshot. Please try again.",
      };
      setError(error);
      capture(
        append ? "reply_generation_failed" : "screenshot_analysis_failed",
        buildConversationFailureProperties({
          durationMs: Date.now() - startedAt,
          error,
          flow,
          outputContract: AI_OUTPUT_CONTRACT,
        }),
      );
      return { status: "error" as const, error };
    } finally {
      if (id === requestIdRef.current) controllerRef.current = null;
    }
  };
  const analyzeScreenshot = (
    uri = screenshotRef.current,
    context = contextRef.current,
  ) => runAnalysis(uri, context.trim(), false);
  const analyzeOnboardingScreenshot = (
    uri = screenshotRef.current,
    context = contextRef.current,
  ) => runAnalysis(uri, context.trim(), false, true);
  const refreshReplies = async () =>
    (await runAnalysis(
      screenshotRef.current,
      contextRef.current.trim(),
      true,
    )) === "ready";
  const changeTone = async (tone: ReplyTone) => {
    capture("reply_tone_changed", {
      flow,
      tone,
      previous_tone: toneRef.current,
    });
    toneRef.current = tone;
    setSelectedTone(tone);
    return true;
  };

  return {
    analysisStatus,
    analyzeOnboardingScreenshot,
    analyzeScreenshot,
    changeTone,
    clearError: () => setError(null),
    error,
    extraContext,
    generatedReplies,
    lastGeneratedReplyId,
    pickScreenshot,
    refreshReplies,
    repliesStatus,
    reset,
    selectedScreenshotUri,
    selectedTone,
    setError,
    vibeCheck,
  };
}
export type ConversationFlow = ReturnType<typeof useConversationFlow>;
