import { describe, expect, it } from "vitest";
import type { Config } from "../config/config";
import { testConfig } from "../testing/config";
import { seededRandom } from "../testing/random";
import { startGame } from "./game";
import {
  hoursUntilMorning,
  isDaytime,
  skipToMorning,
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
  // The tests of the played time are below.
  return { ...state.time, playedMs: 0 };
}

function at(hour: number): TimeState {
  return { day: 1, hour, elapsedMs: 0, playedMs: 0 };
}

describe("startTime", () => {
  it("is 7 am on day 1", () => {
    expect(startTime()).toEqual(at(7));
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
    expect(pass(at(7), 9990)).toEqual({ ...at(7), elapsedMs: 9990 });
    expect(pass(at(7), 10000)).toEqual(at(8));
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
    expect(pass(at(8), 30, config)).toEqual({ ...at(9), elapsedMs: 5 });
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

describe("the played time", () => {
  it.each([
    ["hours as configured", testConfig],
    ["hours shorter than a step", hours(0.004, 0.002)],
  ])("goes on across hours and days with %s", (_, config) => {
    const random = seededRandom();
    let state = startGame(config, random);
    expect(state.time.playedMs).toBe(0);
    state = { ...state, time: { ...state.time, hour: 6 } };
    for (let steps = 1; steps <= 1500; steps++) {
      state = stepTime(state, config, random, STEP);
      expect(state.time.playedMs).toBe(steps * STEP);
    }
    expect(state.time.day).toBeGreaterThan(1);
    expect(state.time.hour).not.toBe(6);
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

describe("hoursUntilMorning", () => {
  it.each([
    [20, 0, 11],
    [20, 1000, 10.75],
    [23, 0, 8],
    [0, 0, 7],
    [6, 0, 1],
    [6, 3000, 0.25],
    [7, 0, 0],
    [7, 1000, 0],
  ])("from %d o'clock and %d ms is %d", (hour, elapsedMs, expected) => {
    const time = { ...at(hour), elapsedMs };
    expect(hoursUntilMorning(time, testConfig)).toBe(expected);
  });
});

describe("skipToMorning", () => {
  it.each([
    [20, 2],
    [0, 2],
    [6, 2],
    [7, 1],
  ])("from %d o'clock leads to 7 am of day %d", (hour, day) => {
    const random = seededRandom();
    const state = {
      ...startGame(testConfig, random),
      time: { ...at(hour), elapsedMs: 500, playedMs: 1234 },
    };
    const { time } = skipToMorning(state, testConfig, random);
    expect(time).toEqual({ day, hour: 7, elapsedMs: 0, playedMs: 1234 });
  });
});
