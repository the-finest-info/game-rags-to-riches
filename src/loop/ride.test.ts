// @vitest-environment jsdom
import { expect, it } from "vitest";
import { createKeyboard, KEYS } from "../input/keyboard";
import { cities } from "../rules/cities";
import { type GameState, startGame, step } from "../rules/game";
import { createStatusView } from "../status-view/status-view";
import { testConfig as config } from "../testing/config";
import { fakeFrames } from "../testing/frames";
import { seededRandom } from "../testing/random";
import { fakeVisibility } from "../testing/visibility";
import { runLoop } from "./loop";

it("a press of the arrow up at a door leads to another city", () => {
  const container = document.createElement("div");
  const view = createStatusView(container, KEYS, config);
  const keyboard = createKeyboard(window);
  const random = seededRandom();
  const browser = fakeFrames();
  const { station } = cities[0];
  const [north] = station.doors;
  const start = startGame(config, random);
  let state: GameState = {
    ...start,
    // The hour ends during the ride.
    time: { day: 1, hour: 12, elapsedMs: 8000, playedMs: 0 },
    character: { ...start.character, x: station.x + north.x + 5 },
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
  const look = () => {
    const text = [".city", ".tickets .value", ".clock"]
      .map((name) => container.querySelector(name)?.textContent)
      .join("|");
    if (shown.at(-1) !== text) {
      shown.push(text);
    }
  };

  browser.show(0);
  look();
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp" }));
  for (let time = 100; time <= 3000; time += 100) {
    browser.show(time);
    look();
  }
  expect(shown).toEqual([
    "South City|3|12:00 pm",
    "South City|2|12:00 pm",
    "|2|12:00 pm",
    "|2|1:00 pm",
    "North City|2|1:00 pm",
  ]);
});
