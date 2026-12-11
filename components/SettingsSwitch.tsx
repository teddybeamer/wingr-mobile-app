import { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet } from "react-native";
import { colors } from "../theme";

// Figma 7104:393: a 40 x 22 track with an 18 px white thumb, 2 px inset.
const TRACK_WIDTH = 40;
const TRACK_HEIGHT = 22;
const THUMB_SIZE = 18;
const INSET = 2;
const THUMB_TRAVEL = TRACK_WIDTH - THUMB_SIZE - INSET * 2;

// Display only: the row around it handles the press and the accessibility
// state, so the whole row is the touch target.
export function SettingsSwitch({ value }: { value: boolean }) {
  const progress = useRef(new Animated.Value(value ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      duration: 160,
      easing: Easing.out(Easing.quad),
      toValue: value ? 1 : 0,
      useNativeDriver: false,
    }).start();
  }, [progress, value]);

  return (
    <Animated.View
      style={[
        styles.track,
        {
          backgroundColor: progress.interpolate({
            inputRange: [0, 1],
            outputRange: [colors.neutral700, colors.blue600],
          }),
        },
      ]}
    >
      <Animated.View
        style={[
          styles.thumb,
          {
            transform: [
              {
                translateX: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, THUMB_TRAVEL],
                }),
              },
            ],
          },
        ]}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  track: {
    borderRadius: TRACK_HEIGHT / 2,
    height: TRACK_HEIGHT,
    padding: INSET,
    width: TRACK_WIDTH,
  },
  // Figma "Drop Shadow/2": 0 2 4 #2727271A.
  thumb: {
    backgroundColor: colors.white,
    borderRadius: THUMB_SIZE / 2,
    height: THUMB_SIZE,
    shadowColor: "#272727",
    shadowOffset: { height: 2, width: 0 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    width: THUMB_SIZE,
  },
});
