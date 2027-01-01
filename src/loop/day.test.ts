// @vitest-environment jsdom
import { expect, it } from "vitest";
import { KEYS } from "../input/keyboard";
import { startGame, step } from "../rules/game";
import { createStatusView } from "../status-view/status-view";
import { testConfig as config } from "../testing/config";
import { fakeFrames } from "../testing/frames";
import { seededRandom } from "../testing/random";
import { fakeVisibility } from "../testing/visibility";
import { runLoop } from "./loop";

it("shows the hours of a whole day", () => {
  const container = document.createElement("div");
  const view = createStatusView(container, KEYS, config);
  const shown: string[] = [];
  const browser = fakeFrames();
  const random = seededRandom();
  let state = startGame(config, random);
  runLoop({
    frames: browser.frames,
    visibility: fakeVisibility(),
    onPause: () => undefined,
    onResume: () => undefined,
    onStep: () => {
      state = step(state, { walk: null, presses: new Set() }, config, random);
    },
    onDraw: () => {
      view.update(state);
      const text = [".day", ".clock"]
        .map((name) => container.querySelector(name)?.textContent)
        .join(" ");
      if (shown.at(-1) !== text) {
        shown.push(text);
      }
    },
  });
  const { daytimeHourSeconds, nightHourSeconds } = config.time;
  const day = (13 * daytimeHourSeconds + 11 * nightHourSeconds) * 1000;
  for (let time = 0; time <= day; time += 100) {
    browser.show(time);
  }

  expect(shown).toHaveLength(25);
  expect(shown[0]).toBe("Day 1, Monday 7:00 am");
  expect(shown[5]).toBe("Day 1, Monday 12:00 pm");
  expect(shown[13]).toBe("Day 1, Monday 8:00 pm");
  expect(shown[17]).toBe("Day 1, Monday 12:00 am");
  expect(shown[23]).toBe("Day 1, Monday 6:00 am");
  expect(shown[24]).toBe("Day 2, Tuesday 7:00 am");
});
