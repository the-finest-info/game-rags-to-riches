import { describe, expect, it } from "vitest";
import { startGame, step, STEP_MS } from "../rules/game";
import { START_X } from "../rules/map";
import { testConfig as config } from "../testing/config";
import { fakeFrames } from "../testing/frames";
import { seededRandom } from "../testing/random";
import { fakeVisibility } from "../testing/visibility";
import { MAX_CATCH_UP_MS, runLoop } from "./loop";

/** Runs the loop with the real rules while the character walks to the right. */
function walk(times: readonly number[]) {
  const browser = fakeFrames();
  const random = seededRandom();
  let state = startGame(config, random);
  let steps = 0;
  let pictures = 0;
  runLoop({
    frames: browser.frames,
    visibility: fakeVisibility(),
    onPause: () => undefined,
    onResume: () => undefined,
    onStep: () => {
      state = step(
        state,
        { walk: "right", presses: new Set() },
        config,
        random,
      );
      steps++;
    },
    onDraw: () => {
      pictures++;
    },
  });
  browser.show(...times);
  return { steps, pictures, walked: state.character.x - START_X };
}

function evenTimes(rate: number): number[] {
  return Array.from({ length: rate + 1 }, (_, i) => 5000 + (i * 1000) / rate);
}

describe("runLoop", () => {
  it.each([24, 30, 60, 75, 120, 144])(
    "walks the same way in a second at %d pictures",
    (rate) => {
      const { steps, walked, pictures } = walk(evenTimes(rate));
      expect(steps).toBe(1000 / STEP_MS);
      expect(walked).toBeCloseTo(50);
      expect(pictures).toBe(rate + 1);
    },
  );

  it("gives the same steps in pictures of uneven length", () => {
    expect(walk([100, 107, 190, 191, 350.4, 600]).steps).toBe(50);
  });

  it("only remembers the time of the first picture", () => {
    expect(walk([123456])).toEqual({ steps: 0, pictures: 1, walked: 0 });
  });

  it("limits what it makes up after a long picture", () => {
    expect(walk([0, 60000]).steps).toBe(MAX_CATCH_UP_MS / STEP_MS);
  });

  it("ignores a time that runs backwards", () => {
    expect(walk([1000, 900, 910]).steps).toBe(1);
  });
});
