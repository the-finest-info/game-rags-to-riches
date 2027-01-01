// @vitest-environment jsdom
import { expect, it } from "vitest";
import { createKeyboard, KEYS } from "../input/keyboard";
import { type GameState, startGame, step } from "../rules/game";
import { START_X } from "../rules/map";
import { createStatusView } from "../status-view/status-view";
import { testConfig as config } from "../testing/config";
import { fakeFrames } from "../testing/frames";
import { seededRandom } from "../testing/random";
import { fakeVisibility } from "../testing/visibility";
import { runLoop } from "./loop";

it("a press of Space at a coin raises the money in the status display", () => {
  const container = document.createElement("div");
  const view = createStatusView(container, KEYS, config);
  const keyboard = createKeyboard(window);
  const random = seededRandom();
  const browser = fakeFrames();
  let state: GameState = {
    ...startGame(config, random),
    items: [{ id: 100, kind: "coin", x: START_X }],
  };
  runLoop({
    frames: browser.frames,
    visibility: fakeVisibility(),
    onPause: () => undefined,
    onResume: () => undefined,
    onStep: () => {
      state = step(state, keyboard.read(), config, random);
    },
    onDraw: () => view.update(state),
  });
  const money = () => container.querySelector(".money .value")?.textContent;

  browser.show(0);
  browser.show(100);
  expect(money()).toBe("$2.00");
  window.dispatchEvent(new KeyboardEvent("keydown", { key: " " }));
  for (let time = 200; time <= 900; time += 100) {
    browser.show(time);
  }
  expect(money()).toBe("$2.10");
});
