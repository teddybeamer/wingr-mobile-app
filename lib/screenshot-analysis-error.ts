import type { ConversationFlowError } from "../hooks/useConversationFlow";
import type { UnusableScreenshotReason } from "../supabase/functions/_shared_v2/conversation";

export type ScreenshotErrorPresentation = {
  message: string;
  title: string;
};

export function getScreenshotErrorPresentation(
  reason: UnusableScreenshotReason,
): ScreenshotErrorPresentation {
  switch (reason) {
    case "unreadable_image":
      return {
        message:
          "The messages aren’t clear enough to read. Try a sharper screenshot.",
        title: "Can’t read screenshot",
      };
    case "no_conversation":
      return {
        message:
          "We couldn’t find readable chat messages in this image. Try a screenshot showing your conversation.",
        title: "No readable conversation",
      };
    case "ownership_unclear":
    case "no_replyable_message":
      return {
        message:
          "Try a screenshot that shows the latest messages in your conversation.",
        title: "Need a bit more context",
      };
    case "unknown":
      return {
        message: "We couldn’t read that conversation. Try another screenshot.",
        title: "Couldn’t analyze screenshot",
      };
  }
}

export function getSemanticScreenshotError(
  error: ConversationFlowError | null | undefined,
) {
  if (error?.errorCode !== "unusable_screenshot") return null;
  return {
    id: error.id,
    presentation: getScreenshotErrorPresentation(
      error.failureReason ?? "unknown",
    ),
  };
}

// Get Replies found nothing to reply to: no conversation at all (a profile, a
// story, a meme, a photo) or no message to answer (a new match without
// messages, and profiles the model files under this reason). WiNGR writes an
// opener for the same image instead of an error. An unreadable image or unclear
// ownership is about a real chat, so the user gets the error and can try a
// better screenshot.
export function shouldOfferOpenerInstead(
  error: Pick<ConversationFlowError, "errorCode" | "failureReason"> | null | undefined,
) {
  return (
    error?.errorCode === "unusable_screenshot" &&
    (error.failureReason === "no_conversation" ||
      error.failureReason === "no_replyable_message")
  );
}

export function createDeferredScreenshotPicker(
  chooseScreenshot: () => void | Promise<void>,
) {
  let pending = false;
  return {
    cancel() {
      pending = false;
    },
    request() {
      pending = true;
    },
    async sheetClosed() {
      if (!pending) return;
      pending = false;
      await chooseScreenshot();
    },
  };
}

export async function chooseSemanticReplacement({
  onSelected,
  pickScreenshot,
}: {
  onSelected: (uri: string) => void | Promise<void>;
  pickScreenshot: (options: { preserveTone: true }) => Promise<string | null>;
}) {
  const uri = await pickScreenshot({ preserveTone: true });
  if (!uri) return false;
  await onSelected(uri);
  return true;
}
