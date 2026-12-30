import {
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  StyleSheet,
  type StyleProp,
  Text,
  type TextLayoutEvent,
  type TextStyle,
  View,
} from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import { colors } from "../../theme";
import { haptics } from "./haptics";

// Fast enough to feel instant, slow enough to read as typing.
export const TYPE_CHAR_MS = 22;

type Line = {
  height: number;
  // Characters the line covers, a line break after it included.
  length: number;
  start: number;
  text: string;
  y: number;
};

function isEmoji(character: string) {
  const code = character.codePointAt(0) ?? 0;
  return (
    code >= 0x1f000 ||
    (code >= 0x2600 && code <= 0x27bf) ||
    // The joiner and variation selector inside an emoji.
    code === 0x200d ||
    code === 0xfe0f
  );
}

// "time to cook 🔥" -> ["time to cook ", "🔥"].
function splitEmoji(characters: string[]) {
  const runs: { emoji: boolean; text: string }[] = [];
  for (const character of characters) {
    const emoji = isEmoji(character);
    const last = runs[runs.length - 1];
    if (last && last.emoji === emoji) last.text += character;
    else runs.push({ emoji, text: character });
  }
  return runs;
}

// A left-to-right gradient across the text, gliding through the letters.
export type TextGradient = { from: string; to: string };

// The gradient's few points past the words, so it covers their outer edges.
const GRADIENT_BLEED = 2;

type Props = {
  align?: "left" | "center";
  charMs?: number;
  gradient?: TextGradient;
  // The character the gradient starts at; those before it keep the style's
  // colour ("How old are" white, "you?" in the gradient).
  gradientFrom?: number;
  hapticEvery?: number;
  instant?: boolean;
  onDone?: () => void;
  play: boolean;
  style: StyleProp<TextStyle>;
  text: string;
};

// Text that types itself in. The full text is laid out invisibly first, so the
// lines break exactly where the finished text does and nothing moves while it
// types. Each line then shows its typed part: left-aligned text shows only that
// part (so an emoji that is not typed yet stays hidden), centred text keeps the
// rest of the line as transparent text so the typed part stays in place.
//
// The emoji font is taller than ours, so a line would grow and push its text down
// the moment an emoji is typed. Left-aligned lines therefore draw their emoji as a
// Text of its own beside the words, also once everything is typed.
//
// `play` starts it; `instant` (Reduce Motion) shows the whole text at once.
// A haptic tick plays every `hapticEvery` characters.
export function Typewriter({ gradient, gradientFrom = 0, ...props }: Props) {
  if (!gradient) return <TypedWords {...props} />;
  return (
    <GradientWords {...props} from={gradientFrom} gradient={gradient}>
      <TypedWords {...props} />
    </GradientWords>
  );
}

