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
const wrongHeight = [-1, 5, 1.5, "4", true, null, NaN, Infinity];
const wrongShare = [-1, 101, 10.5, "10", true, null, NaN, Infinity];

const cityGroups = [
  "southPedestrians",
  "westPedestrians",
  "eastPedestrians",
  "northPedestrians",
] as const;

const shareKeys = [
  "homeless",
  "blueCollar",
  "casual",
  "business",
  "nightlife",
  "punk",
] as const;

function hours(value: number, length = 24): number[] {
  return Array.from({ length }, () => value);
}

describe("checkConfig for pedestrians", () => {
  it("returns the pedestrian values of a valid configuration", () => {
    expect(checkConfig(valid)).toEqual(valid);
  });

  it("checks the keys of pedestrians", () => {
    checkKey("pedestrians", "arrivalSeconds", wrongPositive, "greater than 0");
    checkKey(
      "pedestrians",
      "slowestPixelsPerSecond",
      wrongPositive,
      "greater than 0",
    );
    checkKey(
      "pedestrians",
      "fastestPixelsPerSecond",
      wrongPositive,
      "greater than 0",
    );
    checkKey("pedestrians", "heightPixels", wrongHeight, "from 0 to 4");
  });

  it("rejects speed limits in the wrong order and accepts equal limits", () => {
    const reversed = {
      ...valid,
      pedestrians: {
        ...valid.pedestrians,
        slowestPixelsPerSecond: 76,
        fastestPixelsPerSecond: 75,
      },
    };
    const problems = problemsOf(reversed);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("pedestrians.slowestPixelsPerSecond");

    const equal = {
      ...valid,
      pedestrians: {
        ...valid.pedestrians,
        slowestPixelsPerSecond: 50,
        fastestPixelsPerSecond: 50,
      },
    };
    expect(problemsOf(equal)).toEqual([]);
  });

  it.each(cityGroups)(
    "checks perHour of %s for wrong length, wrong numbers, non-list and missing",
    (group) => {
      const notLists: readonly unknown[] = [4, "0", true, null, {}];
      const wrongLengths: readonly unknown[] = [[], hours(1, 23), hours(1, 25)];
      const wrongNumbers: readonly unknown[] = [
        [-1, ...hours(1, 23)],
        [...hours(1, 23), 5],
        [...hours(1, 12), 1.5, ...hours(1, 11)],
        [...hours(1, 5), "2", ...hours(1, 18)],
        [...hours(1, 5), null, ...hours(1, 18)],
      ];

      for (const value of [...notLists, ...wrongLengths, ...wrongNumbers]) {
        const json = { ...valid, [group]: { ...valid[group], perHour: value } };
        const problems = problemsOf(json);
        expect(
          problems,
          `${group}.perHour = ${JSON.stringify(value)}`,
        ).toHaveLength(1);
        expect(problems[0]).toContain(`${group}.perHour`);
        const found =
          typeof value === "number" ? String(value) : JSON.stringify(value);
        expect(problems[0]).toContain(found);
      }

      const withNaN = [...hours(1, 23), NaN];
      const nanProblems = problemsOf({
        ...valid,
        [group]: { ...valid[group], perHour: withNaN },
      });
      expect(nanProblems).toHaveLength(1);
      expect(nanProblems[0]).toContain(`${group}.perHour`);

      const missingProblems = problemsOf({
        ...valid,
        [group]: { ...valid[group], perHour: undefined },
      });
      expect(missingProblems).toHaveLength(1);
      expect(missingProblems[0]).toContain(`${group}.perHour`);
      expect(missingProblems[0]).toContain("missing");
    },
  );

  it.each(cityGroups)("checks the appearance shares of %s", (group) => {
    for (const key of shareKeys) {
      checkKey(group, key, wrongShare, "from 0 to 100");
    }

    for (const delta of [-1, 1]) {
      const json = {
        ...valid,
        [group]: {
          ...valid[group],
          casual: valid[group].casual + delta,
        },
      };
      const problems = problemsOf(json);
      expect(problems, `${group} sum ${100 + delta}`).toHaveLength(1);
      expect(problems[0]).toContain(group);
    }

    const allZero = {
      ...valid,
      [group]: {
        ...valid[group],
        homeless: 0,
        blueCollar: 0,
        casual: 0,
        business: 0,
        nightlife: 0,
        punk: 0,
      },
    };
    const zeroProblems = problemsOf(allZero);
    expect(zeroProblems).toHaveLength(1);
    expect(zeroProblems[0]).toContain(group);
  });

  it.each(["pedestrians", ...cityGroups] as const)(
    "names a missing or invalid %s group",
    (group) => {
      expect(problemsOf({ ...valid, [group]: undefined })).toEqual([
        `${group} is missing`,
      ]);
      expect(problemsOf({ ...valid, [group]: 123 })).toEqual([
        `${group} must be a group of values`,
      ]);
      expect(problemsOf({ ...valid, [group]: [] })).toEqual([
        `${group} must be a group of values`,
      ]);
    },
  );

  it("accepts boundary values: heightPixels 0 and 4, perHour 0 to 4, and 0%/100% shares", () => {
    const boundaries = {
      ...valid,
      pedestrians: {
        arrivalSeconds: 0.01,
        slowestPixelsPerSecond: 0.5,
        fastestPixelsPerSecond: 0.5,
        heightPixels: 0,
      },
      southPedestrians: {
        perHour: hours(0),
        homeless: 100,
        blueCollar: 0,
        casual: 0,
        business: 0,
        nightlife: 0,
        punk: 0,
      },
      westPedestrians: {
        perHour: hours(4),
        homeless: 0,
        blueCollar: 0,
        casual: 0,
        business: 0,
        nightlife: 0,
        punk: 100,
      },
      eastPedestrians: {
        ...valid.eastPedestrians,
        perHour: Array.from({ length: 24 }, (_, hour) => hour % 5),
      },
    };
    expect(problemsOf(boundaries)).toEqual([]);

    const maxHeight = {
      ...valid,
      pedestrians: { ...valid.pedestrians, heightPixels: 4 },
    };
    expect(problemsOf(maxHeight)).toEqual([]);
  });
});

