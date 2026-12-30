import type { ReactNode } from "react";

import { CancelReasonPreview } from "./CancelReasonPreview";
import { ChoosePreview } from "./ChoosePreview";
import { ChosenPreview } from "./ChosenPreview";
import { ErrorDialogPreview } from "./ErrorDialogPreview";
import { FoundationsPreview } from "./FoundationsPreview";
import { HomePreview } from "./HomePreview";
import { LoadingPreview } from "./LoadingPreview";
import { MoreSheetPreview } from "./MoreSheetPreview";
import {
  OpenersScreenPreview,
  StartChoosePreview,
  StartChosenPreview,
  StartLoadingPreview,
  TheAnglePreview,
} from "./StartConversationPreview";
import { SplashPreview } from "./SplashPreview";
import { ToneSheetPreview } from "./ToneSheetPreview";
import { PreviewModalPreview } from "./PreviewModalPreview";
import {
  RepliesScreenPreview,
  ReplyCardsPreview,
  VibeCheckPreview,
} from "./RepliesPreview";

export type PreviewEntry = {
  id: string;
  title: string;
  render: () => ReactNode;
};

// Each redesigned screen adds its entry here, rendering the production
// component with mock data. Nothing in this folder is bundled in production
// builds (see the guarded require in App.tsx).
export const PREVIEWS: PreviewEntry[] = [
  {
    id: "foundations",
    title: "Foundations (fonts, colors, assets)",
    render: () => <FoundationsPreview />,
  },
  {
    id: "splash",
    title: "Launch splash · to Home",
    render: () => <SplashPreview destination="home" />,
  },
  {
    id: "splash-slow",
    title: "Launch splash · slow launch (4 s)",
    render: () => <SplashPreview destination="home" loadingMs={4000} />,
  },
  {
    id: "splash-timeout",
    title: "Launch splash · never ready (fades after 8 s)",
    render: () => <SplashPreview destination="home" loadingMs={60000} />,
  },
  {
    id: "splash-other",
    title: "Launch splash · to onboarding or paywall",
    render: () => <SplashPreview destination="other" />,
  },
  {
    id: "splash-reduce-motion",
    title: "Launch splash · Reduce Motion",
    render: () => <SplashPreview destination="home" reduceMotion />,
  },
  {
    id: "home",
    title: "Home · both cards",
    render: () => <HomePreview showStartConversation />,
  },
  {
    id: "home-production",
    title: "Home · production (Get Replies only)",
    render: () => <HomePreview showStartConversation={false} />,
  },
  {
    id: "home-reveal",
    title: "Home · entry animation",
    render: () => <HomePreview animated showStartConversation />,
  },
  {
    id: "choose",
    title: "Choose Screenshot",
    render: () => <ChoosePreview />,
  },
  {
    id: "chosen",
    title: "Screenshot Chosen · portrait",
    render: () => <ChosenPreview sample="portrait" />,
  },
  {
    id: "chosen-wide",
    title: "Screenshot Chosen · landscape",
    render: () => <ChosenPreview sample="wide" />,
  },
  {
    id: "chosen-tall",
    title: "Screenshot Chosen · very tall",
    render: () => <ChosenPreview sample="tall" />,
  },
  {
    id: "chosen-none",
    title: "Screenshot Chosen · none selected",
    render: () => <ChosenPreview sample={null} />,
  },
  {
    id: "chosen-error",
    title: "Screenshot Chosen · error message",
    render: () => (
      <ChosenPreview
        errorMessage="WiNGR could not analyze that screenshot. Try again."
        sample="portrait"
      />
    ),
  },
  {
    id: "chosen-reveal",
    title: "Screenshot Chosen · entry animation",
    render: () => <ChosenPreview animated sample="portrait" />,
  },
  {
    id: "preview-modal",
    title: "Screenshot Preview · portrait",
    render: () => <PreviewModalPreview sample="portrait" />,
  },
  {
    id: "preview-modal-wide",
    title: "Screenshot Preview · landscape",
    render: () => <PreviewModalPreview sample="wide" />,
  },
  {
    id: "error-unreadable",
    title: "Error dialog · can't read screenshot",
    render: () => <ErrorDialogPreview reason="unreadable_image" />,
  },
  {
    id: "error-no-conversation",
    title: "Error dialog · no readable conversation",
    render: () => <ErrorDialogPreview reason="no_conversation" />,
  },
  {
    id: "error-context",
    title: "Error dialog · need more context",
    render: () => <ErrorDialogPreview reason="ownership_unclear" />,
  },
  {
    id: "error-unknown",
    title: "Error dialog · couldn't analyze",
    render: () => <ErrorDialogPreview reason="unknown" />,
  },
  {
    id: "error-tips",
    title: "Error dialog · screenshot tips",
    render: () => <ErrorDialogPreview initialPage="tips" reason="unknown" />,
  },
  {
    id: "error-onboarding",
    title: "Error dialog · onboarding (Choose New Screenshot)",
    render: () => <ErrorDialogPreview onboarding reason="unreadable_image" />,
  },
  {
    id: "start-choose",
    title: "Start Conversation · choose screenshot",
    render: () => <StartChoosePreview />,
  },
  {
    id: "start-chosen",
    title: "Start Conversation · screenshot chosen",
    render: () => <StartChosenPreview />,
  },
  {
    id: "start-chosen-error",
    title: "Start Conversation · unreadable image",
    render: () => (
      <StartChosenPreview errorMessage="WiNGR couldn’t read that image. Try another one." />
    ),
  },
  {
    id: "start-loading",
    title: "Start Conversation · loading",
    render: () => <StartLoadingPreview />,
  },
  {
    id: "angle-collapsed",
    title: "The Angle · collapsed",
    render: () => <TheAnglePreview expanded={false} />,
  },
  {
    id: "angle-expanded",
    title: "The Angle · expanded, many topics",
    render: () => <TheAnglePreview expanded manyTopics />,
  },
  {
    id: "openers",
    title: "Start Conversation · openers",
    render: () => <OpenersScreenPreview />,
  },
  {
    id: "openers-generating",
    title: "Start Conversation · getting an opener",
    render: () => <OpenersScreenPreview generating />,
  },
  {
    id: "openers-error",
    title: "Start Conversation · opener error",
    render: () => <OpenersScreenPreview error />,
  },
  {
    id: "more-sheet",
    title: "More sheet (paywall, with Restore Purchases)",
    render: () => <MoreSheetPreview />,
  },
  {
    id: "cancel-reason",
    title: "Paywall · question after a cancelled purchase",
    render: () => <CancelReasonPreview />,
  },
  {
    id: "tone-sheet",
    title: "Choose Tone sheet (pick a tone to see it turn blue)",
    render: () => <ToneSheetPreview />,
  },
  {
    id: "loading",
    title: "Loading screen (chat with typewriter)",
    render: () => <LoadingPreview />,
  },
  {
    id: "vibe-collapsed",
    title: "Vibe Check · collapsed",
    render: () => <VibeCheckPreview expanded={false} />,
  },
  {
    id: "vibe-expanded",
    title: "Vibe Check · expanded",
    render: () => <VibeCheckPreview expanded />,
  },
  {
    id: "vibe-expanded-long",
    title: "Vibe Check · expanded, long text (glow grows)",
    render: () => <VibeCheckPreview expanded longText />,
  },
  {
    id: "reply-cards",
    title: "Vibe Check + reply cards",
    render: () => <ReplyCardsPreview />,
  },
  {
    id: "reply-cards-generating",
    title: "Reply cards · generating (typing bubble)",
    render: () => <ReplyCardsPreview generating />,
  },
  {
    id: "reply-cards-onboarding",
    title: "Reply cards · onboarding style (1 reply)",
    render: () => <ReplyCardsPreview maxReplies={1} />,
  },
  {
    id: "replies-screen",
    title: "Get Replies · full screen",
    render: () => <RepliesScreenPreview />,
  },
  {
    id: "replies-screen-generating",
    title: "Get Replies · generating a new reply",
    render: () => <RepliesScreenPreview generating />,
  },
  {
    id: "replies-screen-error",
    title: "Get Replies · error card",
    render: () => <RepliesScreenPreview error />,
  },
  {
    id: "replies-screen-no-screenshot",
    title: "Get Replies · no screenshot",
    render: () => <RepliesScreenPreview noScreenshot />,
  },
];
