import { useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  StyleSheet,
  type StyleProp,
  Text,
  type TextLayoutEvent,
  type TextStyle,
  View,
} from "react-native";

import { colors } from "../theme";

// Scramble reveal (after Motion's "scramble text, stagger from center"): every
// character flickers through random glyphs, then locks onto its real letter,
// the middle of the line first and the ends last.
const SCRAMBLE_GLYPHS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789#%&*+=?";
// How often the random glyphs change.
const SCRAMBLE_TICK_MS = 45;
// The centre character locks after this long...
const FIRST_LOCK_MS = 260;
// ...and each step out from the centre adds this much.
const LOCK_STAGGER_MS = 28;

// When a character locks: the centre first, then outwards both ways.
function lockAt(index: number, length: number) {
  const center = (length - 1) / 2;
  return FIRST_LOCK_MS + Math.round(Math.abs(index - center)) * LOCK_STAGGER_MS;
}

export type RevealTextState = "hidden" | "playing" | "shown";

type Cell = { char: string; index: number };

// Text that scrambles into place. The container is sized and the lines are
// broken by a plain (invisible) Text, so padding around it is exactly as for
// normal text. Each character keeps the width of its real letter from the start
// (the glyph flickering on top is centred over it), so nothing moves while it
// plays.
export function RevealText({
  maxFontSizeMultiplier,
  scrambleColor = colors.neutral500,
  state,
  style,
  text,
}: {
  maxFontSizeMultiplier?: number;
  // Colour of characters that are still scrambling.
  scrambleColor?: string;
  state: RevealTextState;
  style: StyleProp<TextStyle>;
  text: string;
}) {
  const characters = useMemo(() => [...text], [text]);
  // How iOS/Android break the quote into lines, from an invisible native Text
  // that also gives the container its exact size (the same as a plain Text).
  const [lineLayouts, setLineLayouts] = useState<LineLayout[] | null>(null);
  const lines = useMemo(
    () => (lineLayouts ? splitIntoLines(characters, lineLayouts) : null),
    [characters, lineLayouts],
  );

  // null = the real text; otherwise what each cell shows right now ("" hides it).
  const [glyphs, setGlyphs] = useState<string[] | null>(() =>
    state === "shown" ? null : characters.map(() => ""),
  );
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;

    if (state === "shown") {
      setGlyphs(null);
      return;
    }
    if (state === "hidden") {
      setGlyphs(characters.map(() => ""));
      return;
    }

    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduceMotion) => {
        if (cancelled) return;
        if (reduceMotion) {
          setGlyphs(null);
          return;
        }
        const startedAt = performance.now();
        let lastTick = -1;
        const step = () => {
          const elapsed = performance.now() - startedAt;
          const tick = Math.floor(elapsed / SCRAMBLE_TICK_MS);
          if (tick !== lastTick) {
            lastTick = tick;
            let allLocked = true;
            const next = characters.map((char, index) => {
              if (char === " " || elapsed >= lockAt(index, characters.length)) {
                return char;
              }
              allLocked = false;
              return SCRAMBLE_GLYPHS[
                Math.floor(Math.random() * SCRAMBLE_GLYPHS.length)
              ];
            });
            if (allLocked) {
              frameRef.current = null;
              setGlyphs(null);
              return;
            }
            setGlyphs(next);
          }
          frameRef.current = requestAnimationFrame(step);
        };
        frameRef.current = requestAnimationFrame(step);
      });

    return () => {
      cancelled = true;
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    };
  }, [characters, state]);

  const handleTextLayout = (event: TextLayoutEvent) => {
    const next = event.nativeEvent.lines.map(({ height, text: line, y }) => ({
      height,
      length: [...line].length,
      y,
    }));
    setLineLayouts((current) =>
      current &&
      current.length === next.length &&
      current.every(
        (line, i) =>
          line.length === next[i].length &&
          Math.abs(line.y - next[i].y) < 0.5 &&
          Math.abs(line.height - next[i].height) < 0.5,
      )
        ? current
        : next,
    );
  };

  return (
    <View accessibilityLabel={text} accessibilityRole="text" accessible>
      {/* Sizes the container and decides the line breaks. Shown itself only
          until the lines are known, and only if the text should be visible. */}
      <Text
        accessible={false}
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        onTextLayout={handleTextLayout}
        style={[style, (lines || state !== "shown") && styles.hidden]}
      >
        {text}
      </Text>
      {lines ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {lines.map((line) => (
            <View
              key={line.cells[0]?.index ?? line.y}
              style={[styles.line, { height: line.height, top: line.y }]}
            >
              {line.cells.map(({ char, index }) => {
                const glyph = glyphs ? glyphs[index] : char;
                const locked = glyph === char;
                return (
                  <View key={index}>
                    {/* The real letter: sizes the cell, and is what shows once
                        the letter has locked. */}
                    <Text
                      accessible={false}
                      maxFontSizeMultiplier={maxFontSizeMultiplier}
                      style={[style, !locked && styles.hidden]}
                    >
                      {char}
                    </Text>
                    {/* The random glyph, centred over the cell while it
                        scrambles. No line limit: iOS can otherwise round a
                        narrow letter such as "I" out of its box. */}
                    {!locked && glyph ? (
                      <View style={styles.glyphLayer}>
                        <Text
                          accessible={false}
                          maxFontSizeMultiplier={maxFontSizeMultiplier}
                          style={[style, { color: scrambleColor }]}
                        >
                          {glyph}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

type LineLayout = { height: number; length: number; y: number };

// Hands the characters out to the measured lines, in order. Anything the
// measurement did not account for goes on the last line.
function splitIntoLines(characters: string[], layouts: LineLayout[]) {
  let cursor = 0;
  return layouts.map((layout, lineIndex) => {
    const end =
      lineIndex === layouts.length - 1
        ? characters.length
        : Math.min(characters.length, cursor + layout.length);
    const cells: Cell[] = [];
    for (; cursor < end; cursor += 1) {
      cells.push({ char: characters[cursor], index: cursor });
    }
    return { cells, height: layout.height, y: layout.y };
  });
}

const styles = StyleSheet.create({
  // Wider than the cell so a wide random glyph is not cut off; centred on it.
  glyphLayer: {
    alignItems: "center",
    bottom: 0,
    left: -12,
    position: "absolute",
    right: -12,
    top: 0,
  },
  hidden: { opacity: 0 },
  line: { flexDirection: "row", left: 0, position: "absolute" },
});
