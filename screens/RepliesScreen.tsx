import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  Image,
  type ImageSourcePropType,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";

import { FittedScreenshot } from "../components/FittedScreenshot";
import { FloatingBar, useFloatingBarBottom } from "../components/FloatingBar";
import { HeaderBackButton } from "../components/HeaderBackButton";
import { ScreenHeader, ScreenHeaderTitle } from "../components/ScreenHeader";
import {
  ScreenshotPreviewModal,
  type WindowRect,
} from "../components/ScreenshotPreviewModal";
import {
  InlineErrorCard,
  RepliesContent,
  ReplyActionBar,
  VibeCheckCard,
} from "../components/conversation/ConversationContent";
import { InsightScrollContext } from "../components/conversation/InsightScroll";
import type { ConversationFlowError } from "../hooks/useConversationFlow";
import type { OpenerFlowError } from "../hooks/useOpenerFlow";
import { STAGE_BACKDROP_IMAGE } from "../lib/choose-hero";
import { getReplyErrorPresentation } from "../lib/reply-limit";
import { colors, layout, radii, spacing } from "../theme";
import type { ReplyTone, SuggestedReply, VibeCheck } from "../types/wingr";

// Figma: the stage is 328 x 208 with the screenshot (83.6 x 182) 11 px from its
// top. It fills the width between the page gutters, so the height follows.
const STAGE_ASPECT_RATIO = 328 / 208;
const STAGE_PADDING = { bottom: 15, horizontal: 16, top: 11 } as const;

const REPLIES_SCREEN = {
  actionBarFallbackHeight: 56,
  actionBarScrollGap: 24,
  revealGap: 16,
  // Space kept above the insight card when the screen scrolls to it, and the
  // pause before it does so the screen has settled first.
  insightScrollGap: 12,
  insightScrollDelayMs: 450,
  // After the card's 220 ms open animation.
  insightOpenScrollDelayMs: 240,
};

