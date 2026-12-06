import {
  AltArrowRight,
  ChatRound,
  Play,
} from "@solar-icons/react-native/Linear";
import { BlurView } from "expo-blur";
import * as Haptics from "expo-haptics";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  Animated,
  Image,
  type ImageSourcePropType,
  type ImageStyle,
  Pressable,
  type LayoutChangeEvent,
  ScrollView,
  StyleSheet,
  Text,
  type TextStyle,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { PreloadImage } from "../components/FadeInImage";
import { RevealText, type RevealTextState } from "../components/RevealText";
import { HomeMoreSheet } from "../components/HomeMoreSheet";
import {
  TAB_BAR_BOTTOM,
  TAB_BAR_SIDE_INSET,
  TabBar,
  type TabBarLook,
  resolveTabBarLook,
  useTabBarOverhang,
} from "../components/TabBar";
import { MoreButton } from "../components/MoreButton";
import { WingrLogoMark } from "../components/WingrLogoMark";
import { CHOOSE_HERO_IMAGE } from "../lib/choose-hero";
import { START_CONVERSATION_ENABLED } from "../lib/feature-flags";
import { nextHomeQuote } from "../lib/home-quotes";
import {
  colors,
  fontFamilies,
  iconSizes,
  layout,
  radii,
  spacing,
  surfaces,
  typography,
} from "../theme";

const START_CONVERSATION_IMAGE = require("../assets/images/redesign/home/start-conversation-card.jpg");
const GET_REPLIES_IMAGE = require("../assets/images/redesign/home/get-replies-card.jpg");

// Cards are squares that fill the width between the page gutters (the same
// edge as the header controls). When two squares do not fit the screen height,
// the cards share it instead and the photo crops.
const SHARED_CARD_MIN_HEIGHT = 220;
// Figma Home (6940:465): 20 px above the header row (80 px from the top of
// the frame, the status bar taking the first 60) and 24 px below it.
const HEADER_TOP_GAP = 20;
const CARDS_TOP_GAP = 24;
const HEADER_ROW_HEIGHT = 39;
// Entrance order: logo, quote bubble, then the cards. The quote text starts
// scrambling in once the bubble has landed, while the cards still settle.
// Delays in ms from the start.
const REVEAL_DELAYS_MS = {
  bubble: 70,
  cardStagger: 70,
  firstCard: 200,
  quote: 340,
  // After the last card.
  tabBar: 70,
};
const REVEAL_SPRING = { friction: 11, tension: 150 } as const;
type RevealIndex = 0 | 1 | 2 | 3 | 4;
const LOGO: RevealIndex = 0;
const BUBBLE: RevealIndex = 1;
const START_CARD: RevealIndex = 2;
const REPLIES_CARD: RevealIndex = 3;
const TAB_BAR: RevealIndex = 4;
// The floating tab bar sits where the Replies action bar does; the cards
// scroll clear of it with this gap.
// How far the card's fade reaches past its bottom and sides.
const GRADIENT_BLEED = 2;
const TAB_BAR_SCROLL_GAP = spacing.xl;
const TAB_BAR_FALLBACK_HEIGHT = 62;

