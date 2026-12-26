import * as SecureStore from "expo-secure-store";

// Dev-only switches for working on onboarding. App.tsx and DevPreviewLauncher
// only require this file when __DEV__ is true, so it is not part of production
// bundles.
//
// "Open in onboarding" (on unless switched off in the UI preview): every launch
// starts onboarding from the first step, also for an account that has finished
// it or has an active subscription. "Restart onboarding" does the same without
// relaunching the app.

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

export function restartOnboarding() {
  restartListeners.forEach((listener) => listener());
}

export function onRestartOnboarding(listener: Listener) {
  restartListeners.add(listener);
  return () => {
    restartListeners.delete(listener);
  };
}
