import * as Haptics from "expo-haptics";

// The welcome screens use a lot of haptics, Duolingo style: a tick for typed
// characters and taps on choices, impacts for things that land, and a success
// buzz when the chat works out. iOS plays nothing in Low Power Mode or when the
// user has turned system haptics off; a failure is never an error here.
const ignore = () => {};

export const haptics = {
  // Typed characters and choosing an option.
  tick: () => void Haptics.selectionAsync().catch(ignore),
  // A bubble popping in, a page landing.
  light: () =>
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(ignore),
  // A page starting to move.
  soft: () =>
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft).catch(ignore),
  // Buttons and cards landing.
  medium: () =>
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(ignore),
  rigid: () =>
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid).catch(ignore),
  // Sending the message.
  heavy: () =>
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(ignore),
  // She replied.
  success: () =>
    void Haptics.notificationAsync(
      Haptics.NotificationFeedbackType.Success,
    ).catch(ignore),
};
