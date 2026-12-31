import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CATCH_PIXELS } from "../rules/enemies";
import { EDGE } from "../rules/map";
import { testConfig as valid } from "../testing/config";
import { checkConfig, ConfigError } from "./config";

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

/** Expects one problem for each wrong value of a key and for a missing one. */
function checkKey(
  group: keyof typeof valid,
  key: string,
  wrong: readonly unknown[],
  expected?: string,
) {
  for (const value of [...wrong, undefined]) {
    const json = { ...valid, [group]: { ...valid[group], [key]: value } };
    const problems = problemsOf(json);
    expect(problems, `${group}.${key} = ${JSON.stringify(value)}`).toHaveLength(
      1,
    );
    expect(problems[0]).toContain(`${group}.${key}`);
    if (value === undefined) {
      expect(problems[0]).toContain("missing");
    } else {
      expect(problems[0]).not.toContain("missing");
      if (expected) {
        expect(problems[0]).toContain(expected);
      }
    }
  }
}

const wrongPositive = [0, -0.01, -5, "8", true, null, NaN, Infinity];
const wrongPercent = [-0.01, -1, 100.01, 101, "10", true, null, NaN, Infinity];
const wrongHours = [0, -1, 25, 4.5, "4", true, null, NaN, Infinity];

describe("checkConfig for enemies and jail", () => {
  it("returns the enemy and jail values of a valid configuration", () => {
    expect(checkConfig(valid)).toEqual(valid);
  });

  it("checks the keys of jail", () => {
    checkKey("jail", "durationSeconds", wrongPositive, "greater than 0");
    checkKey("jail", "hours", wrongHours, "from 1 to 24");
    checkKey("jail", "food", wrongPercent, "from 0 to 100");
    checkKey("jail", "rest", wrongPercent, "from 0 to 100");
  });

  it.each(["robber", "police", "taxCollector"] as const)(
    "checks the keys of %s",
    (kind) => {
      checkKey(kind, "speedPixelsPerSecond", wrongPositive, "greater than 0");
      checkKey(kind, "chaseSeconds", wrongPositive, "greater than 0");
      checkKey(kind, "dayChancePercent", wrongPercent, "from 0 to 100");
      checkKey(kind, "nightChancePercent", wrongPercent, "from 0 to 100");
    },
  );

  it.each(["robber", "police", "taxCollector", "jail"] as const)(
    "names a missing or invalid %s group",
    (group) => {
      expect(problemsOf({ ...valid, [group]: undefined })).toEqual([
        `${group} is missing`,
      ]);
      expect(problemsOf({ ...valid, [group]: 123 })).toEqual([
        `${group} must be a group of values`,
      ]);
    },
  );

  it("accepts boundary values, enemy speeds below and above character speed, and ignores a dropped enemies group", () => {
    const low = {
      ...valid,
      robber: {
        speedPixelsPerSecond: 100,
        chaseSeconds: 0.01,
        dayChancePercent: 0,
        nightChancePercent: 100,
      },
      police: {
        speedPixelsPerSecond: 0.5,
        chaseSeconds: 100,
        dayChancePercent: 0.5,
        nightChancePercent: 99.5,
      },
      taxCollector: {
        speedPixelsPerSecond: 120,
        chaseSeconds: 1,
        dayChancePercent: 100,
        nightChancePercent: 0,
      },
      jail: { durationSeconds: 0.01, hours: 1, food: 0, rest: 0 },
    };
    expect(problemsOf(low)).toEqual([]);

    const high = {
      ...valid,
      jail: { durationSeconds: 10, hours: 24, food: 100, rest: 100 },
    };
    expect(problemsOf(high)).toEqual([]);
  });
});

describe("the delivered file for enemies and jail", () => {
  const json: unknown = JSON.parse(readFileSync("public/config.json", "utf8"));
  const config = checkConfig(json);

  it("is valid", () => {
    expect(problemsOf(json)).toEqual([]);
  });

  it("sets the required defaults of FR-10.1, FR-10.2 and FR-10.4", () => {
    expect(config.jail).toEqual({
      durationSeconds: 5,
      hours: 4,
      food: 80,
      rest: 50,
    });

    const faster = config.walking.speedPixelsPerSecond + 5;
    expect(config.robber.speedPixelsPerSecond).toBe(faster);
    expect(config.police.speedPixelsPerSecond).toBe(faster);
    expect(config.taxCollector.speedPixelsPerSecond).toBe(faster);

    expect(config.robber.chaseSeconds).toBe(30);
    expect(config.taxCollector.chaseSeconds).toBe(30);
    expect(config.police.chaseSeconds).toBe(30);
    for (const kind of ["robber", "taxCollector", "police"] as const) {
      const { speedPixelsPerSecond, chaseSeconds } = config[kind];
      const diff = speedPixelsPerSecond - config.walking.speedPixelsPerSecond;
      const gainedRunning = diff * chaseSeconds;
      const gainedWithStop = speedPixelsPerSecond + diff * (chaseSeconds - 1);
      expect(gainedRunning, `${kind} escapes who only runs`).toBeLessThan(
        EDGE - CATCH_PIXELS,
      );
      expect(
        gainedWithStop,
        `${kind} catches who stops for a second`,
      ).toBeGreaterThan(EDGE - CATCH_PIXELS);
    }

    expect(config.robber.dayChancePercent).toBe(5);
    expect(config.robber.nightChancePercent).toBe(20);
    expect(config.police.dayChancePercent).toBe(10);
    expect(config.police.nightChancePercent).toBe(10);
    expect(config.taxCollector.dayChancePercent).toBe(10);
    expect(config.taxCollector.nightChancePercent).toBe(0);
  });
});
