import { ArrowRight } from "@solar-icons/react-native/Linear";
import { useEffect, useRef, useState } from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";

import { ActionButton } from "../../components/ActionButton";
import { colors, fontFamilies, iconSizes, spacing } from "../../theme";
import {
  type CardGlow,
  GlassCard,
  ROUND_GLOW,
  SMALL_GLOW,
  WIDE_GLOW,
} from "../welcome/GlassCard";
import { haptics } from "../welcome/haptics";
import { useRise, WelcomeTitle } from "../welcome/parts";
import type { OnboardingScreenProps } from "../types/onboarding";

// Testimonials (Figma "onboarding dec 28", e and b6): "The boys are winning."
// with two photo cards. Comes right after the welcome pager in both flows.

const GF_PHOTO = require("../../assets/images/redesign/welcome/testimonial-gf.jpg");
const DATE_PHOTO = require("../../assets/images/redesign/welcome/testimonial-date.jpg");
const DATE_CROP = { height: 188.71, left: 0.01, top: -64.93, width: 99.91 };

const CARD_WIDTH = 276.467;
const PHOTO_HEIGHT = 182.672;
// Small iPhones (SE, mini) get shorter photos so both cards and Continue fit.
const SMALL_SCREEN_HEIGHT = 700;
const SMALL_PHOTO_HEIGHT = 120;

const CARD_STAGGER_MS = 260;
const CTA_AFTER_MS = 300;

// Real comments from TikTok, quoted as written, with the names as in Figma.
type Testimonial = {
  attribution: string;
  attributionColor: string;
  bubble: string;
  glows: CardGlow[];
  quote: string;
};

const TESTIMONIALS: Testimonial[] = [
  {
    attribution: "Dylan",
    attributionColor: colors.blue300,
    bubble: colors.primaryBlue,
    glows: [
      { ...SMALL_GLOW, at: { left: 239.38, top: 176.22 } },
      { ...SMALL_GLOW, at: { left: 229.38, top: -8.78 } },
      { ...ROUND_GLOW, at: { bottom: -17.97, right: 235.98 } },
    ],
    quote: "Bruh I got a gf because of the lines 😭✌️",
  },
  {
    attribution: "TikTok User",
    attributionColor: colors.indigo300,
    bubble: colors.indigo600,
    glows: [
      { ...WIDE_GLOW, at: { bottom: -21.43, right: 49.69 } },
      { blur: 14.6099, rx: 27.5, ry: 16, at: { left: 229.22, top: -12.45 } },
      { ...ROUND_GLOW, at: { bottom: -12.97, right: 227.14 } },
    ],
    quote: "It landed me a date 😹😹👍",
  },
];

export function TestimonialsScreen(props: OnboardingScreenProps) {
  const instant = useReducedMotion();
  const { height } = useWindowDimensions();
  const photoHeight =
    height < SMALL_SCREEN_HEIGHT ? SMALL_PHOTO_HEIGHT : PHOTO_HEIGHT;
  const [cardsShown, setCardsShown] = useState(
    instant ? TESTIMONIALS.length : 0,
  );
  const [ctaShown, setCtaShown] = useState(instant);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  // Once the title has typed in: the cards one by one, then Continue.
  const showRest = () => {
    if (instant) return;
    TESTIMONIALS.forEach((_, index) => {
      timers.current.push(
        setTimeout(() => setCardsShown(index + 1), index * CARD_STAGGER_MS),
      );
    });
    timers.current.push(
      setTimeout(
        () => setCtaShown(true),
        (TESTIMONIALS.length - 1) * CARD_STAGGER_MS + CTA_AFTER_MS,
      ),
    );
  };

  const ctaStyle = useRise(ctaShown, instant);
  const handleContinue = () => {
    haptics.medium();
    void (props.onPrimaryAction ?? props.onNext)();
  };

  return (
    <View style={styles.page}>
      <WelcomeTitle
        fontSize={28}
        instant={instant}
        lines={[
          { text: "The boys are winning." },
          { gradient: true, text: "You’re up next." },
        ]}
        onDone={showRest}
        play
      />
      <ScrollView
        contentContainerStyle={styles.cardsContent}
        showsVerticalScrollIndicator={false}
        style={styles.cards}
      >
        {TESTIMONIALS.map((testimonial, index) => (
          <TestimonialCard
            instant={instant}
            key={testimonial.attribution}
            photoHeight={photoHeight}
            shown={index < cardsShown}
            testimonial={testimonial}
            variant={index}
          />
        ))}
      </ScrollView>
      <Animated.View
        pointerEvents={ctaShown ? "auto" : "none"}
        style={ctaStyle}
      >
        <ActionButton
          label="Continue"
          onPress={handleContinue}
          size="large"
          trailing={
            <ArrowRight color={colors.neutral100} size={iconSizes.lg} />
          }
          variant="primary"
        />
      </Animated.View>
    </View>
  );
}