export function HomeScreen({
  animateTabBar = true,
  holdReveal = false,
  onAccountDeleted,
  onGetReplies,
  onStartConversation,
  onRevealStarted,
  revealToken,
  showStartConversation = START_CONVERSATION_ENABLED,
  tabBarLook = "auto",
}: {
  // Whether the tab bar is part of the entrance. Off when the user comes back
  // from a screen that already shows the bar, so it stays put.
  animateTabBar?: boolean;
  // While true (the launch splash still covers the app) the entrance waits.
  holdReveal?: boolean;
  onAccountDeleted: () => Promise<void>;
  onGetReplies: () => void;
  onStartConversation?: () => void;
  onRevealStarted: (revealToken: number) => void;
  revealToken: number | null;
  showStartConversation?: boolean;
  // Dev UI preview only: compare tab bar looks.
  tabBarLook?: TabBarLook;
}) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  // Estimate until the scroll area reports its real size.
  const [viewport, setViewport] = useState({
    height:
      windowHeight -
      insets.top -
      insets.bottom -
      HEADER_TOP_GAP -
      HEADER_ROW_HEIGHT,
    width: windowWidth,
  });
  const [isMoreVisible, setIsMoreVisible] = useState(false);
  // Home mounts each time the user lands on it, so each visit gets a new quote.
  const [quote] = useState(nextHomeQuote);
  const [isInteractive, setIsInteractive] = useState(revealToken === null);
  const reveals = useRef([
    new Animated.Value(1),
    new Animated.Value(1),
    new Animated.Value(1),
    new Animated.Value(1),
    new Animated.Value(1),
  ]).current;
  const [tabBarHeight, setTabBarHeight] = useState(TAB_BAR_FALLBACK_HEIGHT);
  const [quoteState, setQuoteState] = useState<RevealTextState>(
    revealToken === null ? "shown" : "hidden",
  );
  const preparedTokenRef = useRef<number | null>(null);
  const startedTokenRef = useRef<number | null>(null);
  const animationRef = useRef<Animated.CompositeAnimation | null>(null);
  const frameRef = useRef<number | null>(null);
  const imageReadyRef = useRef(false);
  const quoteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Hide the cards before first paint when the entry animation is pending.
  useLayoutEffect(() => {
    if (revealToken === null || preparedTokenRef.current === revealToken) {
      return;
    }
    animationRef.current?.stop();
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    if (quoteTimerRef.current !== null) {
      clearTimeout(quoteTimerRef.current);
      quoteTimerRef.current = null;
    }
    preparedTokenRef.current = revealToken;
    reveals.forEach((value, index) => {
      if (index !== TAB_BAR || animateTabBar) value.setValue(0);
    });
    setIsInteractive(false);
    setQuoteState("hidden");
    // animateTabBar is read when a new token arrives; it is set with it.
  }, [revealToken, reveals]);

  useEffect(
    () => () => {
      animationRef.current?.stop();
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      if (quoteTimerRef.current !== null) clearTimeout(quoteTimerRef.current);
    },
    [],
  );

  const startReveal = () => {
    if (
      revealToken === null ||
      preparedTokenRef.current !== revealToken ||
      startedTokenRef.current === revealToken
    ) {
      return;
    }
    startedTokenRef.current = revealToken;
    onRevealStarted(revealToken);

    const cards = showStartConversation
      ? [START_CARD, REPLIES_CARD]
      : [REPLIES_CARD];
    // The Start card stays put when it is not shown.
    if (!showStartConversation) reveals[START_CARD].setValue(1);
    const steps: { delay: number; index: RevealIndex }[] = [
      { delay: 0, index: LOGO },
      { delay: REVEAL_DELAYS_MS.bubble, index: BUBBLE },
      ...cards.map((index, order) => ({
        delay:
          REVEAL_DELAYS_MS.firstCard + order * REVEAL_DELAYS_MS.cardStagger,
        index,
      })),
    ];
    if (animateTabBar) {
      steps.push({
        delay:
          REVEAL_DELAYS_MS.firstCard +
          (cards.length - 1) * REVEAL_DELAYS_MS.cardStagger +
          REVEAL_DELAYS_MS.tabBar,
        index: TAB_BAR,
      });
    }

    animationRef.current = Animated.parallel(
      steps.map(({ delay, index }) =>
        Animated.sequence([
          Animated.delay(delay),
          Animated.spring(reveals[index], {
            ...REVEAL_SPRING,
            toValue: 1,
            useNativeDriver: true,
          }),
        ]),
      ),
    );
    animationRef.current.start(({ finished }) => {
      if (finished) setIsInteractive(true);
    });
    quoteTimerRef.current = setTimeout(() => {
      quoteTimerRef.current = null;
      setQuoteState("playing");
    }, REVEAL_DELAYS_MS.quote);
  };

  const scheduleReveal = () => {
    if (revealToken === null || holdReveal || frameRef.current !== null) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = null;
      startReveal();
    });
  };

  // The photo is the heaviest asset, so the reveal starts once it has loaded
  // (and once nothing covers the screen any more).
  const handleImageReady = () => {
    imageReadyRef.current = true;
    scheduleReveal();
  };

  // The splash has gone: start the entrance if the photo is already in.
  useEffect(() => {
    if (!holdReveal && imageReadyRef.current) scheduleReveal();
    // scheduleReveal reads the current props; only the hold matters here.
  }, [holdReveal]);

  const handleViewportLayout = ({ nativeEvent }: LayoutChangeEvent) => {
    const { height, width } = nativeEvent.layout;
    setViewport((current) =>
      Math.abs(current.height - height) < 0.5 &&
      Math.abs(current.width - width) < 0.5
        ? current
        : { height, width },
    );
  };

  const cardCount = showStartConversation ? 2 : 1;
  const cardSide = Math.max(0, viewport.width - layout.pageGutter * 2);
  // Room under the last card so it can scroll clear of the tab bar.
  // The full-width bar sits on the physical bottom edge, hanging this far
  // below the screen; the floating pill sits above the safe area.
  const screenBottom = useTabBarOverhang();
  const tabBarOverhang = screenBottom.overhang;
  const fullWidthTabBar = resolveTabBarLook(tabBarLook) === "fullWidth";
  const cardsBottomPadding =
    (fullWidthTabBar
      ? Math.max(0, tabBarHeight - tabBarOverhang)
      : tabBarHeight + TAB_BAR_BOTTOM) + TAB_BAR_SCROLL_GAP;
  const squaresHeight =
    cardCount * cardSide +
    (cardCount - 1) * spacing.xl +
    CARDS_TOP_GAP +
    cardsBottomPadding;
  const shareHeight = squaresHeight > viewport.height;
  // Same width the Choose Screenshot stage gets, for the preloaded hero.
  const heroPreloadWidth = Math.max(0, viewport.width - layout.pageGutter * 2);

  const getRevealStyle = (value: Animated.Value) => ({
    opacity: value.interpolate({
      extrapolate: "clamp",
      inputRange: [0, 1],
      outputRange: [0, 1],
    }),
    transform: [
      {
        translateY: value.interpolate({
          inputRange: [0, 1],
          outputRange: [10, 0],
        }),
      },
      {
        scale: value.interpolate({
          inputRange: [0, 1],
          outputRange: [0.94, 1],
        }),
      },
    ],
  });

  return (
    <View
      onLayout={screenBottom.onLayout}
      ref={screenBottom.ref}
      style={styles.screen}
    >
      {/* Logo, quote bubble and More (Figma 6940:468). */}
      <View style={styles.header}>
        <Animated.View style={getLogoRevealStyle(reveals[LOGO])}>
          <WingrLogoMark size={HEADER_ROW_HEIGHT} />
        </Animated.View>
        <Animated.View
          style={[styles.quoteBubble, getBubbleRevealStyle(reveals[BUBBLE])]}
        >
          <RevealText
            maxFontSizeMultiplier={1.2}
            state={quoteState}
            style={styles.quoteText}
            text={quote}
          />
        </Animated.View>
        <MoreButton
          expanded={isMoreVisible}
          onPress={() => setIsMoreVisible(true)}
          style={styles.moreButton}
        />
      </View>
      <HomeMoreSheet
        onAccountDeleted={onAccountDeleted}
        onClose={() => setIsMoreVisible(false)}
        visible={isMoreVisible}
      />

      <ScrollView
        bounces={false}
        contentContainerStyle={[
          styles.cards,
          { paddingBottom: cardsBottomPadding },
        ]}
        onLayout={handleViewportLayout}
        showsVerticalScrollIndicator={false}
      >
        {showStartConversation ? (
          <HomeCard
            accent={colors.blue400}
            shareHeight={shareHeight}
            disabled={!isInteractive}
            icon={<Play color={colors.blue400} size={iconSizes.lg} />}
            image={START_CONVERSATION_IMAGE}
            imageStyle={styles.startImage}
            onPress={
              onStartConversation
                ? () => {
                    void Haptics.impactAsync(
                      Haptics.ImpactFeedbackStyle.Light,
                    ).catch(() => {});
                    onStartConversation();
                  }
                : undefined
            }
            revealStyle={getRevealStyle(reveals[START_CARD])}
            subtitleAccent="NOT SURE WHAT TO SAY?"
            subtitleRest="FIND AN OPENER THAT FEELS LIKE YOU."
            title="Break the Ice"
          />
        ) : null}
        <HomeCard
          accent={colors.teal500}
          shareHeight={shareHeight}
          disabled={!isInteractive}
          icon={<ChatRound color={colors.teal400} size={iconSizes.lg} />}
          image={GET_REPLIES_IMAGE}
          onImageReady={handleImageReady}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
              () => {},
            );
            onGetReplies();
          }}
          revealStyle={getRevealStyle(reveals[REPLIES_CARD])}
          subtitleAccent="THEY TEXTED BACK."
          subtitleRest="FIND A REPLY THAT FEELS LIKE YOU."
          subtitleStyle={styles.getRepliesSubtitle}
          title="Keep the Vibe Alive"
        />
      </ScrollView>
      <Animated.View
        onLayout={({ nativeEvent }) => {
          const height = Math.round(nativeEvent.layout.height);
          setTabBarHeight((current) => (current === height ? current : height));
        }}
        pointerEvents="box-none"
        style={[
          fullWidthTabBar
            ? [styles.tabBarSlotFullWidth, { bottom: -tabBarOverhang }]
            : styles.tabBarSlot,
          getTabBarRevealStyle(reveals[TAB_BAR]),
        ]}
      >
        <TabBar
          active="home"
          disabled={!isInteractive}
          look={tabBarLook}
          onSelect={(tab) => {
            if (tab === "replies") onGetReplies();
            if (tab === "openers") onStartConversation?.();
          }}
          showOpeners={showStartConversation && Boolean(onStartConversation)}
        />
      </Animated.View>
      <PreloadImage
        height={heroPreloadWidth / layout.stageAspectRatio}
        source={CHOOSE_HERO_IMAGE}
        width={heroPreloadWidth}
      />
    </View>
  );
}

