import * as SecureStore from "expo-secure-store";

// Dev-only switches for working on onboarding. App.tsx and DevPreviewLauncher
// only require this file when __DEV__ is true, so it is not part of production
// bundles.
//
// "Open in onboarding" (on unless switched off in the UI preview): every launch
// starts onboarding from the first step, also for an account that has finished
// it or has an active subscription. "Restart onboarding" does the same without
// relaunching the app. The flow shortcuts restart it straight at the reply
// simulator or the story flow, as if that struggle had been picked.

const OPEN_IN_ONBOARDING_KEY = "wingr.dev.open-in-onboarding.v1";

export async function shouldOpenInOnboarding(): Promise<boolean> {
  const stored = await SecureStore.getItemAsync(OPEN_IN_ONBOARDING_KEY).catch(
    () => null,
  );
  return stored !== "off";
}

export async function setOpenInOnboarding(open: boolean): Promise<void> {
  await SecureStore.setItemAsync(OPEN_IN_ONBOARDING_KEY, open ? "on" : "off");
}

type Listener = () => void;
const restartListeners = new Set<Listener>();

// Where the welcome pager should start after a restart: the struggle and change
// answers to assume. WelcomeScreen reads it when it mounts, then clears it.
export type WelcomeShortcut = { change: string; struggle: string };
let welcomeShortcut: WelcomeShortcut | null = null;

export function restartOnboarding(shortcut: WelcomeShortcut | null = null) {
  welcomeShortcut = shortcut;
  restartListeners.forEach((listener) => listener());
}

export function peekWelcomeShortcut(): WelcomeShortcut | null {
  return welcomeShortcut;
}

export function clearWelcomeShortcut() {
  welcomeShortcut = null;
}

export function onRestartOnboarding(listener: Listener) {
  restartListeners.add(listener);
  return () => {
    restartListeners.delete(listener);
  };
}

// "Go to Home": leaves onboarding for Home without finishing it, so Get Replies
// and Openers can be tried straight away. The next launch still opens in
// onboarding while "Open in onboarding" is on.
const goHomeListeners = new Set<Listener>();

export function goHome() {
  goHomeListeners.forEach((listener) => listener());
}

export function onGoHome(listener: Listener) {
  goHomeListeners.add(listener);
  return () => {
    goHomeListeners.delete(listener);
  };
}