describe("the delivered file for pedestrians", () => {
  const json: unknown = JSON.parse(readFileSync("public/config.json", "utf8"));
  const config = checkConfig(json);

  it("is valid", () => {
    expect(problemsOf(json)).toEqual([]);
  });

  it("sets the defaults of FR-12.1, FR-12.2 and SPEC.md §19", () => {
    expect(config.pedestrians).toEqual({
      arrivalSeconds: 1,
      slowestPixelsPerSecond: 25,
      fastestPixelsPerSecond: 75,
      heightPixels: 4,
    });
    expect(config.pedestrians.slowestPixelsPerSecond).toBeLessThan(
      config.walking.speedPixelsPerSecond,
    );
    expect(config.pedestrians.fastestPixelsPerSecond).toBeGreaterThan(
      config.walking.speedPixelsPerSecond,
    );

    const schedule = (
      night: number,
      morning: number,
      day: number,
      evening: number,
      late: number,
    ) => [
      ...hours(night, 7),
      ...hours(morning, 2),
      ...hours(day, 7),
      ...hours(evening, 4),
      ...hours(late, 4),
    ];

    expect(config.southPedestrians).toEqual({
      perHour: schedule(1, 2, 2, 3, 2),
      homeless: 5,
      blueCollar: 30,
      casual: 40,
      business: 10,
      nightlife: 10,
      punk: 5,
    });
    expect(config.westPedestrians).toEqual({
      perHour: schedule(1, 3, 2, 3, 3),
      homeless: 5,
      blueCollar: 55,
      casual: 20,
      business: 10,
      nightlife: 7,
      punk: 3,
    });
    expect(config.eastPedestrians).toEqual({
      perHour: schedule(1, 2, 3, 4, 3),
      homeless: 5,
      blueCollar: 10,
      casual: 60,
      business: 10,
      nightlife: 10,
      punk: 5,
    });
    expect(config.northPedestrians).toEqual({
      perHour: schedule(0, 4, 3, 4, 1),
      homeless: 2,
      blueCollar: 15,
      casual: 20,
      business: 58,
      nightlife: 4,
      punk: 1,
    });
  });
});
