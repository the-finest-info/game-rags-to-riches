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

/** Plays from 8 pm to the morning at the door of a hostel; returns the items and what was shown. */
function playNight(isSleeping: boolean) {
  const container = document.createElement("div");
  const view = createStatusView(container, KEYS, config);
  const keyboard = createKeyboard(window);
  const random = seededRandom();
  const browser = fakeFrames();
  const start = startGame(config, random);
  let state: GameState = {
    ...start,
    time: { day: 1, hour: 20, elapsedMs: 0, playedMs: 0 },
    character: { ...start.character, x: 1470 },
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
  const shown: string[] = [];
  browser.show(0);
  if (isSleeping) {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp" }));
  }
  for (let time = 100; state.time.day === 1; time += 100) {
    browser.show(time);
    const text = [".day", ".clock", ".money .value"]
      .map((name) => container.querySelector(name)?.textContent)
      .join("|");
    if (shown.at(-1) !== text) {
      shown.push(text);
    }
  }
  return { shown, items: state.items };
}

it("a press of the arrow up at a hostel leads to the next morning", () => {
  const asleep = playNight(true);
  expect(asleep.shown).toEqual([
    "Day 1, Monday|8:00 pm|$2.00",
    "Day 1, Monday|8:00 pm|$0.20",
    "Day 2, Tuesday|7:00 am|$0.20",
  ]);
  const outside = playNight(false);
  expect(outside.shown.at(-1)).toBe("Day 2, Tuesday|7:00 am|$2.00");
  expect(asleep.items).toEqual(outside.items);
});
