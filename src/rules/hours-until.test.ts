import { describe, expect, it } from "vitest";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { startGame } from "./game";
import { hoursUntil, skipHours, type TimeState } from "./time";

function at(hour: number, elapsedMs = 0): TimeState {
  return { day: 1, hour, elapsedMs, playedMs: 0 };
}

describe("hoursUntil", () => {
  it.each([
    [8, 0, 15, 7],
    [10, 0, 18, 8],
    [8, 0, 9, 1],
    [8, 2500, 15, 6.75],
    [8, 5000, 9, 0.5],
    [18, 5000, 2, 7.5],
    [22, 0, 6, 8],
    [22, 1000, 6, 7.75],
    [23, 2000, 0, 0.5],
    [2, 3000, 7, 4.25],
    [15, 0, 15, 24],
    [15, 5000, 15, 23.5],
    [7, 0, 7, 24],
    [22, 1000, 22, 23.75],
  ])(
    "from %d o'clock + %d ms to %d o'clock is %d hours",
    (hour, elapsedMs, target, expected) => {
      expect(hoursUntil(at(hour, elapsedMs), target, testConfig)).toBeCloseTo(
        expected,
        10,
      );
    },
  );

  it("is strictly positive right before the target hour", () => {
    const remaining = hoursUntil(at(8, 9990), 9, testConfig);
    expect(remaining).toBeGreaterThan(0);
    expect(remaining).toBeCloseTo(0.001, 10);
  });

  it("lands cleanly on the target hour when paired with skipHours", () => {
    const base = startGame(testConfig, seededRandom());
    for (const [hour, elapsedMs, target] of [
      [8, 3330, 15],
      [10, 9990, 18],
      [22, 1330, 2],
    ] as const) {
      const state = { ...base, time: at(hour, elapsedMs) };
      const hours = hoursUntil(state.time, target, testConfig);
      const after = skipHours(state, hours, testConfig, seededRandom());
      expect(after.time).toMatchObject({ day: 1, hour: target, elapsedMs: 0 });
    }
  });
});