function TypedWords({
  align = "left",
  charMs = TYPE_CHAR_MS,
  hapticEvery = 2,
  instant = false,
  onDone,
  play,
  style,
  text,
}: Omit<Props, "gradient" | "gradientFrom">) {
  const characters = useMemo(() => Array.from(text), [text]);
  const [count, setCount] = useState(instant ? characters.length : 0);
  const [lines, setLines] = useState<Line[] | null>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (!play) return;
    if (instant) {
      setCount(characters.length);
      onDoneRef.current?.();
      return;
    }
    let typed = 0;
    setCount(0);
    const timer = setInterval(() => {
      typed += 1;
      setCount(typed);
      if (hapticEvery > 0 && typed % hapticEvery === 0) {
        if (characters[typed - 1]?.trim()) haptics.tick();
      }
      if (typed >= characters.length) {
        clearInterval(timer);
        onDoneRef.current?.();
      }
    }, charMs);
    return () => clearInterval(timer);
  }, [characters, charMs, hapticEvery, instant, play]);

  const textAlign = align === "center" ? "center" : "left";
  const done = count >= characters.length;
  const emojiApart = align === "left" && characters.some(isEmoji);

  if (done && !(emojiApart && lines)) {
    return (
      <Text
        accessibilityLabel={text}
        maxFontSizeMultiplier={1.2}
        style={[style, { textAlign }]}
      >
        {text}
      </Text>
    );
  }

  const handleTextLayout = (event: TextLayoutEvent) => {
    // Map each laid-out line to its first character (code points, as typed).
    let start = 0;
    const measured = event.nativeEvent.lines.map((line) => {
      let length = Array.from(line.text).length;
      // A hard line break may be left out of the line's text; count it.
      if (!line.text.endsWith("\n") && characters[start + length] === "\n") {
        length += 1;
      }
      const result = {
        height: line.height,
        length,
        start,
        text: line.text,
        y: line.y,
      };
      start += length;
      return result;
    });
    setLines(measured);
  };

  return (
    <View accessible accessibilityLabel={text}>
      <Text
        maxFontSizeMultiplier={1.2}
        onTextLayout={handleTextLayout}
        style={[style, { textAlign }, styles.measure]}
      >
        {text}
      </Text>
      {lines ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {lines.map((line) => {
            const length = line.length;
            const typedInLine = Math.min(
              length,
              Math.max(0, count - line.start),
            );
            const typedEnd = line.start + typedInLine;
            const lineCharacters = characters.slice(
              line.start,
              line.start + length,
            );
            if (emojiApart && lineCharacters.some(isEmoji)) {
              return (
                <View
                  key={line.start}
                  style={[
                    styles.line,
                    styles.runs,
                    { height: line.height, top: line.y },
                  ]}
                >
                  {splitEmoji(characters.slice(line.start, typedEnd)).map(
                    (run, index) => (
                      <Text
                        key={index}
                        maxFontSizeMultiplier={1.2}
                        style={style}
                      >
                        {/* A space at the end of a Text can lose its width. */}
                        {run.text.replace(/\n/g, "").replace(/ $/, "\u00a0")}
                      </Text>
                    ),
                  )}
                </View>
              );
            }
            return (
              <Text
                key={line.start}
                maxFontSizeMultiplier={1.2}
                numberOfLines={1}
                style={[
                  style,
                  styles.line,
                  { height: line.height, textAlign, top: line.y },
                ]}
              >
                {characters.slice(line.start, typedEnd).join("")}
                {align === "center" ? (
                  <Text style={styles.transparent}>
                    {characters.slice(typedEnd, line.start + length).join("")}
                  </Text>
                ) : null}
              </Text>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

// Paints a gradient through white words. The gradient lies on top and only
// darkens: white letters take its colour, and the background, already darker,
// stays as it is. So the wrapper needs the page's own background behind it.
function GradientWords({
  align = "left",
  children,
  from,
  gradient,
  style,
  text,
}: Omit<Props, "gradient" | "gradientFrom"> & {
  children: ReactNode;
  from: number;
  gradient: TextGradient;
}) {
  const id = `words${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [boxWidth, setBoxWidth] = useState(0);
  // The whole text and the part the gradient covers, on one line.
  const [textWidth, setTextWidth] = useState(0);
  const [partWidth, setPartWidth] = useState(0);
  const part = Array.from(text).slice(from).join("");

  const width = Math.min(partWidth, boxWidth);
  const left =
    align === "center"
      ? (boxWidth - width) / 2
      : Math.max(0, Math.min(textWidth, boxWidth) - width);

  // Never past the wrapper: outside its background there is nothing to darken,
  // and the gradient itself would show.
  const start = Math.max(0, left - GRADIENT_BLEED);
  const end = Math.min(boxWidth, left + width + GRADIENT_BLEED);

  const measure = (value: string, onWidth: (width: number) => void) => (
    <Text
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      maxFontSizeMultiplier={1.2}
      onLayout={({ nativeEvent }) => onWidth(nativeEvent.layout.width)}
      style={[style, styles.measure, styles.unbroken]}
    >
      {value}
    </Text>
  );

  return (
    <View
      accessibilityLabel={text}
      accessible
      onLayout={({ nativeEvent }) => setBoxWidth(nativeEvent.layout.width)}
      style={styles.gradientWords}
    >
      {measure(text, setTextWidth)}
      {measure(part, setPartWidth)}
      {children}
      {width > 0 ? (
        <View
          pointerEvents="none"
          style={[
            styles.gradient,
            {
              left: start,
              width: end - start,
            },
          ]}
        >
          <Svg height="100%" width="100%">
            <Defs>
              <LinearGradient id={id} x1="0" x2="1" y1="0" y2="0">
                <Stop offset="0" stopColor={gradient.from} />
                <Stop offset="1" stopColor={gradient.to} />
              </LinearGradient>
            </Defs>
            <Rect fill={`url(#${id})`} height="100%" width="100%" />
          </Svg>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gradient: {
    bottom: 0,
    mixBlendMode: "darken",
    position: "absolute",
    top: 0,
  },
  gradientWords: { backgroundColor: colors.background },
  line: { left: 0, position: "absolute", right: 0 },
  measure: { opacity: 0 },
  runs: { alignItems: "center", flexDirection: "row" },
  transparent: { color: "transparent" },
  // Out of the way, and as wide as its text.
  unbroken: { left: 0, position: "absolute", top: 0 },
});
