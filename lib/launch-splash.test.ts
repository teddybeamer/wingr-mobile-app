import assert from "node:assert/strict";
import test from "node:test";

import {
  getLaunchDestination,
  getSplashExit,
  getSplashFlight,
} from "./launch-splash";

test("the destination is unknown until fonts and route are ready", () => {
  const base = { fontsLoaded: true, launchError: false, screen: null };
  assert.equal(getLaunchDestination(base), null);
  assert.equal(
    getLaunchDestination({ ...base, fontsLoaded: false, screen: "landing" }),
    null,
  );
});

test("only Home has a logo to land on", () => {
  const base = { fontsLoaded: true, launchError: false };
  assert.equal(getLaunchDestination({ ...base, screen: "landing" }), "home");
  assert.equal(
    getLaunchDestination({ ...base, screen: "onboarding" }),
    "other",
  );
  assert.equal(
    getLaunchDestination({ ...base, launchError: true, screen: null }),
    "other",
  );
});

test("the splash waits, then flies to Home or fades to other screens", () => {
  const base = { reduceMotion: false, timedOut: false };
  assert.equal(getSplashExit({ ...base, destination: null }), "wait");
  assert.equal(getSplashExit({ ...base, destination: "home" }), "fly");
  assert.equal(getSplashExit({ ...base, destination: "other" }), "fade");
});

test("a slow launch fades to the loading screen", () => {
  assert.equal(
    getSplashExit({ destination: null, reduceMotion: false, timedOut: true }),
    "fade",
  );
});

test("Reduce Motion never flies", () => {
  const base = { reduceMotion: true, timedOut: false };
  assert.equal(getSplashExit({ ...base, destination: "home" }), "fade");
  assert.equal(getSplashExit({ ...base, destination: null }), "wait");
});

test("the flight ends on the logo, also when the splash is offset", () => {
  assert.deepEqual(
    getSplashFlight({
      container: { height: 800, width: 400, x: 10, y: 50 },
      markSize: 290,
      target: { height: 29, width: 29, x: 30, y: 100 },
    }),
    { scale: 0.1, x: 44.5 - 210, y: 114.5 - 450 },
  );
});

test("no flight without a measured logo", () => {
  assert.equal(
    getSplashFlight({
      container: { height: 800, width: 400, x: 0, y: 0 },
      markSize: 290,
      target: { height: 0, width: 0, x: 0, y: 0 },
    }),
    null,
  );
});