function TestimonialCard({
  instant,
  photoHeight,
  shown,
  testimonial,
  variant,
}: {
  instant: boolean;
  photoHeight: number;
  shown: boolean;
  testimonial: Testimonial;
  variant: number;
}) {
  const riseStyle = useRise(shown, instant);
  useEffect(() => {
    if (shown && !instant) haptics.light();
  }, [instant, shown]);

  return (
    <Animated.View
      accessibilityLabel={`“${testimonial.quote}” ${testimonial.attribution}`}
      accessible
      style={[styles.cardRise, riseStyle]}
    >
      <GlassCard glows={testimonial.glows} maxWidth={CARD_WIDTH}>
        <View style={[styles.photoFrame, { height: photoHeight }]}>
          {variant === 0 ? (
            <Image
              accessibilityIgnoresInvertColors
              resizeMode="cover"
              source={GF_PHOTO}
              style={styles.photoFill}
            />
          ) : (
            <Image
              accessibilityIgnoresInvertColors
              resizeMode="stretch"
              source={DATE_PHOTO}
              style={styles.dateCrop}
            />
          )}
        </View>
        <View
          style={[
            styles.quoteBubble,
            {
              backgroundColor: testimonial.bubble,
              borderColor: testimonial.bubble,
            },
          ]}
        >
          <Text maxFontSizeMultiplier={1.2} style={styles.quote}>
            {testimonial.quote}
          </Text>
          <Text
            maxFontSizeMultiplier={1.2}
            style={[
              styles.attribution,
              { color: testimonial.attributionColor },
            ]}
          >
            {testimonial.attribution}
          </Text>
        </View>
      </GlassCard>
    </Animated.View>
  );
}

const PHOTO_RADIUS = 16.852;

const styles = StyleSheet.create({
  attribution: {
    fontFamily: fontFamilies.displayMedium,
    fontSize: 14,
  },
  cardRise: { width: "100%" },
  cards: { flex: 1, marginVertical: spacing.xl },
  cardsContent: {
    flexGrow: 1,
    gap: 16,
    justifyContent: "center",
  },
  page: {
    flex: 1,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: 24,
  },
  // Figma's crop of the second photo, in percent of the frame.
  dateCrop: {
    height: `${DATE_CROP.height}%`,
    left: `${DATE_CROP.left}%`,
    position: "absolute",
    top: `${DATE_CROP.top}%`,
    width: `${DATE_CROP.width}%`,
  },
  photoFill: { height: "100%", width: "100%" },
  photoFrame: {
    borderRadius: PHOTO_RADIUS,
    overflow: "hidden",
    width: "100%",
  },
  quote: {
    color: colors.white,
    fontFamily: fontFamilies.display,
    fontSize: 20,
    fontWeight: "600",
  },
  quoteBubble: {
    borderRadius: 20,
    borderWidth: 1,
    gap: 4,
    padding: 12,
  },
});
