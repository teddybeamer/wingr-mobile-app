import {
  InlineErrorCard,
  RepliesContent,
  VibeCheckCard,
} from "../../components/conversation/ConversationContent";
import { ReplyLoadingScreen } from "../../components/conversation/ReplyLoadingScreen";
import type { OnboardingScreenProps } from "../types/onboarding";
import { OnboardingScreenScaffold } from "./OnboardingScreenScaffold";

const MAX_SCREENSHOT_ANALYSIS_FAILURES = 3;

export function VibecheckScreen(props: OnboardingScreenProps) {
  const {
    analysisFailureCount = 0,
    conversation,
    onDevicePreviewUsed,
    onReplacementScreenshotSelected,
    onRetryScreenshotAnalysis,
  } = props;
  const canSkipResults =
    analysisFailureCount >= MAX_SCREENSHOT_ANALYSIS_FAILURES;
  const devicePreviewUsed =
    conversation.error?.code === "onboarding_device_reply_used";

  const chooseAnotherScreenshot = async () => {
    const screenshotUri = await conversation.pickScreenshot({
      preserveTone: true,
    });

    if (screenshotUri) {
      await onReplacementScreenshotSelected?.(screenshotUri);
    }
  };

  if (conversation.analysisStatus === "analyzing") {
    return <ReplyLoadingScreen />;
  }

  return (
    <OnboardingScreenScaffold {...props} middleContentScrollable>
      {conversation.analysisStatus === "error" &&
      conversation.error &&
      conversation.error.errorCode !== "unusable_screenshot" ? (
        <InlineErrorCard
          message={conversation.error.message}
          onPrimaryAction={() => {
            if (devicePreviewUsed) {
              onDevicePreviewUsed?.();
              return;
            }
            if (canSkipResults) {
              void chooseAnotherScreenshot();
              return;
            }

            void onRetryScreenshotAnalysis?.();
          }}
          onSecondaryAction={
            devicePreviewUsed || canSkipResults
              ? undefined
              : () => {
                  void chooseAnotherScreenshot();
                }
          }
          primaryLabel={
            devicePreviewUsed
              ? "Continue to WiNGR Unlimited"
              : canSkipResults
                ? "Choose another screenshot"
                : "Retry"
          }
          secondaryLabel={
            devicePreviewUsed || canSkipResults
              ? undefined
              : "Choose another screenshot"
          }
        />
      ) : null}

      {conversation.analysisStatus === "ready" && conversation.vibeCheck ? (
        <>
          <VibeCheckCard
            presentation="inlineExpandable"
            vibeCheck={conversation.vibeCheck}
          />
          <RepliesContent
            analyticsFlow="onboarding"
            isGenerating={conversation.repliesStatus === "generating"}
            maxReplies={1}
            onRefreshReplies={conversation.refreshReplies}
            onToneChange={conversation.changeTone}
            presentation="mainFeed"
            replies={conversation.generatedReplies}
            selectedTone={conversation.selectedTone}
            showControls={false}
            showTypingIndicator
          />
        </>
      ) : null}

      {conversation.repliesStatus === "error" &&
      conversation.error &&
      conversation.error.errorCode !== "unusable_screenshot" ? (
        <InlineErrorCard
          message={conversation.error.message}
          onPrimaryAction={() => {
            void conversation.refreshReplies();
          }}
          primaryLabel="Retry"
        />
      ) : null}
    </OnboardingScreenScaffold>
  );
}
