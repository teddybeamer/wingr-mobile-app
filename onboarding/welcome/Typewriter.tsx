import { useEffect, useMemo, useRef, useState } from "react";
import {
  StyleSheet,
  type StyleProp,
  Text,
  type TextLayoutEvent,
  type TextStyle,
  View,
} from "react-native";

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

// Mixes two #RRGGBB colours.
function mix(from: string, to: string, amount: number) {
  const channel = (hex: string, index: number) =>
    parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
  const value = [0, 1, 2]
    .map((index) =>
      Math.round(
        channel(from, index) +
          (channel(to, index) - channel(from, index)) * amount,
      )
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
  return `#${value}`;
}

// A left-to-right gradient as one colour per character: the Figma fill runs
// from `from` at 17.7 % of the line to `to` at 82.6 %.
export type TextGradient = { from: string; to: string };

function gradientColor(gradient: TextGradient, index: number, length: number) {
  if (length <= 1) return gradient.from;
  const position = index / (length - 1);
  const amount = Math.min(1, Math.max(0, (position - 0.177) / (0.826 - 0.177)));
  return mix(gradient.from, gradient.to, amount);
}

// Text that types itself in. The full text is laid out invisibly first, so the
// lines break exactly where the finished text does and nothing moves while it
// types. Each line then shows its typed part: left-aligned text shows only that
// part (so an emoji that is not typed yet stays hidden), centred text keeps the
// rest of the line as transparent text so the typed part stays in place.
//
// `play` starts it; `instant` (Reduce Motion) shows the whole text at once.
// A haptic tick plays every `hapticEvery` characters.
export function Typewriter({
  align = "left",
  charMs = TYPE_CHAR_MS,
  gradient,
  gradientFrom = 0,
  hapticEvery = 2,
  instant = false,
  onDone,
  play,
  style,
  text,
}: {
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
}) {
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

  const colorAt = (index: number) =>
    gradient && index >= gradientFrom
      ? gradientColor(
          gradient,
          index - gradientFrom,
          characters.length - gradientFrom,
        )
      : undefined;

  // Characters as nested Texts, each in its gradient colour.
  const renderCharacters = (first: number, last: number) => {
    if (!gradient) return characters.slice(first, last).join("");
    return characters.slice(first, last).map((character, offset) => (
      <Text key={first + offset} style={{ color: colorAt(first + offset) }}>
        {character}
      </Text>
    ));
  };

  const textAlign = align === "center" ? "center" : "left";
  const done = count >= characters.length;

  if (done) {
    return (
      <Text
        accessibilityLabel={text}
        maxFontSizeMultiplier={1.2}
        style={[style, { textAlign }]}
      >
        {renderCharacters(0, characters.length)}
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
                {renderCharacters(line.start, typedEnd)}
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

const styles = StyleSheet.create({
  line: { left: 0, position: "absolute", right: 0 },
  measure: { opacity: 0 },
  transparent: { color: "transparent" },
});
