// @vitest-environment jsdom
import { expect, it } from "vitest";
import { createKeyboard, KEYS } from "../input/keyboard";
import { startGame, step } from "../rules/game";
import { createEndView } from "../status-view/end-view";
import { createStatusView } from "../status-view/status-view";
import { testConfig } from "../testing/config";
import { fakeFrames } from "../testing/frames";
import { seededRandom } from "../testing/random";
import { fakeVisibility } from "../testing/visibility";
import { runLoop } from "./loop";

it("the message comes when the last value runs out and goes with N", () => {
  // The food of the start lasts five seconds, the alcohol half a second.
  const config = {
    ...testConfig,
    runDown: { fullFoodHours: 2, fullRestHours: 1000, fullAlcoholHours: 1 },
  };
  const [status, end] = [1, 2].map(() => document.createElement("div"));
  const statusView = createStatusView(status, KEYS, testConfig);
  const endView = createEndView(end, KEYS, testConfig);
  const keyboard = createKeyboard(window);
  const random = seededRandom();
  const browser = fakeFrames();
  let state = startGame(config, random);
  runLoop({
    frames: browser.frames,
    visibility: fakeVisibility(),
    onPause: () => keyboard.clear(),
    onResume: () => undefined,
    onStep: () => {
      state = step(state, keyboard.read(), config, random);
    },
    onDraw: () => {
      statusView.update(state);
      endView.update(state);
    },
  });
  let time = 0;
  const playUntil = (last: number) => {
    for (; time <= last; time += 100) {
      browser.show(time);
    }
  };
  const press = (key: string, repeat = false) =>
    window.dispatchEvent(new KeyboardEvent("keydown", { key, repeat }));
  const food = () => status.querySelector(".food meter")?.getAttribute("value");

  press("n");
  playUntil(4900);
  expect(end.textContent).toBe("");
  playUntil(5000);
  expect(end.textContent).toContain("no food");
  expect(food()).toBe("0");
  const shown = status.innerHTML;

  press("n", true);
  press("ArrowRight");
  playUntil(30_000);
  expect(end.textContent).toContain("no food");
  expect(status.innerHTML).toBe(shown);

  press("n");
  playUntil(30_100);
  expect(end.textContent).toBe("");
  expect(food()).toBe("25");
});
