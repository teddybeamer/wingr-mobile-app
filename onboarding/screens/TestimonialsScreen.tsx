import { ArrowRight } from "@solar-icons/react-native/Linear";
import { useEffect, useRef, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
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
// The photo is 3:4. Figma shows it at 99.91 % of the frame width, with the
// frame's centre 60.9 % of the way down the photo.
const DATE_ASPECT = 3 / 4;
const DATE_WIDTH = 0.9991;
const DATE_FOCUS_Y = 0.609;

const CARD_WIDTH = 276.467;
// The Figma photo height. On shorter screens the photos give up height so both
// cards and Continue always fit; the text and the card width stay the same.
const PHOTO_HEIGHT = 182.672;
const MIN_PHOTO_HEIGHT = 56;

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
    props.onNext();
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
      <View style={styles.cards}>
        {TESTIMONIALS.map((testimonial, index) => (
          <TestimonialCard
            instant={instant}
            key={testimonial.attribution}
            shown={index < cardsShown}
            testimonial={testimonial}
            variant={index}
          />
        ))}
      </View>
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
  shown,
  testimonial,
  variant,
}: {
  instant: boolean;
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
        {variant === 0 ? (
          <View style={styles.photoFrame}>
            <Image
              accessibilityIgnoresInvertColors
              resizeMode="cover"
              source={GF_PHOTO}
              style={styles.photoFill}
            />
          </View>
        ) : (
          <DatePhoto />
        )}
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

// The sunset photo, cropped around the same point as in Figma whatever height
// the frame ends up with.
function DatePhoto() {
  const [frame, setFrame] = useState<{ height: number; width: number }>();
  const width = (frame?.width ?? 0) * DATE_WIDTH;
  const height = width / DATE_ASPECT;
  const top = frame
    ? Math.min(
        0,
        Math.max(
          frame.height - height,
          frame.height / 2 - DATE_FOCUS_Y * height,
        ),
      )
    : 0;
  return (
    <View
      onLayout={({ nativeEvent }) =>
        setFrame({
          height: nativeEvent.layout.height,
          width: nativeEvent.layout.width,
        })
      }
      style={styles.photoFrame}
    >
      {frame ? (
        <Image
          accessibilityIgnoresInvertColors
          resizeMode="cover"
          source={DATE_PHOTO}
          style={[styles.datePhoto, { height, top, width }]}
        />
      ) : null}
    </View>
  );
}

const PHOTO_RADIUS = 16.852;

const styles = StyleSheet.create({
  attribution: {
    fontFamily: fontFamilies.displayMedium,
    fontSize: 14,
  },
  cardRise: { flexShrink: 1, width: "100%" },
  cards: {
    flex: 1,
    gap: 16,
    justifyContent: "center",
    marginVertical: spacing.xl,
  },
  page: {
    flex: 1,
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: 24,
  },
  datePhoto: { left: "0.01%", position: "absolute" },
  photoFill: { height: "100%", width: "100%" },
  photoFrame: {
    borderRadius: PHOTO_RADIUS,
    flexShrink: 1,
    height: PHOTO_HEIGHT,
    minHeight: MIN_PHOTO_HEIGHT,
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