// The tab bar rises into place from just below.
function getTabBarRevealStyle(value: Animated.Value) {
  return {
    opacity: value.interpolate({
      extrapolate: "clamp",
      inputRange: [0, 1],
      outputRange: [0, 1],
    }),
    transform: [
      {
        translateY: value.interpolate({
          inputRange: [0, 1],
          outputRange: [16, 0],
        }),
      },
    ],
  };
}

// The logo pops in from a little smaller.
function getLogoRevealStyle(value: Animated.Value) {
  return {
    opacity: value.interpolate({
      extrapolate: "clamp",
      inputRange: [0, 1],
      outputRange: [0, 1],
    }),
    transform: [
      {
        scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }),
      },
    ],
  };
}

// The bubble grows out of its square top-left corner, next to the logo, like a
// message arriving from it.
function getBubbleRevealStyle(value: Animated.Value) {
  return {
    opacity: value.interpolate({
      extrapolate: "clamp",
      inputRange: [0, 1],
      outputRange: [0, 1],
    }),
    transform: [
      {
        translateX: value.interpolate({
          inputRange: [0, 1],
          outputRange: [-8, 0],
        }),
      },
      {
        scale: value.interpolate({
          inputRange: [0, 1],
          outputRange: [0.92, 1],
        }),
      },
    ],
    transformOrigin: "left top",
  };
}