// The result of a flow: the screenshot, an insight card, the cards and the
// sticky action bar. Get Replies passes a Vibe Check; Start Conversation passes
// The Angle (`insight`), its title and its own labels.
export function RepliesScreen({
  actionLabel,
  analyticsFlow,
  copyEvent,
  insight,
  isGeneratingReplies,
  scrollToInsight = false,
  lastGeneratedReplyId,
  onBack,
  onDismissReplyError,
  onRefreshReplies,
  onToneChange,
  replies,
  replyError,
  selectedScreenshotUri,
  selectedTone,
  stageBackdrop = STAGE_BACKDROP_IMAGE,
  title = "Replies",
  vibeCheck,
}: {
  actionLabel?: string;
  analyticsFlow?: "pro" | "openers";
  copyEvent?: string;
  // Replaces the Vibe Check card.
  insight?: ReactNode;
  isGeneratingReplies: boolean;
  // Glides down to the insight card once, after the screen appears, and again
  // each time it is reopened, so it is the first thing in view (The Angle,
  // Vibe Check).
  scrollToInsight?: boolean;
  lastGeneratedReplyId: string | null;
  onBack: () => void;
  onDismissReplyError: () => void;
  onRefreshReplies: () => Promise<boolean>;
  onToneChange: (tone: ReplyTone) => Promise<boolean>;
  replies: SuggestedReply[];
  replyError: ConversationFlowError | OpenerFlowError | null;
  selectedScreenshotUri: string | null;
  selectedTone: ReplyTone;
  stageBackdrop?: ImageSourcePropType;
  title?: string;
  vibeCheck?: VibeCheck;
}) {
  const errorPresentation = replyError
    ? getReplyErrorPresentation(replyError)
    : null;
  // Space between the bottom of the screen and the action bar.
  const actionBarBottom = useFloatingBarBottom().screen;
  const scrollViewRef = useRef<ScrollView>(null);
  const scrollOffsetRef = useRef(0);
  const scrollViewportHeightRef = useRef(0);
  const scrollContentHeightRef = useRef(0);
  const actionBarHeightRef = useRef(REPLIES_SCREEN.actionBarFallbackHeight);
  const repliesConversationOffsetYRef = useRef<number | null>(null);
  const repliesContentOffsetYRef = useRef<number | null>(null);
  const pendingReplyLayoutRef = useRef<{
    height: number;
    y: number;
  } | null>(null);
  const [actionBarHeight, setActionBarHeight] = useState(
    REPLIES_SCREEN.actionBarFallbackHeight,
  );
  const [isPreviewVisible, setIsPreviewVisible] = useState(false);
  // The preview shows the screenshot itself while it is open, so this copy is
  // hidden for that time.
  const [isScreenshotHidden, setIsScreenshotHidden] = useState(false);
  const [previewSource, setPreviewSource] = useState<WindowRect | null>(null);
  const screenshotFrameRef = useRef<View>(null);
  const insightOffsetYRef = useRef<number | null>(null);
  const insightScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const hasScrolledToInsightRef = useRef(false);

  useEffect(
    () => () => {
      if (insightScrollTimerRef.current)
        clearTimeout(insightScrollTimerRef.current);
    },
    [],
  );

  const getMaxScrollOffset = () =>
    Math.max(
      0,
      scrollContentHeightRef.current - scrollViewportHeightRef.current,
    );

  // A smooth native scroll that puts the insight card at the top, after
  // `delayMs`. A newer request replaces a pending one.
  const glideToInsight = (delayMs: number) => {
    if (insightScrollTimerRef.current)
      clearTimeout(insightScrollTimerRef.current);
    insightScrollTimerRef.current = setTimeout(() => {
      insightScrollTimerRef.current = null;
      const conversationY = repliesConversationOffsetYRef.current;
      const insightY = insightOffsetYRef.current;
      if (conversationY === null || insightY === null) return;
      // Capped at how far the screen can scroll: with the card closed and
      // few replies, the card may not be able to reach the top. Recording an
      // offset the scroll never reaches made later reply reveals think the
      // new reply was already in view.
      const y = Math.min(
        getMaxScrollOffset(),
        Math.max(0, conversationY + insightY - REPLIES_SCREEN.insightScrollGap),
      );
      scrollOffsetRef.current = y;
      scrollViewRef.current?.scrollTo({ animated: true, y });
    }, delayMs);
  };

  // The first glide, once both offsets are known, after the screen has settled.
  const scheduleScrollToInsight = () => {
    if (!scrollToInsight || hasScrolledToInsightRef.current) return;
    if (
      repliesConversationOffsetYRef.current === null ||
      insightOffsetYRef.current === null
    )
      return;
    hasScrolledToInsightRef.current = true;
    glideToInsight(REPLIES_SCREEN.insightScrollDelayMs);
  };

  // Every later opening of the card glides it to the top again, once the card
  // has finished growing.
  const scrollInsightOnOpen = () =>
    glideToInsight(REPLIES_SCREEN.insightOpenScrollDelayMs);

  // Scrolls a newly generated reply into view above the action bar.
  const revealPendingReply = () => {
    const layout = pendingReplyLayoutRef.current;
    const repliesConversationOffsetY = repliesConversationOffsetYRef.current;
    const repliesContentOffsetY = repliesContentOffsetYRef.current;
    const visibleViewportHeight =
      scrollViewportHeightRef.current -
      actionBarHeightRef.current -
      actionBarBottom;

    if (
      !layout ||
      repliesConversationOffsetY === null ||
      repliesContentOffsetY === null ||
      visibleViewportHeight <= 0
    ) {
      return;
    }

    const requiredOffset = Math.max(
      0,
      repliesConversationOffsetY +
        repliesContentOffsetY +
        layout.y +
        layout.height +
        REPLIES_SCREEN.revealGap -
        visibleViewportHeight,
    );

    pendingReplyLayoutRef.current = null;

    if (requiredOffset <= scrollOffsetRef.current + 2) {
      return;
    }

    scrollOffsetRef.current = requiredOffset;
    scrollViewRef.current?.scrollTo({ animated: true, y: requiredOffset });
  };

  const requestReplyReveal = (layout: { height: number; y: number }) => {
    pendingReplyLayoutRef.current = layout;
    requestAnimationFrame(revealPendingReply);
  };

  const handleActionBarLayout = (height: number) => {
    const nextHeight = Math.ceil(height);

    if (Math.abs(actionBarHeightRef.current - nextHeight) < 1) {
      return;
    }

    actionBarHeightRef.current = nextHeight;
    setActionBarHeight(nextHeight);
    requestAnimationFrame(revealPendingReply);
  };

  // Remember where the screenshot is on screen so the preview can grow out of
  // that spot.
  const openPreview = () => {
    const open = (rect: WindowRect | null) => {
      setPreviewSource(rect);
      setIsPreviewVisible(true);
    };
    const frame = screenshotFrameRef.current;
    if (!frame) {
      open(null);
      return;
    }
    frame.measureInWindow((x, y, width, height) => {
      open(width > 0 && height > 0 ? { height, width, x, y } : null);
    });
  };

  return (
    // The action bar sits beside the clipped screen, so the part of it that
    // reaches into the home-indicator area is not cut off.
    <View style={styles.root}>
      <View style={styles.screen}>
        <ScreenHeader
          center={<ScreenHeaderTitle>{title}</ScreenHeaderTitle>}
          left={<HeaderBackButton onPress={onBack} />}
        />

        <ScrollView
          bounces={false}
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingBottom:
                actionBarHeight +
                actionBarBottom +
                REPLIES_SCREEN.actionBarScrollGap,
            },
          ]}
          onLayout={(event) => {
            scrollViewportHeightRef.current = event.nativeEvent.layout.height;
            revealPendingReply();
          }}
          onContentSizeChange={(_width, height) => {
            scrollContentHeightRef.current = height;
          }}
          onScroll={(event) => {
            scrollOffsetRef.current = event.nativeEvent.contentOffset.y;
          }}
          ref={scrollViewRef}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
        >
          <View
            onLayout={(event) => {
              repliesConversationOffsetYRef.current = event.nativeEvent.layout.y;
              revealPendingReply();
              scheduleScrollToInsight();
            }}
            style={styles.conversation}
          >
            {selectedScreenshotUri ? (
              <View style={styles.stage}>
                <Image
                  accessibilityIgnoresInvertColors
                  resizeMode="cover"
                  source={stageBackdrop}
                  style={styles.stageBackdrop}
                />
                <View style={styles.stageScreenshot}>
                  <FittedScreenshot
                    frameRef={screenshotFrameRef}
                    hidden={isScreenshotHidden}
                    shadow
                    uri={selectedScreenshotUri}
                  />
                  <Pressable
                    accessibilityLabel="Preview screenshot"
                    accessibilityRole="button"
                    onPress={openPreview}
                    style={StyleSheet.absoluteFill}
                  />
                </View>
              </View>
            ) : null}
            {insight || vibeCheck ? (
              <View
                onLayout={(event) => {
                  insightOffsetYRef.current = event.nativeEvent.layout.y;
                  scheduleScrollToInsight();
                }}
              >
                <InsightScrollContext.Provider
                  value={scrollToInsight ? scrollInsightOnOpen : null}
                >
                  {insight ??
                    (vibeCheck ? (
                      // Closed at first, like Start Conversation's The Angle,
                      // so the replies are what the user notices first.
                      <VibeCheckCard
                        presentation="inlineExpandable"
                        vibeCheck={vibeCheck}
                      />
                    ) : null)}
                </InsightScrollContext.Provider>
              </View>
            ) : null}
            <RepliesContent
              analyticsFlow={analyticsFlow}
              copyEvent={copyEvent}
              isGenerating={isGeneratingReplies}
              lastGeneratedReplyId={lastGeneratedReplyId}
              onContentLayout={(layout) => {
                repliesContentOffsetYRef.current = layout.y;
                revealPendingReply();
              }}
              onRefreshReplies={onRefreshReplies}
              onReplyLayout={requestReplyReveal}
              onToneChange={onToneChange}
              presentation="mainFeed"
              replies={replies}
              selectedTone={selectedTone}
              showControls={false}
              showTypingIndicator
            />
            {errorPresentation ? (
              <InlineErrorCard
                message={errorPresentation.message}
                onPrimaryAction={
                  errorPresentation.dismiss
                    ? onDismissReplyError
                    : () => {
                        void onRefreshReplies();
                      }
                }
                primaryLabel={errorPresentation.primaryLabel}
                title={errorPresentation.title}
              />
            ) : null}
          </View>
        </ScrollView>
      </View>

      <FloatingBar
        onLayout={(event) => {
          handleActionBarLayout(event.nativeEvent.layout.height);
        }}
        padding={spacing.sm}
        style={[styles.actionBarPosition, { bottom: actionBarBottom }]}
      >
        <ReplyActionBar
          isGenerating={isGeneratingReplies}
          onRefreshReplies={onRefreshReplies}
          onToneChange={onToneChange}
          selectedTone={selectedTone}
          stickyLabel={actionLabel}
        />
      </FloatingBar>

      <ScreenshotPreviewModal
        onClose={() => setIsPreviewVisible(false)}
        onClosed={() => setIsScreenshotHidden(false)}
        onOpening={() => setIsScreenshotHidden(true)}
        sourceRect={previewSource}
        uri={selectedScreenshotUri}
        visible={isPreviewVisible}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  actionBarPosition: {
    alignSelf: "center",
    position: "absolute",
  },
  conversation: { gap: spacing.lg, width: "100%" },
  root: { flex: 1 },
  scrollContent: { paddingHorizontal: layout.pageGutter },
  screen: {
    backgroundColor: colors.background,
    flex: 1,
    overflow: "hidden",
    position: "relative",
  },
  stage: {
    aspectRatio: STAGE_ASPECT_RATIO,
    borderRadius: radii.lg,
    overflow: "hidden",
    width: "100%",
  },
  stageBackdrop: {
    height: "100%",
    left: 0,
    position: "absolute",
    top: 0,
    width: "100%",
  },
  stageScreenshot: {
    ...StyleSheet.absoluteFill,
    paddingBottom: STAGE_PADDING.bottom,
    paddingHorizontal: STAGE_PADDING.horizontal,
    paddingTop: STAGE_PADDING.top,
  },
});
