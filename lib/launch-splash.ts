// The launch splash, in ms from the start: a marker draws the W, the blue slams
// in beside it like a bad print, and the print holds until the app is ready.
export const SPLASH_TIMES = {
  drawStart: 150,
  drawEnd: 770,
  firstSplats: 720,
  slamStart: 850,
  impact: 980,
  shakeEnd: 1200,
  slicesEnd: 1280,
  // The misprint is complete; from here the splash can leave.
  hold: 1480,
} as const;

// Leaving: the blue drops into place, then the mark flies to Home's logo (or
// fades when the first screen has no logo to land on).
export const SPLASH_EXIT_MS = {
  register: 140,
  fly: 380,
  land: 180,
  fade: 260,
} as const;

// Reduce Motion: the clean logo fades in and stays this long at least.
export const SPLASH_STILL_MS = 900;

// The app never waits behind the splash longer than this; its own loading
// screen takes over.
export const SPLASH_TIMEOUT_MS = 8000;

// Where the app opens: Home has a logo to land on, the other screens do not.
export type LaunchDestination = "home" | "other";

export function getLaunchDestination({
  fontsLoaded,
  launchError,
  screen,
}: {
  fontsLoaded: boolean;
  launchError: boolean;
  screen: string | null;
}): LaunchDestination | null {
  if (!fontsLoaded) return null;
  if (screen === "landing") return "home";
  return screen !== null || launchError ? "other" : null;
}

export function getSplashExit({
  destination,
  reduceMotion,
  timedOut,
}: {
  destination: LaunchDestination | null;
  reduceMotion: boolean;
  timedOut: boolean;
}): "wait" | "fly" | "fade" {
  if (destination === "home" && !reduceMotion) return "fly";
  return destination !== null || timedOut ? "fade" : "wait";
}

export type SplashRect = {
  height: number;
  width: number;
  x: number;
  y: number;
};

// How the mark, centred in the splash, has to move to cover Home's logo. Null
// when either is not on screen, so the splash fades instead.
export function getSplashFlight({
  container,
  markSize,
  target,
}: {
  container: SplashRect;
  markSize: number;
  target: SplashRect;
}): { scale: number; x: number; y: number } | null {
  if (!(container.width > 0 && target.width > 0 && markSize > 0)) return null;
  return {
    scale: target.width / markSize,
    x: target.x + target.width / 2 - (container.x + container.width / 2),
    y: target.y + target.height / 2 - (container.y + container.height / 2),
  };
}