function HomeCard({
  accent,
  shareHeight,
  disabled,
  icon,
  image,
  imageStyle,
  onImageReady,
  onPress,
  revealStyle,
  subtitleAccent,
  subtitleRest,
  subtitleStyle,
  title,
}: {
  accent: string;
  shareHeight: boolean;
  disabled: boolean;
  icon: ReactNode;
  image: ImageSourcePropType;
  imageStyle?: ImageStyle;
  onImageReady?: () => void;
  onPress?: () => void;
  revealStyle: object;
  subtitleAccent: string;
  subtitleRest: string;
  subtitleStyle?: TextStyle;
  title: string;
}) {
  const [pressed, setPressed] = useState(false);
  // The card's real size, for the fade. A percentage-sized Svg is not redrawn
  // when the card changes height after mounting (it settles once the scroll
  // area and tab bar have been measured), which left the bottom uncovered.
  const [clipSize, setClipSize] = useState<{
    height: number;
    width: number;
  } | null>(null);
  const handleClipLayout = ({ nativeEvent }: LayoutChangeEvent) => {
    const { height, width } = nativeEvent.layout;
    setClipSize((current) =>
      current &&
      Math.abs(current.height - height) < 0.5 &&
      Math.abs(current.width - width) < 0.5
        ? current
        : { height, width },
    );
  };

  // The slot owns the width; the card inside takes its aspect ratio from it.
  // (aspectRatio next to maxWidth on one node derives the height before the
  // clamp, which gave 328 x 358 cards.)
  return (
    <View style={[styles.cardSlot, shareHeight && styles.cardSlotShared]}>
      <Animated.View
        style={[
          styles.cardShadow,
          shareHeight ? StyleSheet.absoluteFill : styles.card,
          revealStyle,
        ]}
      >
        <View
          onLayout={handleClipLayout}
          style={[styles.cardClip, pressed && styles.cardPressed]}
        >
          <Image
            accessibilityIgnoresInvertColors
            onError={onImageReady}
            onLoad={onImageReady}
            resizeMode="cover"
            source={image}
            style={[styles.cardImage, imageStyle]}
          />
          {/* Figma: neutral/950 0% -> 80% from 64 px down (of 328). */}
          {clipSize ? (
            <Svg
              height={clipSize.height + GRADIENT_BLEED}
              pointerEvents="none"
              style={styles.cardFade}
              width={clipSize.width + GRADIENT_BLEED * 2}
            >
              <Defs>
                <LinearGradient id="home-card-fade" x1="0" x2="0" y1="0" y2="1">
                  <Stop
                    offset={64 / 328}
                    stopColor={colors.neutral950}
                    stopOpacity={0}
                  />
                  <Stop
                    offset="1"
                    stopColor={colors.neutral950}
                    stopOpacity={0.8}
                  />
                </LinearGradient>
              </Defs>
              <Rect
                fill="url(#home-card-fade)"
                height={clipSize.height + GRADIENT_BLEED}
                width={clipSize.width + GRADIENT_BLEED * 2}
              />
            </Svg>
          ) : null}

          <View style={styles.cardTop}>
            <View style={styles.iconChip}>
              <BlurView
                intensity={10}
                style={[StyleSheet.absoluteFill, styles.iconChipBlur]}
                tint="dark"
              />
              <View style={styles.iconChipGlyph}>{icon}</View>
            </View>
          </View>

          <View pointerEvents="none" style={styles.titleLayer}>
            <View style={styles.titleRow}>
              {/* Shrinks a little rather than truncating on narrow phones
                  ("Keep the Vibe Alive" is wider than 320 pt allows). */}
              <Text
                adjustsFontSizeToFit
                maxFontSizeMultiplier={1.2}
                minimumFontScale={0.75}
                numberOfLines={1}
                style={styles.title}
              >
                {title}
              </Text>
              <AltArrowRight color={colors.neutral100} size={iconSizes.lg} />
            </View>
          </View>

          <View style={styles.cardBottom}>
            <Text
              maxFontSizeMultiplier={1.2}
              style={[styles.subtitle, subtitleStyle]}
            >
              <Text style={{ color: accent }}>{subtitleAccent}</Text>
              {"\n"}
              {subtitleRest}
            </Text>
          </View>
        </View>
        {/* Touch layer only: the visuals above use plain static styles. */}
        <Pressable
          accessibilityLabel={`${title}. ${subtitleAccent} ${subtitleRest}`}
          accessibilityRole="button"
          accessibilityState={{ disabled }}
          disabled={disabled || !onPress}
          onPress={onPress}
          onPressIn={() => setPressed(true)}
          onPressOut={() => setPressed(false)}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    aspectRatio: 1,
    width: "100%",
  },
  cardBottom: {
    bottom: 0,
    left: 0,
    padding: spacing.xl,
    position: "absolute",
    right: 0,
  },
  // Fills the card explicitly: the card's height comes from aspectRatio/flex,
  // and a flex:1 child would collapse to its in-flow content (the icon chip).
  // Overhangs the card (clipped by its rounded corners) so it still covers the
  // last row of pixels when the card's height is not a whole number of them.
  cardFade: { left: -GRADIENT_BLEED, position: "absolute", top: 0 },
  cardClip: {
    ...StyleSheet.absoluteFill,
    borderRadius: radii.lg,
    overflow: "hidden",
  },
  cardImage: {
    height: "100%",
    left: 0,
    position: "absolute",
    top: 0,
    width: "100%",
  },
  cardPressed: { opacity: 0.92 },
  cardSlot: {
    width: "100%",
  },
  cardSlotShared: {
    flex: 1,
    minHeight: SHARED_CARD_MIN_HEIGHT,
  },
  cardShadow: {
    backgroundColor: colors.neutral800,
    borderRadius: radii.lg,
    elevation: 4,
    shadowColor: "#000000",
    shadowOffset: { height: 4, width: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 2,
  },
  cardTop: { padding: spacing.xl },
  cards: {
    flexGrow: 1,
    gap: spacing.xl,
    paddingTop: CARDS_TOP_GAP,
    paddingHorizontal: layout.pageGutter,
  },
  getRepliesSubtitle: { color: colors.neutral100 },
  // Grows when the quote wraps to two lines on narrow phones.
  header: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: HEADER_TOP_GAP + HEADER_ROW_HEIGHT,
    paddingHorizontal: layout.pageGutter,
    paddingTop: HEADER_TOP_GAP,
  },
  iconChipBlur: { borderRadius: radii.pill },
  // Positioned so the glyph always paints above the absolutely placed blur.
  iconChipGlyph: { position: "relative", zIndex: 1 },
  iconChip: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: surfaces.iconChip,
    borderRadius: radii.pill,
    height: 48,
    justifyContent: "center",
    overflow: "hidden",
    width: 48,
  },
  // The 24 px dots sit on the gutter edge; the 44 px target overhangs it.
  moreButton: {
    marginHorizontal: -10,
    // Centred on the 39 px logo.
    marginTop: (HEADER_ROW_HEIGHT - 44) / 2,
    position: "relative",
    right: 0,
    top: 0,
  },
  quoteBubble: {
    backgroundColor: colors.neutral900,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
    borderTopRightRadius: 10,
    flex: 1,
    justifyContent: "center",
    minHeight: HEADER_ROW_HEIGHT,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  quoteText: {
    color: colors.neutral200,
    fontFamily: fontFamilies.bodySemibold,
    fontSize: 14,
  },
  screen: {
    backgroundColor: colors.background,
    flex: 1,
  },
  // Floating where the Replies action bar sits.
  tabBarSlot: {
    bottom: TAB_BAR_BOTTOM,
    left: TAB_BAR_SIDE_INSET,
    position: "absolute",
    right: TAB_BAR_SIDE_INSET,
  },
  tabBarSlotFullWidth: { left: 0, position: "absolute", right: 0 },
  startImage: { height: "134.81%", top: "-21.1%" },
  subtitle: {
    ...typography.body,
    color: colors.neutral200,
  },
  title: {
    ...typography.h1,
    color: colors.neutral50,
    fontSize: 27,
    flexShrink: 1,
  },
  titleLayer: {
    bottom: 0,
    justifyContent: "center",
    left: 0,
    paddingHorizontal: spacing.xl,
    position: "absolute",
    right: 0,
    top: 0,
  },
  titleRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
});
