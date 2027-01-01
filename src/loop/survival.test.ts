// @vitest-environment jsdom
import { expect, it } from "vitest";
import { KEYS } from "../input/keyboard";
import { startGame, step } from "../rules/game";
import { createStatusView } from "../status-view/status-view";
import { testConfig } from "../testing/config";
import { fakeFrames } from "../testing/frames";
import { seededRandom } from "../testing/random";
import { fakeVisibility } from "../testing/visibility";
import { runLoop } from "./loop";

it("the pictures of the browser let the meters fall", () => {
  const config = {
    ...testConfig,
    runDown: { fullFoodHours: 50, fullRestHours: 20, fullAlcoholHours: 100 },
  };
  const container = document.createElement("div");
  const view = createStatusView(container, KEYS, testConfig);
  const random = seededRandom();
  const browser = fakeFrames();
  let state = startGame(config, random);
  runLoop({
    frames: browser.frames,
    visibility: fakeVisibility(),
    onPause: () => undefined,
    onResume: () => undefined,
    onStep: () => {
      state = step(state, { walk: null, presses: new Set() }, config, random);
    },
    onDraw: () => view.update(state),
  });
  const shown = () =>
    ["food", "rest", "alcohol"].map((name) =>
      container.querySelector(`.${name} meter`)?.getAttribute("value"),
    );
  browser.show(0);
  expect(shown()).toEqual(["25", "40", "5"]);
  // An hour of the daytime and not quite a half.
  for (let time = 100; time <= 14_500; time += 100) {
    browser.show(time);
  }
  expect(shown()).toEqual(["23", "33", "4"]);
});
