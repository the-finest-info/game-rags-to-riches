import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { startGame } from "./game";
import {
  isDaytime,
  startTime,
  stepTime,
  type TimeState,
  weekday,
} from "./time";

const STEP = 10;

function hours(daytimeHourSeconds: number, nightHourSeconds: number): Config {
  return { ...testConfig, time: { daytimeHourSeconds, nightHourSeconds } };
}

function pass(time: TimeState, ms: number, config = testConfig): TimeState {
  const random = seededRandom();
  let state = { ...startGame(config, random), time };
  for (let passed = 0; passed < ms; passed += STEP) {
    state = stepTime(state, config, random, STEP);
  }
  return state.time;
}

function at(hour: number): TimeState {
  return { day: 1, hour, elapsedMs: 0 };
}

describe("startTime", () => {
  it("is 7 am on day 1", () => {
    expect(startTime()).toEqual({ day: 1, hour: 7, elapsedMs: 0 });
  });
});

describe("isDaytime", () => {
  it("holds from 7 am to 8 pm", () => {
    const daytime = Array.from({ length: 24 }, (_, hour) => hour).filter(
      isDaytime,
    );
    expect(daytime).toEqual([7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  });
});

describe("stepTime", () => {
  it("lets an hour of the daytime last as long as configured", () => {
    expect(pass(at(7), 9990)).toEqual({ day: 1, hour: 7, elapsedMs: 9990 });
    expect(pass(at(7), 10000)).toEqual({ day: 1, hour: 8, elapsedMs: 0 });
  });

  it("lets an hour of the night last as long as configured", () => {
    expect(pass(at(20), 3990).hour).toBe(20);
    expect(pass(at(20), 4000).hour).toBe(21);
  });

  it("changes the length of the hour at 8 pm and at 7 am", () => {
    expect(pass(at(19), 10000 + 4000)).toEqual(at(21));
    expect(pass(at(6), 4000 + 10000)).toEqual({ ...at(8), day: 2 });
  });

  it("keeps the remainder of an hour that is no multiple of a step", () => {
    const config = hours(0.025, 0.025);
    expect(pass(at(8), 30, config)).toEqual({ day: 1, hour: 9, elapsedMs: 5 });
    expect(pass(at(8), 50, config)).toEqual(at(10));
  });

  it("passes several hours in a step when they are shorter than it", () => {
    // One hour of the daytime and three of the night fit into the step.
    expect(pass(at(19), STEP, hours(0.004, 0.002))).toEqual(at(23));
    // The last hour of the night and two of the daytime.
    expect(pass(at(6), STEP, hours(0.004, 0.002))).toEqual({
      ...at(9),
      day: 2,
    });
  });

  it("begins a new day at 7 am and not at midnight", () => {
    expect(pass(at(23), 4000)).toEqual({ ...at(0), day: 1 });
    expect(pass(at(6), 4000)).toEqual({ ...at(7), day: 2 });
  });
});

describe("weekday", () => {
  it.each([
    [0, 6],
    [1, 0],
    [5, 4],
    [7, 6],
    [8, 0],
    [15, 0],
    [20, 5],
  ])("of day %d is %d, counted from Monday", (day, expected) => {
    expect(weekday(day)).toBe(expected);
  });
});
