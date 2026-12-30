import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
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

describe("checkConfig for enemies and jail", () => {
  it("returns the enemy and jail values of a valid configuration", () => {
    expect(checkConfig(valid)).toEqual(valid);
  });

  it("checks enemies.chaseSeconds and jail.durationSeconds", () => {
    checkKey("enemies", "chaseSeconds", wrongPositive, "greater than 0");
    checkKey("jail", "durationSeconds", wrongPositive, "greater than 0");
  });

  it.each(["robber", "police", "taxCollector"] as const)(
    "checks the keys of %s",
    (kind) => {
      checkKey(kind, "speedPixelsPerSecond", wrongPositive, "greater than 0");
      checkKey(kind, "dayChancePercent", wrongPercent, "from 0 to 100");
      checkKey(kind, "nightChancePercent", wrongPercent, "from 0 to 100");
    },
  );

  it.each(["enemies", "robber", "police", "taxCollector", "jail"] as const)(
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

  it("accepts boundary values and enemy speeds above the character speed", () => {
    const edge = {
      ...valid,
      enemies: { chaseSeconds: 0.01 },
      robber: {
        speedPixelsPerSecond: 100,
        dayChancePercent: 0,
        nightChancePercent: 100,
      },
      police: {
        speedPixelsPerSecond: 0.5,
        dayChancePercent: 0.5,
        nightChancePercent: 99.5,
      },
      taxCollector: {
        speedPixelsPerSecond: 120,
        dayChancePercent: 100,
        nightChancePercent: 0,
      },
      jail: { durationSeconds: 0.01 },
    };
    expect(problemsOf(edge)).toEqual([]);
  });
});

describe("the delivered file for enemies and jail", () => {
  const json: unknown = JSON.parse(readFileSync("public/config.json", "utf8"));
  const config = checkConfig(json);

  it("is valid", () => {
    expect(problemsOf(json)).toEqual([]);
  });

  it("sets the required defaults of FR-10.1, FR-10.2 and FR-10.4", () => {
    expect(config.enemies.chaseSeconds).toBe(8);
    expect(config.jail.durationSeconds).toBe(5);

    expect(config.robber.speedPixelsPerSecond).toBeLessThan(
      config.walking.speedPixelsPerSecond,
    );
    expect(config.police.speedPixelsPerSecond).toBeLessThan(
      config.walking.speedPixelsPerSecond,
    );
    expect(config.taxCollector.speedPixelsPerSecond).toBeLessThan(
      config.walking.speedPixelsPerSecond,
    );

    expect(config.robber.dayChancePercent).toBeGreaterThan(0);
    expect(config.robber.nightChancePercent).toBeGreaterThan(
      config.robber.dayChancePercent,
    );
    expect(config.police.dayChancePercent).toBeGreaterThan(0);
    expect(config.police.nightChancePercent).toBeGreaterThan(0);
    expect(config.taxCollector.dayChancePercent).toBeGreaterThan(0);
    expect(config.taxCollector.nightChancePercent).toBe(0);
  });
});
