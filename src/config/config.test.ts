import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { testConfig as valid } from "../testing/config";
import { checkConfig, ConfigError, loadConfig } from "./config";

function problemsOf(json: unknown): readonly string[] {
  try {
    checkConfig(json);
  } catch (error) {
    if (error instanceof ConfigError) {
      return error.problems;
    }
    throw error;
  }
  return [];
}

describe("checkConfig", () => {
  it("returns the values of a valid file", () => {
    expect(checkConfig(valid)).toEqual(valid);
  });

  it("names a missing value", () => {
    expect(problemsOf({ ...valid, walking: {} })).toEqual([
      "walking.speedPixelsPerSecond is missing",
    ]);
  });

  it.each([["fast"], [null], [true], [0], [-1], [Infinity], [NaN]])(
    "refuses %s as a walking speed",
    (value) => {
      const problems = problemsOf({
        ...valid,
        walking: { speedPixelsPerSecond: value },
      });
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain(
        "walking.speedPixelsPerSecond must be a number greater than 0",
      );
    },
  );

  it.each([
    ["time", "daytimeHourSeconds", [0, -1, "1"], "greater than 0"],
    ["time", "nightHourSeconds", [0, -1, "1"], "greater than 0"],
    ["pickUp", "durationSeconds", [0, -1, "1"], "greater than 0"],
    ["pickUp", "reachPixels", [0, -1, "1"], "greater than 0"],
    ["doorway", "enterDurationSeconds", [0, -1, "1"], "greater than 0"],
    ["doorway", "insideDurationSeconds", [0, -1, "1"], "greater than 0"],
    ["subway", "ticketPriceCents", [0, 100000, 0.5, "1"], "from 1 to 99999"],
    ["subway", "purchaseDurationSeconds", [0, -1, "1"], "greater than 0"],
    ["subway", "rideDurationSeconds", [0, -1, "1"], "greater than 0"],
    ["bottles", "carryLimit", [-1, 0.5, "1"], "at least 0"],
    ["items", "coinsPerDay", [0, 0.5, "1"], "at least 1"],
    ["items", "banknotesPerDay", [0, 0.5, "1"], "at least 1"],
    ["items", "bottlesPerDay", [0, 0.5, "1"], "at least 1"],
    ["items", "coinCents", [0, 0.5, "1"], "at least 1"],
    ["items", "banknoteCents", [0, 0.5, "1"], "at least 1"],
    ["start", "moneyCents", [-1, 0.5, "1"], "whole number"],
    ["start", "bottles", [-1, 0.5, "1"], "whole number"],
    ["start", "tickets", [-1, 0.5, "1"], "whole number"],
    ["start", "food", [-1, 101, "1"], "from 0 to 100"],
    ["start", "rest", [-1, 101, "1"], "from 0 to 100"],
    ["start", "alcohol", [-1, 101, "1"], "from 0 to 100"],
  ] as const)("checks %s.%s", (group, key, wrong, expected) => {
    for (const value of [...wrong, undefined]) {
      const json = { ...valid, [group]: { ...valid[group], [key]: value } };
      const problems = problemsOf(json);
      expect(problems).toHaveLength(1);
      expect(problems[0]).toContain(`${group}.${key}`);
      expect(problems[0]).toContain(value === undefined ? "missing" : expected);
    }
  });

  it("allows empty pockets and full or empty meters", () => {
    const start = {
      moneyCents: 0,
      bottles: 0,
      tickets: 0,
      food: 0,
      rest: 100,
      alcohol: 0,
    };
    expect(problemsOf({ ...valid, start })).toEqual([]);
  });

  it.each([1, 99999])("allows a ticket for %d cents", (ticketPriceCents) => {
    const subway = { ...valid.subway, ticketPriceCents };
    expect(problemsOf({ ...valid, subway })).toEqual([]);
  });

  it("refuses more bottles at the start than the player can carry", () => {
    const bottles = { carryLimit: 2 };
    const start = { ...valid.start, bottles: 3 };
    expect(problemsOf({ ...valid, bottles, start })).toEqual([
      "start.bottles must not exceed bottles.carryLimit, but is 3",
    ]);
    expect(
      problemsOf({ ...valid, bottles, start: { ...start, bottles: 2 } }),
    ).toEqual([]);
  });

  it("names a missing group", () => {
    expect(problemsOf({ ...valid, walking: undefined })).toEqual([
      "walking is missing",
    ]);
  });

  it.each([[5], ["x"], [null], [[]]])("refuses %j as a group", (group) => {
    expect(problemsOf({ ...valid, walking: group })).toEqual([
      "walking must be a group of values",
    ]);
  });

  it.each([[5], [null], [[]]])("refuses %j as a file", (json) => {
    expect(problemsOf(json)).toEqual(["the file must be a group of values"]);
  });

  it("ignores unknown keys", () => {
    const json = {
      ...valid,
      walking: { ...valid.walking, old: "x" },
      gone: 1,
    };
    expect(checkConfig(json)).toEqual(valid);
  });

  it("collects all problems", () => {
    const json = {
      ...valid,
      walking: { speedPixelsPerSecond: "fast" },
      time: undefined,
      start: { ...valid.start, food: 101 },
    };
    expect(problemsOf(json)).toEqual([
      'walking.speedPixelsPerSecond must be a number greater than 0, but is "fast"',
      "time is missing",
      "start.food must be a number from 0 to 100, but is 101",
    ]);
  });
});

describe("loadConfig", () => {
  it("loads the file and asks the server whether it has changed", async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(valid)));
    await expect(loadConfig(fetch)).resolves.toEqual(valid);
    expect(fetch).toHaveBeenCalledWith("config.json", { cache: "no-cache" });
  });

  it.each([
    ["the server refuses it", async () => new Response("", { status: 404 })],
    ["the network fails", async () => Promise.reject(new TypeError("offline"))],
    ["it is no JSON", async () => new Response("{ walking")],
  ])("throws a ConfigError when %s", async (_, fetch) => {
    await expect(loadConfig(fetch)).rejects.toBeInstanceOf(ConfigError);
  });
});

describe("the delivered file", () => {
  const json: unknown = JSON.parse(readFileSync("public/config.json", "utf8"));

  it("is valid", () => {
    expect(problemsOf(json)).toEqual([]);
  });

  it("lets the player carry five bottles", () => {
    expect(checkConfig(json).bottles.carryLimit).toBe(5);
  });

  it("sells a ticket for two dollars", () => {
    expect(checkConfig(json).subway.ticketPriceCents).toBe(200);
  });

  it("has a shorter hour at night than in the daytime", () => {
    const { time } = checkConfig(json);
    expect(time.nightHourSeconds).toBeLessThan(time.daytimeHourSeconds);
  });
});
