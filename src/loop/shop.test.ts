// @vitest-environment jsdom
import { expect, it } from "vitest";
import { createKeyboard, KEYS } from "../input/keyboard";
import { type GameState, startGame, step } from "../rules/game";
import { createStatusView } from "../status-view/status-view";
import { testConfig as config } from "../testing/config";
import { fakeFrames } from "../testing/frames";
import { seededRandom } from "../testing/random";
import { fakeVisibility } from "../testing/visibility";
import { runLoop } from "./loop";

it("a press of the arrow up at a shop turns a bottle into money", () => {
  const container = document.createElement("div");
  const view = createStatusView(container, KEYS, config);
  const keyboard = createKeyboard(window);
  const random = seededRandom();
  const browser = fakeFrames();
  const start = startGame(config, random);
  let state: GameState = {
    ...start,
    items: [],
    // At the doorway of the store that is open all night.
    character: { ...start.character, x: 910 },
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
  const shown = () =>
    [".money .value", ".bottles .value"].map(
      (name) => container.querySelector(name)?.textContent,
    );
  const press = (repeat: boolean) =>
    window.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowUp", repeat }),
    );

  browser.show(0);
  press(false);
  browser.show(100);
  expect(shown()).toEqual(["$2.00", "1"]);
  // The key stays down long after the visit, but only a new press begins another one.
  for (let time = 200; time <= 5000; time += 100) {
    press(true);
    browser.show(time);
    if (time >= 1200) {
      expect(shown()).toEqual(["$2.20", "0"]);
    }
  }
  expect(state.character.activity.kind).toBe("standing");
  expect(state.player.food).toBe(config.start.food);
});
